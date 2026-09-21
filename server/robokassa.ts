import crypto from "crypto";

// Конфигурация Robokassa
const ROBOKASSA_API_URL = "https://auth.robokassa.ru/Merchant";
const MERCHANT_LOGIN = process.env.ROBOKASSA_MERCHANT_LOGIN;
const MERCHANT_PASSWORD_1 =
  process.env.ROBOKASSA_MERCHANT_PASSWORD_1;
const MERCHANT_PASSWORD_2 =
  process.env.ROBOKASSA_MERCHANT_PASSWORD_2;
const IS_TEST = process.env.ROBOKASSA_IS_TEST || false;

// Цены товаров и услуг
const PRICES = {
  DEPOSIT_MIN: 100,
  WITHDRAW_MIN: 100,
  FULL_GAME: 9999,
};

// Тип операции
export type OperationType = "deposit" | "withdraw" | "full_game";

interface RobokassaPaymentParams {
  amount: number;
  currency?: string;
  description: string;
  metadata: Record<string, string>;
  recurring?: boolean;
}

interface RobokassaPaymentResponse {
  success: boolean;
  message?: string;
  paymentDetails?: {
    merchantLogin: string;
    amount: string;
    invId: string;
    description: string;
    signature: string;
    isTest: boolean;
    userId: string;
    type: string;
  };
  confirmation?: {
    confirmation_url: string;
  };
}

// Создать платеж
export async function createPayment({
  amount,
  currency = "RUB",
  description,
  metadata, recurring = false

}: RobokassaPaymentParams): Promise<RobokassaPaymentResponse> {
  try {
    // Генерируем уникальный ID заказа
    const invId = (Math.floor(Date.now() / 1000) % 2147483647) + 1;

    // Форматируем сумму с двумя десятичными знаками
    const formattedAmount = amount.toFixed(2);

    // Формируем параметры Shp_ и сортируем их
    const shpParams = Object.entries(metadata)
      .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
      .map(([key, value]) => ({ key: `Shp_${key}`, value }));

    // Формируем строку для подписи
    let signatureStr = `${MERCHANT_LOGIN}:${formattedAmount}:${invId}:${MERCHANT_PASSWORD_1}`;

    // Добавляем отсортированные Shp_ параметры в подпись
    if (shpParams.length > 0) {
      signatureStr += `:${shpParams.map((p) => `${p.key}=${p.value}`).join(":")}`;
    }

    console.log(signatureStr);

    // Создаем подпись в верхнем регистре
    const signature = crypto
      .createHash("md5")
      .update(signatureStr)
      .digest("hex")
      .toUpperCase();

    // Формируем URL для всех типов обратных вызовов
    const baseUrl =
      process.env.BASE_URL ||
      "https://telegram-profile-sync-kramivan20.replit.app";
    const resultUrl = `${baseUrl}/api/payments/result`;
    const successUrl = `${baseUrl}/api/payments/success`;
    const failUrl = `${baseUrl}/api/payments/fail`;

    // Формируем базовый URL платежа
    let paymentUrl = `${ROBOKASSA_API_URL}/Index.aspx?MerchantLogin=${MERCHANT_LOGIN}&OutSum=${formattedAmount}&InvId=${invId}&Description=${encodeURIComponent(description)}&SignatureValue=${signature}&Culture=ru`;

    // Добавляем параметр для первоначального рекуррентного платежа
    if (recurring) {
      paymentUrl += `&Recurring=true`
    }

    // Добавляем URL для обратных вызовов
    paymentUrl += `&ResultUrl=${encodeURIComponent(resultUrl)}`;
    paymentUrl += `&SuccessUrl=${encodeURIComponent(successUrl)}`;
    paymentUrl += `&FailUrl=${encodeURIComponent(failUrl)}`;

    // Добавляем Shp_ параметры в URL
    shpParams.forEach((param) => {
      paymentUrl += `&${param.key}=${encodeURIComponent(param.value)}`;
    });

    //Добавляем тестовый режим
    if (IS_TEST) {
      paymentUrl += `&IsTest=${IS_TEST}`;
    }

    return {
      success: true,
      paymentDetails: {
        merchantLogin: MERCHANT_LOGIN,
        amount: amount.toString(),
        invId: invId.toString(),
        description,
        signature,
        isTest: IS_TEST,
        userId: metadata.userId || "",
        type: metadata.type || "deposit",
      },
      confirmation: {
        confirmation_url: paymentUrl,
      },
    };
  } catch (error) {
    console.error("Error creating Robokassa payment:", error);
    return {
      success: false,
      message:
        error instanceof Error ? error.message : "Failed to create payment",
    };
  }
}

// Создание запроса на вывод средств
export async function createWithdrawal(params: {
  amount: number;
  description: string;
  metadata: Record<string, any>;
}) {
  try {
    const { amount, description, metadata } = params;

    if (amount < PRICES.WITHDRAW_MIN) {
      throw new Error(`Минимальная сумма вывода ${PRICES.WITHDRAW_MIN} руб.`);
    }

    // Генерируем уникальный ID заказа
    const invId = (Math.floor(Date.now() / 1000) % 2147483647) + 1;

    // Формируем строку для подписи
    let signatureStr = `${MERCHANT_LOGIN}:${amount}:${invId}:${MERCHANT_PASSWORD_1}`;

    // Добавляем метаданные в подпись
    const sortedMetadata = Object.entries(metadata)
      .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
      .map(([key, value]) => `${key}=${value}`);

    if (sortedMetadata.length > 0) {
      signatureStr += `:${sortedMetadata.join(":")}`;
    }

    // Создаем подпись
    const signature = crypto
      .createHash("md5")
      .update(signatureStr)
      .digest("hex")
      .toUpperCase();

    // Формируем URL для вывода средств
    const paymentUrl =
      `${ROBOKASSA_API_URL}/Withdraw?` +
      `MerchantLogin=${MERCHANT_LOGIN}&` +
      `OutSum=${amount}&` +
      `InvId=${invId}&` +
      `Description=${encodeURIComponent(description)}&` +
      `SignatureValue=${signature}` +
      `${IS_TEST ? "&IsTest=1" : ""}&` + // Режим тестирования
      sortedMetadata.map((param) => `&${param}`).join("");

    return {
      id: invId.toString(),
      status: "pending",
      amount: { value: amount.toString(), currency: "RUB" },
      description,
      metadata,
      paymentUrl,
    };
  } catch (error) {
    console.error("Error creating Robokassa withdrawal:", error);
    throw error;
  }
}

// Проверка подписи уведомления
export function verifyNotificationSignature(body: any): boolean {
  try {
    const { OutSum, InvId, SignatureValue, ...shpParams } = body;

    // Фильтруем и сортируем Shp_ параметры
    const shpEntries = Object.entries(shpParams)
      .filter(([key]) => key.startsWith("Shp_"))
      .sort(([keyA], [keyB]) => keyA.localeCompare(keyB));

    // Формируем строку для проверки подписи
    let signatureStr = `${OutSum}:${InvId}:${MERCHANT_PASSWORD_2}`;
    if (shpEntries.length > 0) {
      signatureStr += `:${shpEntries.map(([key, value]) => `${key}=${value}`).join(":")}`;
    }

    // Вычисляем хеш
    const calculatedSignature = crypto
      .createHash("md5")
      .update(signatureStr)
      .digest("hex")
      .toUpperCase();

    return calculatedSignature === SignatureValue.toUpperCase();
  } catch (error) {
    console.error("Error verifying Robokassa signature:", error);
    return false;
  }
}

// Преобразование Shp_ параметров в metadata
export function convertShpParamsToMetadata(
  params: any,
): Record<string, string> {
  const metadata: Record<string, string> = {};

  Object.entries(params).forEach(([key, value]) => {
    if (key.startsWith("Shp_")) {
      const metaKey = key.substring(4);
      metadata[metaKey] = String(value);
    }
  });

  return metadata;
}

// Проверка статуса платежа
// Примечание: Robokassa не предоставляет API для проверки статуса, статус приходит только через уведомление
async function getPayment(paymentId: string): Promise<any> {
  // Заглушка, так как Robokassa не имеет аналогичного API
  // В реальном приложении можно хранить статусы платежей в БД
  console.warn("Robokassa doesn't provide an API to check payment status");

  return {
    id: paymentId,
    status: "unknown", // статус не известен до получения уведомления
    metadata: {},
    amount: { value: "0", currency: "RUB" },
  };
}

// Проверка подписи уведомления от webhook
function verifyWebhookSignature(body: string, signature: string): boolean {
  // Robokassa не использует такой механизм, но для совместимости оставляем метод
  console.warn("Robokassa doesn't use webhook signatures");
  return true;
}

export default {
  createPayment,
  createWithdrawal,
  getPayment,
  verifyNotificationSignature,
  verifyWebhookSignature,
  convertShpParamsToMetadata,
  PRICES,
};