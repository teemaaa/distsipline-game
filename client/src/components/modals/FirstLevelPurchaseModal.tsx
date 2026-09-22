import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Crown, Sparkles } from "lucide-react";
import React, { useState } from "react";
import { useUser } from "@/contexts/UserContext.tsx";
import { useToast } from "@/hooks/use-toast.ts";
import { queryClient } from "@/lib/queryClient.ts";

interface FirstLevelPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FirstLevelPurchaseModal({ 
  isOpen, 
  onClose 
}: FirstLevelPurchaseModalProps) {
  const { user, refetchUser } = useUser();
  const { toast } = useToast();
  const [isActivatingTrial, setIsActivatingTrial] = useState(false);
  const [isBuyingFull, setIsBuyingFull] = useState(false);

  const isBlocked = Boolean(user && (+user.level === 0 || (+user.level === 1 && Number(user.first_level_demo_days) <= 0 && !user.allLevelsUnlocked)));

  const handleStartFreeTrial = async () => {
    if (!user) return;
    setIsActivatingTrial(true);
    try {
      const res = await fetch(`/api/users/${user.telegram_id}/activate-trial`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });
      if (res.ok) {
        toast({
          title: "Пробный период активирован!",
          description: "Вам открыт 1 уровень бесплатно на 7 дней."
        });
        await refetchUser();
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/game-progress`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks`] });
        onClose();
      } else {
        throw new Error("Не удалось активировать пробный период");
      }
    } catch (e: any) {
      toast({
        title: "Ошибка",
        description: e.message,
        variant: "destructive"
      });
    } finally {
      setIsActivatingTrial(false);
    }
  };

  const handleFullGamePurchase = async () => {
    if (!user) return;
    setIsBuyingFull(true);
    try {
      const response = await fetch('/api/create-fullgame-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.telegram_id,
          fullGameDays: 365,
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Ошибка создания платежа');
      if (data.confirmation_url) {
        const tg = (window as any).Telegram?.WebApp;
        if (tg?.openLink) {
          tg.openLink(data.confirmation_url, '_blank');
        } else {
          window.open(data.confirmation_url, '_blank');
        }
      }
    } catch (e: any) {
      toast({ title: 'Ошибка', description: e.message, variant: 'destructive' });
    } finally {
      setIsBuyingFull(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open && !isBlocked) {
        onClose();
      }
    }}>
      <DialogContent className="relative max-w-md max-h-[95vh] overflow-y-auto p-5 [&>button]:hidden"
        onPointerDownOutside={(e) => { if (isBlocked) e.preventDefault(); }}
        onEscapeKeyDown={(e) => { if (isBlocked) e.preventDefault(); }}
      >
        <DialogHeader className="text-center">
          <DialogTitle className="text-xl font-bold">
            {user && +user.level === 0 ? "Добро пожаловать в игру!" : "Пробный период завершён"}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground mt-1">
            {user?.level === 0 
              ? "Для старта выберите бесплатный пробный период или полную версию игры" 
              : "Для перехода на 2 уровень и продолжения игры приобретите полную версию"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 my-2">
          {/* Вариант 1: Бесплатный доступ (только для новичков) */}
          {Boolean(user && +user.level === 0) && (
            <div className="border-2 border-blue-400 bg-blue-50/60 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-base text-blue-950 flex items-center gap-1">
                    <Sparkles className="w-4 h-4 text-blue-600" />
                    1 Уровень (Тестовый период)
                  </span>
                  <span className="bg-blue-600 text-white text-xs font-semibold px-2.5 py-0.5 rounded-full">
                    7 дней бесплатно
                  </span>
                </div>
                <p className="text-xs text-gray-600 mb-3">
                  Полный доступ к заданиям 1 уровня на 7 дней. Без привязки карты и скрытых списаний.
                </p>
              </div>
              <Button
                onClick={handleStartFreeTrial}
                disabled={isActivatingTrial}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 rounded-xl text-sm"
              >
                {isActivatingTrial ? "Активация..." : "Начать бесплатно (7 дней)"}
              </Button>
            </div>
          )}

          {Boolean(user && +user.level === 0) && (
            <div className="text-center text-xs text-gray-400 font-semibold tracking-wider">ИЛИ</div>
          )}

          {/* Вариант 2: Полная игра */}
          <div className="border-2 border-amber-400 bg-gradient-to-b from-amber-50/80 to-amber-100/40 rounded-2xl p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="font-bold text-base text-amber-950 flex items-center gap-1.5">
                <Crown className="w-5 h-5 text-amber-500" />
                Полная версия игры
              </span>
              <span className="text-lg font-extrabold text-amber-700">10 000 ₽</span>
            </div>

            <ul className="text-xs text-gray-700 space-y-1.5 pl-1">
              <li className="flex items-center gap-1.5">✓ Все 10 уровней дисциплины без ограничений</li>
              <li className="flex items-center gap-1.5">✓ Доступ к дуэлям со ставками и рейтингам</li>
              <li className="flex items-center gap-1.5">✓ Пожизненный доступ к сообществу</li>
            </ul>

            <Button
              onClick={handleFullGamePurchase}
              disabled={isBuyingFull}
              className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-2.5 rounded-xl shadow text-sm"
            >
              {isBuyingFull ? "Переход к оплате..." : "Купить полную версию (10 000 ₽)"}
            </Button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 px-4 mt-3 rounded-xl border border-red-500 text-red-500 hover:bg-red-50 font-medium text-sm transition-colors text-center"
              >
                Закрыть
              </button>

          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
