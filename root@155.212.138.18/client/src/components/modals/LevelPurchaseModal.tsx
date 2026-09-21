import { useState } from 'react';
import { Coins, Loader2 } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { apiRequest } from '@/lib/queryClient';

interface LevelPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  levelNumber: number;
}

export default function LevelPurchaseModal({ 
  isOpen, 
  onClose,
  levelNumber
}: LevelPurchaseModalProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isPurchasing, setIsPurchasing] = useState(false);
  
  // Расчет стоимости уровня (250 * (номер уровня - 1))
  const levelPrice = (levelNumber > 1) ? (levelNumber - 1) * 250 : 0;
  
  // Проверяем, достаточно ли монет у пользователя
  const hasEnoughCoins = user && (user.coins || 0) >= levelPrice;

  // Мутация для повышения уровня пользователя
  const levelUpMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/users/${user?.telegram_id}/level-up`, 
      'POST', 
      { newLevel: levelNumber }),
    onSuccess: () => {
      // Обновляем данные пользователя после успешного повышения уровня
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'game-progress'] });
      
      toast({
        title: "Уровень повышен!",
        description: `Вы успешно перешли на уровень ${levelNumber}`
      });
      
      // Принудительно обновляем данные пользователя и прогресс
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'game-progress'] });
        
        // После обновления данных закрываем модальное окно
        onClose();
        
        // Если пользователь на главной странице, перенаправляем на карту игры
        if (window.location.pathname === '/') {
          window.location.href = '/game-map';
        }
      }, 1000);
    },
    onError: (error) => {
      console.error("Ошибка при повышении уровня:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось повысить уровень",
        variant: "destructive"
      });
      setIsPurchasing(false);
    }
  });
  
  // Функция для покупки уровня за монеты
  const handlePurchaseLevel = () => {
    if (!user) return;
    
    // Проверяем, достаточно ли монет
    if (!hasEnoughCoins) {
      toast({
        title: "Недостаточно монет",
        description: `Для покупки уровня ${levelNumber} требуется ${levelPrice} монет`,
        variant: "destructive"
      });
      return;
    }
    
    setIsPurchasing(true);
    
    // Отправляем запрос на покупку уровня
    apiRequest(`/api/users/${user.telegram_id}/purchase-item`, 'POST', {
      itemId: `level_${levelNumber}`,
      price: levelPrice
    })
      .then(() => {
        // После успешной покупки повышаем уровень
        levelUpMutation.mutate();
      })
      .catch((error) => {
        console.error("Ошибка при покупке уровня:", error);
        toast({
          title: "Ошибка",
          description: "Не удалось приобрести уровень",
          variant: "destructive"
        });
        setIsPurchasing(false);
      });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Приобрести уровень {levelNumber}</DialogTitle>
          <DialogDescription>
            Приобретите доступ к уровню за монеты.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-yellow-500" />
              <span>Стоимость уровня:</span>
            </div>
            <span className="font-bold">{levelPrice} монет</span>
          </div>
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-5 w-5 text-yellow-500" />
              <span>Ваш баланс:</span>
            </div>
            <span className="font-bold">{user?.coins || 0} монет</span>
          </div>
          
          <div className="p-4 bg-amber-50 rounded-md">
            <p className="text-sm text-amber-700">После покупки вы получите доступ к уровню {levelNumber} и сможете выполнять задания этого уровня.</p>
          </div>
        </div>
        <DialogFooter className="flex flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button 
            onClick={handlePurchaseLevel} 
            disabled={isPurchasing || !hasEnoughCoins}
          >
            {isPurchasing ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Покупка...</>
            ) : (
              "Купить за монеты"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}