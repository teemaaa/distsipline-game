
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useLocation } from 'wouter';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from "@/components/ui/card.tsx";
import {Coins, Crown, Loader2, ShieldCheck, Star, Trophy, Wallet} from "lucide-react";
import React, {useEffect, useState} from "react";
import {useUser} from "@/contexts/UserContext.tsx";
import {useToast} from "@/hooks/use-toast.ts";
import {useMutation} from "@tanstack/react-query";
import {queryClient} from "@/lib/queryClient.ts";

interface FirstLevelPurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function FirstLevelPurchaseModal({ 
  isOpen, 
  onClose 
}: FirstLevelPurchaseModalProps) {
  const [fullGameType, setFullGameType] = useState<number>(30);
  const [fullGamePrice, setFullGamePrice] = useState<number>(2999);
  const [, setLocation] = useLocation();
  const { user, refetchUser } = useUser();
  const { toast } = useToast();

  const fullGamePrices = {30: 2999, 90: 5999, 365: 9999};

  useEffect(() => {
    setFullGamePrice(fullGamePrices[fullGameType]);
  }, [fullGameType]);

  const handleGoToShop = () => {
    onClose();
    setLocation('/shop');
  };

  const handleFirstLevelPurchase = async () => {
    if (!user) return;
    try {
      // Создаем платеж для покупки первого уровня за 1 рубль
      const response = await fetch('/api/payments/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: 1,
          description: 'Покупка первого уровня',
          type: 'first_level',
          userId: user.telegram_id,
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось создать платеж');
      }
      // Перенаправляем на страницу оплаты
      if (data.confirmation_url) {
        // Если вип-пользователь, то открываем ссылку внутри приложения
        if (user?.is_vip || user?.telegram_id === "383243478") {
          window.location.href = data.confirmation_url;
          // Иначе перенаправляем на внешнюю страницу оплаты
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
        description: error.message || "Не удалось создать платеж для первого уровня",
        variant: "destructive"
      });
    }
  };

  const handlePurchaseFullGame = async () => {
    if (!user) return;
    try {
      // Создаем платеж в Робокассе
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
        // Если вип-пользователь, то открываем ссылку внутри приложения
        if (user?.is_vip || user?.telegram_id === "383243478") {
          window.location.href = data.confirmation_url;
          // Иначе перенаправляем на внешнюю страницу оплаты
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


  const firstLevelPurchaseMutation = useMutation({
    mutationFn: async () => {
      return await handleFirstLevelPurchase();
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось купить первый уровень',
        variant: 'destructive',
      });
    }
  });

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto" >
        <DialogHeader>
          <DialogTitle>Покупка игры</DialogTitle>
          <DialogDescription>
            Для начала игры необходимо приобрести полную версию.
          </DialogDescription>
        </DialogHeader>
        <div>
          {/*<Card className="overflow-hidden mb-4">*/}
          {/*  <CardHeader className="pb-3">*/}
          {/*    <CardTitle className="text-lg flex items-center gap-2">*/}
          {/*      <Star className="h-6 w-6 text-yellow-500" />*/}
          {/*      Первый уровень*/}
          {/*    </CardTitle>*/}
          {/*  </CardHeader>*/}
          {/*  <CardContent className="space-y-4">*/}
          {/*    <div className="flex flex-col gap-2">*/}
          {/*      <div className="flex items-center gap-2">*/}
          {/*        <ShieldCheck className="h-5 w-5 shrink-0 text-green-500" />*/}
          {/*        <span>Доступ к 1 уровню на 7 дней</span>*/}
          {/*      </div>*/}
          {/*      <div className="flex items-center gap-2">*/}
          {/*        <Coins className="h-5 w-5 shrink-0 text-yellow-500" />*/}
          {/*        <span>+100 монет в подарок</span>*/}
          {/*      </div>*/}
          {/*    </div>*/}

          {/*    <div className="border-t pt-4 mt-2">*/}
          {/*      <div className="text-2xl font-bold mb-2">{user.is_vip ? <span><strike>99 ₽</strike> 0 ₽ (скидка VIP)</span>: "99 ₽"}</div>*/}
          {/*      <div className="text-sm text-muted-foreground mb-4">*/}
          {/*        Единоразовый платеж*/}
          {/*      </div>*/}
          {/*      <Button*/}
          {/*          className="w-full"*/}
          {/*          size="lg"*/}
          {/*          onClick={() => firstLevelPurchaseMutation.mutate()}*/}
          {/*      >*/}
          {/*        {firstLevelPurchaseMutation.isPending ? (*/}
          {/*            <Loader2 className="h-4 w-4 animate-spin mr-2" />*/}
          {/*        ) : (*/}
          {/*            <><Wallet className="h-4 w-4 mr-2" /> Купить первый уровень</>*/}
          {/*        )}*/}
          {/*      </Button>*/}
          {/*    </div>*/}
          {/*  </CardContent>*/}
          {/*</Card>*/}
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
