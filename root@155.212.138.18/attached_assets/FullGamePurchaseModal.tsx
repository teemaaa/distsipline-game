import { useState } from 'react';
import { Coins, CreditCard, Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { apiRequest } from '@/lib/queryClient';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface FullGamePurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FullGamePurchaseModal({ 
  isOpen, 
  onClose 
}: FullGamePurchaseModalProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [confirmationUrl, setConfirmationUrl] = useState<string | null>(null);
  const [paymentTab, setPaymentTab] = useState<string>("coins");
  
  // Стоимость полной игры в монетах
  const fullGamePrice = 9999;
  
  // Проверяем, достаточно ли монет у пользователя
  const hasEnoughCoins = user && (user.coins || 0) >= fullGamePrice;

  // Мутация для покупки полной игры за монеты
  const purchaseFullGameMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/users/${user?.telegram_id}/purchase-full-game`, 'POST', {
        price: fullGamePrice
      }),
    onSuccess: () => {
      // Обновляем данные пользователя после успешной покупки
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
      
      toast({
        title: "Покупка успешна!",
        description: "Вы приобрели полный доступ ко всем уровням игры."
      });
      
      // Закрываем модальное окно после успешной покупки
      setTimeout(() => {
        onClose();
        
        // Если пользователь на главной странице, перенаправляем на карту игры
        if (window.location.pathname === '/') {
          window.location.href = '/game-map';
        }
      }, 1000);
    },
    onError: (error) => {
      console.error("Ошибка при покупке полной игры:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось приобрести полный доступ к игре",
        variant: "destructive"
      });
      setIsPurchasing(false);
    }
  });
  
  // Мутация для создания платежа через Robokassa
  const createPaymentMutation = useMutation({
    mutationFn: () => {
      setIsPurchasing(true);
      return apiRequest('/api/payments/create', 'POST', {
        amount: 9999, // 9999 рублей
        description: 'Покупка полной версии игры',
        type: 'full_game',
        userId: user?.telegram_id,
        redirectBackUrl: window.location.origin
      });
    },
    onSuccess: (data: any) => {
      if (data && data.confirmation_url) {
        setConfirmationUrl(data.confirmation_url);
      } else {
        toast({
          title: "Ошибка",
          description: "Не удалось создать платеж. Попробуйте позже.",
          variant: "destructive"
        });
      }
      setIsPurchasing(false);
    },
    onError: (error) => {
      console.error("Ошибка при создании платежа:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось создать платеж через Robokassa",
        variant: "destructive"
      });
      setIsPurchasing(false);
    }
  });
  
  // Функция для покупки полной игры за монеты
  const handlePurchaseFullGame = () => {
    if (!user) return;
    
    // Проверяем, достаточно ли монет
    if (!hasEnoughCoins) {
      toast({
        title: "Недостаточно монет",
        description: `Для покупки полного доступа к игре требуется ${fullGamePrice} монет`,
        variant: "destructive"
      });
      return;
    }
    
    setIsPurchasing(true);
    purchaseFullGameMutation.mutate();
  };
  
  // Функция для создания платежа через Robokassa
  const handleCreateRobokassaPayment = () => {
    if (!user) return;
    createPaymentMutation.mutate();
  };
  
  // Обработчик закрытия модального окна
  const handleClose = () => {
    // Сбрасываем URL подтверждения при закрытии
    setTimeout(() => {
      setConfirmationUrl(null);
      setPaymentTab("coins");
    }, 300);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Приобрести полную игру</DialogTitle>
          <DialogDescription>
            Получите доступ ко всем уровням игры сразу.
          </DialogDescription>
        </DialogHeader>
        
        {confirmationUrl ? (
          // Если есть URL подтверждения, показываем интерфейс для перехода к оплате
          <div className="flex flex-col gap-4">
            <div className="p-4 bg-green-50 rounded-md">
              <p className="text-sm text-green-700">Платеж создан. Нажмите кнопку ниже, чтобы перейти к оплате через Robokassa.</p>
            </div>
            
            <div className="flex flex-col items-center justify-center p-4">
              <Button 
                className="w-full bg-blue-600 hover:bg-blue-700"
                onClick={() => window.open(confirmationUrl, '_blank')}
              >
                <CreditCard className="mr-2 h-4 w-4" /> Перейти к оплате
              </Button>
            </div>
            
            <div className="text-xs text-gray-500 text-center mt-2">
              После успешной оплаты вернитесь на сайт, и ваш аккаунт будет автоматически обновлен.
            </div>
          </div>
        ) : (
          // Если нет URL подтверждения, показываем табы с выбором способа оплаты
          <Tabs defaultValue="coins" value={paymentTab} onValueChange={setPaymentTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="coins">За монеты</TabsTrigger>
              <TabsTrigger value="rubles">За рубли</TabsTrigger>
            </TabsList>
            
            {/* Вкладка оплаты монетами */}
            <TabsContent value="coins" className="space-y-4 mt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="h-5 w-5 text-yellow-500" />
                  <span>Стоимость полной игры:</span>
                </div>
                <span className="font-bold">{fullGamePrice} монет</span>
              </div>
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="h-5 w-5 text-yellow-500" />
                  <span>Ваш баланс:</span>
                </div>
                <span className="font-bold">{user?.coins || 0} монет</span>
              </div>
              
              <div className="p-4 bg-amber-50 rounded-md">
                <p className="text-sm text-amber-700">После покупки вы получите доступ ко всем уровням игры и сможете проходить их в любом порядке.</p>
              </div>
              
              <div className="flex justify-end pt-4">
                <Button 
                  onClick={handlePurchaseFullGame} 
                  disabled={isPurchasing || !hasEnoughCoins}
                >
                  {isPurchasing ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Покупка...</>
                  ) : (
                    "Купить за монеты"
                  )}
                </Button>
              </div>
            </TabsContent>
            
            {/* Вкладка оплаты рублями */}
            <TabsContent value="rubles" className="space-y-4 mt-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5 text-green-500" />
                  <span>Стоимость полной игры:</span>
                </div>
                <span className="font-bold">10 000 ₽</span>
              </div>
              
              <div className="p-4 bg-green-50 rounded-md">
                <p className="text-sm text-green-700">Оплата производится через платежную систему Robokassa. После оплаты вы получите доступ ко всем уровням игры и бонус 1000 монет.</p>
              </div>
              
              <div className="flex justify-end pt-4">
                <Button 
                  onClick={handleCreateRobokassaPayment}
                  disabled={isPurchasing}
                  className="bg-green-600 hover:bg-green-700"
                >
                  {isPurchasing ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Создание платежа...</>
                  ) : (
                    "Купить за 10 000 ₽"
                  )}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        )}
        
        <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-4">
          <Button variant="outline" onClick={handleClose}>
            {confirmationUrl ? "Закрыть" : "Отмена"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}