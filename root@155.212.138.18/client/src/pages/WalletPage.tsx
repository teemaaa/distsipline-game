import { useContext, useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { UserContext } from "@/contexts/UserContext";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Separator } from "@/components/ui/separator";
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { useWebSocket } from "@/hooks/use-websocket";

// Компонент формы Robokassa
const RobokassaForm = ({ amount, invId, signature, description, merchantLogin, isTest = false, userId, type }) => {
  useEffect(() => {
    // Создаем iframe при монтировании компонента
    const container = document.getElementById('robokassa-container');
    if (!container) return;

    const iframe = document.createElement("iframe");
    iframe.width = "100%";
    iframe.height = "150px";
    iframe.style.border = "0";
    iframe.style.overflow = "hidden";
    iframe.style.backgroundColor = "transparent";
    iframe.allowTransparency = true;
    iframe.allow = "payment";

    // Формируем URL для iframe с правильными параметрами
    const params = new URLSearchParams({
      MerchantLogin: merchantLogin,
      OutSum: amount,
      InvId: invId, // Используем InvId вместо invId
      Description: description,
      SignatureValue: signature,
      [`Shp_userId`]: userId,
      [`Shp_type`]: type,
      
      Culture: 'ru'
    });

    iframe.src = `https://auth.robokassa.ru/Merchant/PaymentForm/FormMS.if?${params.toString()}`;
    container.innerHTML = '';
    container.appendChild(iframe);

    return () => {
      container.innerHTML = '';
    };
  }, [amount, invId, signature, description, merchantLogin, isTest, userId, type]);

  return <div id="robokassa-container" className="w-full min-h-[150px]" />;
};

// Компонент для отображения транзакций
const TransactionItem = ({ transaction }: { transaction: any }) => {
  // Определяем цвет и иконку в зависимости от типа транзакции
  let color = "text-gray-600";
  let icon = "history";
  let sign = "";
  let statusBadge = null;

  switch (transaction.type) {
    case "deposit":
      color = "text-green-600";
      icon = "add_circle";
      sign = "+";
      break;
    case "withdraw":
      color = "text-red-600";
      icon = "remove_circle";
      sign = "-";
      break;
    case "exchange":
      color = "text-blue-600";
      icon = "swap_horiz";
      sign = "";
      break;
    case "bonus":
      color = "text-purple-600";
      icon = "card_giftcard";
      sign = "+";
      break;
  }

  // Если статус отменен, показываем индикатор отмены
  if (transaction.status === 'cancelled') {
    color = "text-gray-500";
    statusBadge = (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
        Отменен
      </span>
    );
  } else if (transaction.status === 'pending') {
    statusBadge = (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
        В обработке
      </span>
    );
  }

  // Форматируем дату
  const date = new Date(transaction.created_at);
  const formattedDate = format(date, 'dd MMM yyyy HH:mm', { locale: ru });

  return (
    <div className="flex items-center p-3 hover:bg-gray-50 rounded-md transition-colors">
      <div className={`${color} mr-3`}>
        <span className="material-icons">{icon}</span>
      </div>
      <div className="flex-1">
        <div className="flex items-center">
          <div className="font-medium mr-2">{transaction.description || 'Транзакция'}</div>
          {statusBadge}
        </div>
        <div className="text-sm text-gray-500">{formattedDate}</div>
      </div>
      <div className={`text-right ${color} font-semibold`}>
        {sign}{transaction.amount} ₽
      </div>
    </div>
  );
};

export default function WalletPage() {
  const { user, updateUser } = useContext(UserContext);
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [depositAmount, setDepositAmount] = useState("10");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [coinsToExchange, setCoinsToExchange] = useState("");
  const [selectedTab, setSelectedTab] = useState("balance");
  const [isProcessing, setIsProcessing] = useState(false);
  const [withdrawCard, setWithdrawCard] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [paymentDetails, setPaymentDetails] = useState(null);

  // Используем веб-сокет для получения обновлений в реальном времени
  const { messages } = useWebSocket({
    onMessage: (message) => {
      if (message.type === 'balance_updated' && user && message.userId === user.telegram_id) {
        console.log('Получено обновление баланса:', message);

        // Force refresh data
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'transactions'] });

        // Обновляем баланс пользователя
        if (typeof message.balance === 'number') {
          updateUser({ ...user, rubles: message.balance });
        }

        // Обновляем список транзакций
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'transactions'] });

        // Показываем уведомление о пополнении
        if (message.transaction) {
          toast({
            title: "Платеж обработан",
            description: `${message.transaction.description}. Баланс: ${message.balance} ₽`,
            variant: "default"
          });
        }
      }
    }
  });

  // Проверка URL-параметров при загрузке страницы (после возвращения с ЮКассы)
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const paymentStatus = searchParams.get('payment');
    const paymentId = searchParams.get('paymentId');
    const paymentEvent = searchParams.get('event');

    if (paymentStatus) {
      // Очищаем URL-параметры, чтобы пользователь не видел их
      window.history.replaceState({}, document.title, window.location.pathname);

      // Обновляем данные пользователя и транзакции
      if (user?.telegram_id) {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'transactions'] });
      }

      // Показываем уведомление о статусе платежа
      if (paymentStatus === 'success' || paymentEvent === 'payment.succeeded') {
        toast({
          title: "Успешно",
          description: "Оплата успешно проведена. Средства зачислены на ваш счет.",
          variant: "default"
        });
      } else if (paymentStatus === 'canceled' || paymentEvent === 'payment.canceled') {
        toast({
          title: "Платеж отменен",
          description: "Ваш платеж был отменен.",
          variant: "destructive"
        });
      } else if (paymentStatus === 'pending') {
        toast({
          title: "Платеж в обработке",
          description: "Ваш платеж обрабатывается. Средства будут зачислены после подтверждения.",
          variant: "default"
        });
      }
    }
  }, [user, toast]);

  // Загрузка истории транзакций
  const { data: transactions, isLoading: isLoadingTransactions } = useQuery({
    queryKey: ['/api/users', user?.telegram_id, 'transactions'],
    queryFn: async () => {
      if (!user?.telegram_id) return [];
      const response = await apiRequest('GET', `/api/users/${user.telegram_id}/transactions`);
      return response.json();
    },
    enabled: !!user?.telegram_id
  });

  // Функция для инициализации платежа
  const handleDeposit = async () => {
    if (!user) return;

    const depositAmount = Number(amount);
    if (isNaN(depositAmount) || depositAmount <= 0) {
      toast({
        title: "Ошибка",
        description: "Введите корректную сумму для пополнения",
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await apiRequest('POST', '/api/create-payment', {
        amount: depositAmount,
        userId: user.telegram_id,
        description: 'Пополнение баланса',
        type: 'deposit'
      });

      const result = await response.json();

      if (result.success && result.paymentDetails) {
        setPaymentDetails(result.paymentDetails);
      } else {
        throw new Error(result.message || "Не удалось создать платеж");
      }
    } catch (error) {
      toast({
        title: "Ошибка",
        description: error instanceof Error ? error.message : "Не удалось создать платеж",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Функция для вывода средств
  const handleWithdraw = async () => {
    if (!user) return;

    const amount = Number(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Ошибка", 
        description: "Введите корректную сумму для вывода",
        variant: "destructive"
      });
      return;
    }

    if (amount > (user.rubles || 0)) {
      toast({
        title: "Ошибка",
        description: "Недостаточно средств для вывода",
        variant: "destructive"
      });
      return;
    }

    if (!withdrawCard || withdrawCard.length < 16) {
      toast({
        title: "Ошибка",
        description: "Введите корректный номер карты",
        variant: "destructive"
      });
      return;
    }

    setIsWithdrawing(true);
    try {
      // Создаем запрос на вывод через Robokassa
      const response = await fetch('/api/users/' + user.telegram_id + '/withdrawals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: Number(withdrawAmount),
          card_number: withdrawCard,
          card_holder: 'Holder Name' // TODO: Add card holder input field
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось создать запрос на вывод средств');
      }

      toast({
        title: "Успешно",
        description: "Заявка на вывод средств создана и будет обработана в ближайшее время",
      });

      // Обновляем данные пользователя и транзакции
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'transactions'] });
    } catch (error: any) {
      toast({
        title: "Ошибка",
        description: error.message || "Ошибка при создании выплаты",
        variant: "destructive"
      });
    } finally {
      setIsWithdrawing(false);
    }
  };

  // Функция для обмена монет на рубли
  const handleExchange = async () => {
    if (!user) return;

    const coins = Number(coinsToExchange);
    if (isNaN(coins) || coins <= 0) {
      toast({
        title: "Ошибка",
        description: "Введите корректное количество монет для обмена",
        variant: "destructive"
      });
      return;
    }

    if (coins > (user.coins || 0)) {
      toast({
        title: "Ошибка",
        description: "Недостаточно монет для обмена",
        variant: "destructive"
      });
      return;
    }

    setIsProcessing(true);
    try {
      const response = await apiRequest('POST', `/api/users/${user.telegram_id}/wallet/exchange`, {
        coins
      });

      await response.json();

      // Обновляем данные
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'transactions'] });

      toast({
        title: "Успешно",
        description: `${coins} монет обменяны на ${coins} ₽`,
      });

      setCoinsToExchange("");
    } catch (error: any) {
      toast({
        title: "Ошибка",
        description: error.message || "Не удалось выполнить обмен",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[30vh]">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Кошелек</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Баланс</CardTitle>
            <CardDescription>Ваш текущий баланс</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{user.rubles || 0} ₽</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Монеты</CardTitle>
            <CardDescription>Ваши игровые монеты</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center space-x-2">
              <img src="/images/coin.svg" alt="Монеты" className="w-6 h-6 object-contain" />
              <span className="text-3xl font-bold">{user.coins || 0}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Пополнить баланс</CardTitle>
            <CardDescription>Пополнение через Robokassa</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <label className="block text-sm mb-1">Сумма пополнения (₽)</label>
                <Input
                  type="number"
                  placeholder="Введите сумму"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  min="1"
                />
              </div>
              <Button
                onClick={handleDeposit}
                className="w-full"
                disabled={isProcessing || !amount || Number(amount) <= 0}
              >
                {isProcessing ? <LoadingSpinner size="small" /> : "Пополнить"}
              </Button>

              {paymentDetails && (
                <div className="mt-4">
                  <RobokassaForm {...paymentDetails} userId={user.telegram_id} type="deposit" />
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Вывести средства</CardTitle>
            <CardDescription>Вывод средств на карту</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="bg-blue-50 p-4 rounded-lg">
                <h3 className="font-semibold mb-2">Важная информация</h3>
                <p className="text-sm text-blue-700 mb-3">
                  Для оформления вывода средств обратитесь в нашу группу по выплатам в Telegram.
                  После обращения ожидайте подтверждения и обработки вашего запроса.
                </p>
                <Button 
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  onClick={() => window.open('https://t.me/viplaty_bogdiscipliny', '_blank')}
                >
                  <span className="material-icons mr-2">send</span>
                  Отправить заявку на вывод
                </Button>
              </div>
              <div className="bg-gray-50 p-4 rounded-lg">
                <h4 className="font-medium mb-2">Правила вывода:</h4>
                <ul className="list-disc list-inside text-sm space-y-1 text-gray-600">
                  <li>Минимальная сумма: 5000 ₽</li>
                  <li>Сумма должна быть кратна 1000 ₽</li>
                  <li>Вывод только на российские карты</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Обменять монеты</CardTitle>
            <CardDescription>Обмен монет на рубли</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <label className="block text-sm mb-1">Количество монет для обмена</label>
                <Input
                  type="number"
                  placeholder="Введите количество монет"
                  value={coinsToExchange}
                  onChange={(e) => setCoinsToExchange(e.target.value)}
                  min="1"
                  max={user.coins}
                />
              </div>
              <Button
                onClick={handleExchange}
                className="w-full"
                disabled={
                  isProcessing ||
                  !coinsToExchange ||
                  Number(coinsToExchange) > (user.coins || 0)
                }
              >
                {isProcessing ? <LoadingSpinner size="small" /> : "Обменять"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>История операций</CardTitle>
            <CardDescription>Ваши транзакции</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoadingTransactions ? (
              <div className="flex justify-center py-6">
                <LoadingSpinner size="medium" />
              </div>
            ) : transactions && transactions.length > 0 ? (
              <div className="space-y-1">
                {transactions.map((transaction: any) => (
                  <TransactionItem key={transaction.id} transaction={transaction} />
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-gray-500">
                У вас пока нет транзакций
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}