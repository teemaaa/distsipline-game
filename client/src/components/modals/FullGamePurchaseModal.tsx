
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card.tsx";
import { Crown, Loader2, ShieldCheck, Star, Wallet, X } from "lucide-react";
import React, {useEffect, useState} from "react";
import {useMutation} from "@tanstack/react-query";
import {useToast} from "@/hooks/use-toast.ts";
import {useUser} from "@/contexts/UserContext.tsx";

interface FulGamePurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FullGamePurchaseModal({
                                                  isOpen,
                                                  onClose
                                                }: FulGamePurchaseModalProps) {
  const [fullGameType, setFullGameType] = useState<number>(30);
  const [fullGamePrice, setFullGamePrice] = useState<number>(2999);

  const [, setLocation] = useLocation();

  const fullGamePrices = {30: 2999, 90: 5999, 365: 9999};

  useEffect(() => {
    setFullGamePrice(fullGamePrices[fullGameType]);
  }, [fullGameType]);

  const handleGoToShop = () => {
    onClose();
    setLocation('/shop');
  };
  const { user, refetchUser } = useUser();
  const { toast } = useToast();

  const handlePurchaseFullGame = async () => {
    if (!user) return;
    try {
      // Создаем платеж в ЮКассе
      const response = await fetch('/api/create-fullgame-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId: user.telegram_id,
          fullGameDays: fullGameType,
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось создать платеж');
      }

      // Перенаправляем на страницу оплаты
      if (data.confirmation_url) {
        if (user?.is_vip || user?.telegram_id === "383243478") {
          window.location.href = data.confirmation_url;
        } else {
          if (window.Telegram.WebApp) {
            window.Telegram.WebApp.openLink(data.confirmation_url, '_blank');
          } else {
            window.open(data.confirmation_url, '_blank');
          }
          window.Telegram.WebApp.close();
        }
      } else {
        throw new Error('Не получен URL для оплаты');
      }
    } catch (error: any) {
      toast({
        title: "Ошибка",
        description: error.message || "Не удалось создать платеж",
        variant: "destructive"
      });
    }
  };

  const purchaseFullGameMutation = useMutation({
    mutationFn: async () => {
      return await handlePurchaseFullGame();
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось купить полную версию',
        variant: 'destructive',
      });
    }
  });

  return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="relative max-w-4xl max-h-[90vh] overflow-auto">

        <button 
  type="button" 
  onClick={() => onClose()} 
  className="absolute right-3 top-3 z-[100] p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 transition-all cursor-pointer"
>
  <X className="h-5 w-5" />
</button>

          <button onClick={onClose} className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 transition-opacity focus:outline-none z-10"><X className="h-5 w-5 text-gray-500" /></button>
        <DialogHeader>
            <DialogTitle>Приобрести полную версию</DialogTitle>
            <DialogDescription>
              Срок действие оплаченного тарифа закончился. Для продолжения игры необходимо {user?.allLevelsUnlocked ? 'продлить действие тарифа' : 'приобрести полную версию игры'}.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Card className="overflow-hidden">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg flex items-center gap-2">
                  <Crown className="h-6 w-6 text-yellow-500" />
                  Полная версия игры
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-3 bg-muted rounded-md px-3 py-1 justify-around">
                  <button style={{borderBottom: fullGameType === 30 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}
                          onClick={() => setFullGameType(30)}
                  >30 дней
                  </button>
                  <button style={{borderBottom: fullGameType === 90 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}
                          onClick={() => setFullGameType(90)}
                  >90 дней
                  </button>
                  <button style={{borderBottom: fullGameType === 365 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}
                          onClick={() => setFullGameType(365)}
                  >365 дней
                  </button>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 shrink-0 text-green-500"/>
                    <span>Доступ ко всем уровням игры на <b>
                            {fullGameType} дней
                          </b></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Crown className="h-5 w-5 shrink-0 text-green-500"/>
                    <span>10 уровней</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Star className="h-5 w-5 shrink-0 text-yellow-500"/>
                    <span>+{Math.round(fullGameType * 500 / 365 / 10) * 10} монет в подарок</span>
                  </div>
                </div>

                <div className="border-t pt-4 mt-2">
                  <div className="text-2xl font-bold mb-2">{user.is_vip ?
                    <span><strike>{fullGamePrice} ₽</strike> 0 ₽ (скидка VIP)</span> : `${fullGamePrice} ₽`}</div>
                  {/*<div className="text-2xl font-bold mb-2">*/}
                  {/*  <span>9999 ₽</span></div>*/}
                  <div className="text-sm text-muted-foreground mb-4">
                    Платёж за {fullGameType} дней
                  </div>
                  <Button
                    className="w-full"
                    size="lg"
                    disabled={purchaseFullGameMutation.isPending}
                    onClick={() => {
                      purchaseFullGameMutation.mutate()
                    }}
                  >
                    {purchaseFullGameMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2"/>
                    ) : (
                      <><Wallet className="h-4 w-4 mr-2"/> {user?.allLevelsUnlocked === true ? "Продлить" : "Купить"} полную версию</>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button onClick={handleGoToShop}>
              Перейти в магазин
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
  );
}
