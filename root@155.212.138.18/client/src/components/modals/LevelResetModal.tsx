import { useState } from 'react';
import { useUser } from '@/contexts/UserContext';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Coins } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface LevelResetModalProps {
  isOpen: boolean;
  onClose: () => void;
  levelId: number;
  currentLevel: number;
}

export default function LevelResetModal({ isOpen, onClose, levelId, currentLevel }: LevelResetModalProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isActivatingShield, setIsActivatingShield] = useState(false);
  
  // Константа для цены защиты
  const PROTECTION_PRICE = 250;

  // Мутация для сброса прогресса уровня
  const resetProgressMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/users/${user?.telegram_id}/game-progress/${levelId}/reset`, 
      'POST'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/game-progress`] });
      onClose();
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось сбросить прогресс уровня",
        variant: "destructive"
      });
    }
  });

  // Мутация для активации защиты от сброса
  const activateShieldMutation = useMutation({
    mutationFn: () => 
      apiRequest(`/api/users/${user?.telegram_id}/activate-level-reset-shield`, 
      'POST', 
      { levelId }),
    onSuccess: () => {
      // Обновляем данные пользователя и прогресса
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}`] });
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/game-progress`] });
      toast({
        title: "Пропущенный день прощён!",
        description: "Благодаря защите сброс уровня отменён. Защита была использована."
      });

      onClose();
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось активировать защиту от сброса прогресса",
        variant: "destructive"
      });
      setIsActivatingShield(false);
    }
  });
  
  const handleReset = () => {
    resetProgressMutation.mutate();
  };
  
  const handleActivateShield = () => {
    if ((user?.coins || 0) < PROTECTION_PRICE) {
      toast({
        title: "Недостаточно монет",
        description: `Для активации защиты требуется ${PROTECTION_PRICE} монет`,
        variant: "destructive"
      });
      return;
    }
    
    setIsActivatingShield(true);
    activateShieldMutation.mutate();
  };
  
  if (!isOpen || !user) return null;
  
  // Используем this для безопасного доступа к свойствам
  const hasShield = !!user.skipLevelReset;
  
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-md w-full p-5 shadow-lg">
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-full bg-amber-100 text-amber-600 mb-4">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Внимание! Прогресс уровня сброшен</h2>
          <p className="text-gray-600">
            Вы пропустили день и не выполнили необходимое количество задач. Ваш прогресс для уровня {currentLevel} был сброшен до начального.
            Вы начнёте прохождение уровня {currentLevel} с первого дня.
          </p>
        </div>
        
        {hasShield ? (
          <div className="bg-green-50 border border-green-200 rounded-md p-4 mb-5">
            <div className="flex items-start">
              <ShieldCheck className="h-5 w-5 text-green-600 mt-0.5 mr-2" />
              <div>
                <h3 className="font-medium text-green-700">У вас есть защита от сброса</h3>
                <p className="text-sm text-green-600">
                  Вы можете использовать её, чтобы сохранить свой прогресс и продолжить с того места, на котором остановились.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-blue-50 border border-blue-200 rounded-md p-4 mb-5">
            <div className="flex items-start">
              <ShieldCheck className="h-5 w-5 text-blue-600 mt-0.5 mr-2" />
              <div>
                <h3 className="font-medium text-blue-700">Защита от сброса прогресса</h3>
                <p className="text-sm text-blue-600">
                  Вы можете приобрести защиту для сохранения прогресса уровня за <span className="font-bold">{PROTECTION_PRICE}</span> монет. 
                  Эта защита действует только один раз и будет удалена после использования.
                  При следующем пропуске вы сможете снова купить защиту.
                </p>
              </div>
            </div>
          </div>
        )}
        
        <div className="flex flex-col gap-3">
          {hasShield ? (
            <Button 
              className="w-full bg-green-600 hover:bg-green-700"
              onClick={handleActivateShield}
              disabled={isActivatingShield}
            >
              <ShieldCheck className="mr-2 h-4 w-4" />
              Активировать защиту от сброса
            </Button>
          ) : (
            <Button 
              className="w-full"
              onClick={handleActivateShield}
              disabled={isActivatingShield || (user.coins || 0) < PROTECTION_PRICE}
            >
              <Coins className="mr-2 h-4 w-4" />
              Купить защиту за {PROTECTION_PRICE} монет
            </Button>
          )}
          
          <Button 
            variant="outline" 
            className="w-full" 
            onClick={handleReset}
          >
            Начать уровень заново
          </Button>
        </div>
      </div>
    </div>
  );
}