/**
 * Генерирует уникальный реферальный код для пользователя
 * @param userId Telegram ID пользователя
 * @returns Строка реферального кода
 */
export function generateReferralCode(userId: string): string {
  // Создаем уникальный код для каждого пользователя, используя его ID плюс случайный компонент
  const randomComponent = Math.random().toString(36).substring(2, 8);
  return `${userId}_${randomComponent}`;
}

/**
 * Извлекает Telegram ID из реферального кода
 * @param referralCode Реферальный код
 * @returns ID пользователя или null, если формат кода неверный
 */
export function extractTelegramIdFromReferral(referralCode: string): string | null {
  // Проверяем наличие кода
  if (!referralCode) return null;
  
  // Пытаемся извлечь ID из формата "telegramId_randomString"
  const parts = referralCode.split('_');
  if (parts.length > 0) {
    return parts[0]; // Первая часть - это ID пользователя
  }
  
  // Если разделителя нет, предполагаем, что это старый формат, где код равен ID
  return referralCode;
}

/**
 * Создает реферальную ссылку для Telegram бота
 * @param telegramId ID пользователя в Telegram
 * @param referralCode Персональный реферальный код пользователя (если есть)
 * @returns URL для перехода к боту с параметром start
 */
export function generateReferralLink(telegramId: string, referralCode?: string | null): string {
  // Если передан реферальный код, используем его, иначе генерируем новый
  const code = referralCode || generateReferralCode(telegramId);
  return `t.me/bogdistsipliny_bot?start=${code}`;
}

/**
 * Возвращает URL для перехода в чат с пользователем в Telegram
 * @param telegramId ID пользователя в Telegram
 * @returns URL для открытия чата
 */
export function getTelegramChatUrl(telegramId: string): string {
  return `https://t.me/${telegramId}`;
}