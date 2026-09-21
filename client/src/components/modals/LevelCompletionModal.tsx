import { useState } from 'react';
import { Check, ChevronRight, Star, Coins, ShoppingBag, CreditCard } from 'lucide-react';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { apiRequest } from '@/lib/queryClient';
import FirstLevelPurchaseModal from './FirstLevelPurchaseModal';
import LevelPurchaseModal from './LevelPurchaseModal';
import FullGamePurchaseModal from './FullGamePurchaseModal';

interface LevelCompletionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLevel: number;
  nextLevel: number;
  levelPrice?: number;
  onOpenShop: () => void;
}

export default function LevelCompletionModal({ 
  isOpen, 
  onClose, 
  currentLevel, 
  nextLevel, 
  levelPrice, 
  onOpenShop 
}: LevelCompletionModalProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isPurchasing, setIsPurchasing] = useState(false);
  
  // Состояния для модальных окон покупки уровней
  const [isFirstLevelPurchaseOpen, setIsFirstLevelPurchaseOpen] = useState(false);
  const [isLevelPurchaseOpen, setIsLevelPurchaseOpen] = useState(false);
  const [isFullGamePurchaseOpen, setIsFullGamePurchaseOpen] = useState(false);

  // Мутация для повышения уровня пользователя
  const levelUpMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/users/${user?.telegram_id}/level-up`, 
      'POST', 
      { newLevel: nextLevel }),
    onSuccess: () => {
      // Обновляем данные пользователя после успешного повышения уровня
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'game-progress'] });
      
      toast({
        title: "Уровень повышен!",
        description: `Вы успешно перешли на уровень ${nextLevel}`
      });
      
      // Принудительно обновляем данные пользователя и прогресс
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'game-progress'] });
        
        // После обновления данных перенаправляем на страницу /game-map
        if (window.location.pathname === '/') {
          window.location.href = '/game-map';
        } else {
          onClose();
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
  
  // Обработчик открытия нужного модального окна покупки
  const handleOpenPurchaseModal = (type: 'first' | 'full') => {
    onClose(); // Закрываем текущее модальное окно
    
    // В зависимости от типа открываем соответствующее модальное окно
    if (type === 'first') {
      setIsFirstLevelPurchaseOpen(true);
    } else if (type === 'full') {
      setIsFullGamePurchaseOpen(true);
    }
  };
  
  // Открытие магазина для покупки всех уровней
  const handleOpenShop = () => {
    onClose();
    onOpenShop();
  };
  
  if (!isOpen || !user) return null;

  // Проверяем, если у пользователя уже разблокированы все уровни
  if (user.allLevelsUnlocked || (user.first_level_demo_days && user.first_level_demo_days > 0)) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg max-w-md w-full p-5 shadow-lg">
          <div className="text-center mb-5">
            <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-green-100 text-green-600 mb-4">
              <Check className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Уровень {currentLevel} завершен!</h2>
            <p className="text-gray-600">
              Поздравляем! Вы успешно завершили уровень {currentLevel} и перешли на уровень {nextLevel}! <br/>
                Продолжайте двигаться вперёд!
            </p>
          </div>
          
          <div className="mt-6">
            <Button 
              className="w-full" 
              onClick={() => {
                // Если у пользователя все уровни разблокированы,
                // просто закрываем модальное окно и обновляем уровень
                levelUpMutation.mutate();
              }}
            >
              Продолжить
            </Button>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <>
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-lg max-w-md w-full p-5 shadow-lg">
          <div className="text-center mb-5">
            <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-green-100 text-green-600 mb-4">
              <Check className="h-8 w-8" />
            </div>
            <h2 className="text-xl font-semibold text-gray-900 mb-2">Уровень {currentLevel} завершен!</h2>
            <p className="text-gray-600">
              Поздравляем! Вы успешно завершили уровень {currentLevel}. Теперь вы можете перейти на уровень {nextLevel}.
            </p>
          </div>
          
          <div className="bg-amber-50 border border-amber-200 rounded-md p-4 mb-5">
            <div className="flex items-start">
              <Star className="h-5 w-5 text-amber-600 mt-0.5 mr-2" />
              <div>
                <h3 className="font-medium text-amber-700">Для продолжения необходимо купить полную версию игры</h3>
              </div>
            </div>
          </div>
          
          <div className="flex flex-col gap-3">

            <Button 
              variant="outline"
              className="w-full flex items-center justify-center gap-2"
              onClick={() => handleOpenPurchaseModal('full')}
            >
              <CreditCard className="h-4 w-4" />
              <span>Купить полную версию игры</span>
            </Button>
            
            <Button 
              variant="ghost"
              className="w-full text-gray-500"
              onClick={onClose}
            >
              Отмена
            </Button>
          </div>
        </div>
      </div>
      
      {/* Модальное окно покупки первого уровня */}
      <FirstLevelPurchaseModal
        isOpen={isFirstLevelPurchaseOpen}
        onClose={() => setIsFirstLevelPurchaseOpen(false)}
      />
      
      {/* Модальное окно покупки полной игры */}
      <FullGamePurchaseModal
        isOpen={isFullGamePurchaseOpen}
        onClose={() => setIsFullGamePurchaseOpen(false)}
      />
    </>
  );
}