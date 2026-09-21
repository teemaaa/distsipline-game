import React, {useEffect, useState} from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useUser } from '@/contexts/UserContext';
import { queryClient, apiRequest } from '@/lib/queryClient';
import { SHOP_EMOJIS, SHOP_BADGES } from '@/constants/shop';
import {
  Coins,
  ShieldCheck,
  AlertCircle,
  Award,
  Star,
  Shield,
  Trophy,
  Brain,
  Crown,
  Loader2,
  Wallet,
  Gift,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  Copy,
  Check
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { useToast } from '@/hooks/use-toast';
import {getBadgeIcon} from "@/components/ui/get-badge-icon.tsx";

export default function ShopPage() {
  const { user, refetchUser } = useUser();
  const { toast } = useToast();
  const [tab, setTab] = useState('shop');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showOutput, setShowOutput] = useState<boolean>(false);
  const [cardNumber, setCardNumber] = useState<string>('');
  const [cardHolder, setCardHolder] = useState<string>('');
  const [outputSum, setOutputSum] = useState<number | null>(null);
  const [fullGameType, setFullGameType] = useState<number>(30);
  const [fullGamePrice, setFullGamePrice] = useState<number>(2999);

  if (outputSum > +user?.rubles) {
    setOutputSum(+user?.rubles);
  }

  const fullGamePrices = {30: 2999, 90: 5999, 365: 9999};

  useEffect(() => {
    setFullGamePrice(fullGamePrices[fullGameType]);
  }, [fullGameType]);

  // Функция для копирования данных в буфер обмена
  const copyToClipboard = (text: string, field: string) => {
    // Создаем временный элемент для копирования
    const tempElement = document.createElement('textarea');
    tempElement.value = text;
    document.body.appendChild(tempElement);
    tempElement.select();
    
    try {
      // Пытаемся скопировать с использованием Document.execCommand (для поддержки старых браузеров)
      const success = document.execCommand('copy');
      if (success) {
        setCopiedField(field);
        toast({
          title: 'Скопировано',
          description: 'Данные скопированы в буфер обмена',
        });
        
        // Сбрасываем статус копирования через 2 секунды
        setTimeout(() => {
          setCopiedField(null);
        }, 2000);
      } else {
        // Если execCommand не сработал, пробуем современный API
        navigator.clipboard.writeText(text).then(() => {
          setCopiedField(field);
          toast({
            title: 'Скопировано',
            description: 'Данные скопированы в буфер обмена',
          });
          
          // Сбрасываем статус копирования через 2 секунды
          setTimeout(() => {
            setCopiedField(null);
          }, 2000);
        }).catch(err => {
          console.error('Не удалось скопировать текст: ', err);
          toast({
            title: 'Ошибка',
            description: 'Не удалось скопировать данные',
            variant: 'destructive'
          });
        });
      }
    } catch (err) {
      console.error('Ошибка при копировании: ', err);
      toast({
        title: 'Ошибка',
        description: 'Не удалось скопировать данные',
        variant: 'destructive'
      });
    } finally {
      // Удаляем временный элемент
      document.body.removeChild(tempElement);
    }
  };
  

  // Fetch user's emojis
  const { data: userEmojis, isLoading: isLoadingEmojis } = useQuery({
    queryKey: ['/api/users', user?.telegram_id, 'emojis'],
    queryFn: async () => {
      if (!user?.telegram_id) return [];
      const response = await fetch(`/api/users/${user.telegram_id}/emojis`);
      if (!response.ok) {
        throw new Error('Failed to fetch user emojis');
      }
      return response.json();
    },
    enabled: !!user?.telegram_id,
  });

  // Fetch user's badges
  const { data: userBadges, isLoading: isLoadingBadges } = useQuery({
    queryKey: ['/api/users', user?.telegram_id, 'badges'],
    queryFn: async () => {
      if (!user?.telegram_id) return [];
      const response = await fetch(`/api/users/${user.telegram_id}/badges`);
      if (!response.ok) {
        throw new Error('Failed to fetch user badges');
      }
      return response.json();
    },
    enabled: !!user?.telegram_id,
  });

  // Handle full game purchase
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
        // Если вип-пользователь, то открываем ссылку внутри приложения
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
  
  // Handle first level purchase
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
        } else {
          if (window.Telegram.WebApp) {
            window.Telegram.WebApp.openLink(data.confirmation_url, '_blank');
            // Иначе перенаправляем на внешнюю страницу оплаты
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

  // Check if user owns an emoji
  const doesUserOwnEmoji = (emojiId: number) => {
    return userEmojis?.some(item => item.emojiId === emojiId);
  };

  // Check if user active an emoji
  const doesUserActiveEmoji = (emojiId: number) => {
    return userEmojis?.some(item => item.emojiId === emojiId && item.is_active);
  };

  // Check if user owns a badge
  const doesUserOwnBadge = (badgeId: number) => {
    return userBadges?.some(item => item.badgeId === badgeId);
  };

  // Check if user active a badge
  const doesUserActiveBadge = (badgeId: number) => {
    return userBadges?.some(item => item.badgeId === badgeId && item.is_active);
  };

  // Проверка статуса "Великий"
  const checkGreatStatusMutation = useMutation({
    mutationFn: async () => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/check-great-status`, 'POST');
    },
    onSuccess: (response) => {
      if (response.isGreat && !user.is_great) {
        toast({
          title: 'Поздравляем!',
          description: 'Вы получили статус "Великий"!',
          variant: 'default',
        });
        // Обновляем данные пользователя чтобы отобразить новый статус
        queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
        refetchUser();
      }
    },
    onError: (error) => {
      console.error('Ошибка при проверке статуса "Великий":', error);
    }
  });
  
  // Функция для проверки статуса "Великий" после покупки
  const checkGreatStatusAfterPurchase = () => {
    try {
      checkGreatStatusMutation.mutate();
    } catch (error) {
      console.error('Ошибка при проверке статуса "Великий":', error);
    }
  };

  // Purchase emoji mutation
  const purchaseEmojiMutation = useMutation({
    mutationFn: async ({ emojiId }: { emojiId: number }) => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/emojis/${emojiId}`, 'POST');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'emojis'] });
      refetchUser();
      toast({
        title: 'Успех!',
        description: 'Эмодзи успешно куплен',
        variant: 'default',
      });
      
      // Проверяем статус "Великий" после покупки
      checkGreatStatusAfterPurchase();
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось купить эмодзи',
        variant: 'destructive',
      });
    }
  });

  // Change emoji mutation
  const changeEmojiMutation = useMutation({
    mutationFn: async ({ emojiId }: { emojiId: number }) => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/emojis/${emojiId}/activate`, 'PATCH');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'emojis'] });
      refetchUser();
      toast({
        title: 'Успех!',
        description: 'Эмодзи успешно выбран',
        variant: 'default',
      });
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось выбрать эмодзи',
        variant: 'destructive',
      });
    }
  });

  // Purchase badge mutation
  const purchaseBadgeMutation = useMutation({
    mutationFn: async ({ badgeId }: { badgeId: number }) => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/badges/${badgeId}`, 'POST');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'badges'] });
      refetchUser();
      toast({
        title: 'Успех!',
        description: 'Значок успешно куплен',
        variant: 'default',
      });
      
      // Проверяем статус "Великий" после покупки значка
      checkGreatStatusAfterPurchase();
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось купить значок',
        variant: 'destructive',
      });
    }
  });

  // Change badge mutation
  const changeBadgeMutation = useMutation({
    mutationFn: async ({ badgeId }: { badgeId: number }) => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/badges/${badgeId}/activate`, 'PATCH');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id, 'badges'] });
      refetchUser();
      toast({
        title: 'Успех!',
        description: 'Бейдж успешно выбран',
        variant: 'default',
      });
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось выбрать бейдж',
        variant: 'destructive',
      });
    }
  });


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
  
  // Purchase first level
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
  
  // Purchase reset protection
  const purchaseResetProtectionMutation = useMutation({
    mutationFn: async () => {
      if (!user?.telegram_id) throw new Error('No user logged in');
      return await apiRequest(`/api/users/${user.telegram_id}/skip-level-reset`, 'POST');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/users', user?.telegram_id] });
      refetchUser();
      toast({
        title: 'Успех!',
        description: 'Защита от сброса прогресса приобретена',
        variant: 'default',
      });
    },
    onError: (error) => {
      toast({
        title: 'Ошибка',
        description: error instanceof Error ? error.message : 'Не удалось купить защиту от сброса',
        variant: 'destructive',
      });
    }
  });


  // Событие отправки заявки на вывод средств
  const createOutputHandler = async () => {
    if (!user) return;
    if (!cardHolder || !cardNumber || !outputSum) {
      toast({
        title: "Ошибка",
        description: "Указаны не все данные",
        variant: "destructive"
      });
      return;
    }
    if (cardNumber.length !== 16) {
      toast({
        title: "Ошибка",
        description: "Не корректно указан номер карты",
        variant: "destructive"
      });
      return;
    }
    if (+outputSum <= 0 || +outputSum > +user.rubles) {
      toast({
        title: "Ошибка",
        description: "Недопустимая сумма вывода",
        variant: "destructive"
      });
      return;
    }
    try {

      const response = await fetch(`/api/users/${user.telegram_id}/withdrawals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: outputSum,
          card_number: cardNumber,
          card_holder: cardHolder,
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Не удалось создать заявку на вывод');
      } else {
        await refetchUser();
        toast({
          title: "Заявка на вывод",
          description: `Заявка на вывод ${outputSum} ₽ успешно создана`,
        });
      }


    } catch (error: any) {
      toast({
        title: "Ошибка",
        description: error.message || "Не удалось создать платеж для первого уровня",
        variant: "destructive"
      });
      setShowOutput(false);
    }
  }

  if (!user) {
    return (
      <div className="w-full flex justify-center py-4 px-2 flex justify-center items-center h-[80vh] max-w-xl mx-auto">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-2">Загрузка...</span>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto py-6 px-4 flex flex-col items-center gap-6">
      <div className="flex flex-col items-center w-full gap-6">
        <div className="flex flex-col items-center w-full gap-6">
          

          {/* Shop Items */}
          <Card className="w-full max-w-xl mx-auto shadow-lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 mx-auto max-w-2xl">
                <Gift className="h-5 w-5" />
                Магазин
              </CardTitle>
              <CardDescription>Покупка предметов и бонусов</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="special" className="space-y-4">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="special">Особые</TabsTrigger>
                  <TabsTrigger value="emojis">Эмодзи</TabsTrigger>
                  <TabsTrigger value="badges">Значки</TabsTrigger>
                </TabsList>

                <TabsContent value="emojis" className="space-y-4">
                  <div className="flex flex-col items-center w-full gap-6">
                    {SHOP_EMOJIS.map((emoji) => (
                      <Card key={emoji.id} className="overflow-hidden">
                        <CardHeader className="p-4">
                          <div className="text-3xl text-center mb-2">{emoji.symbol}</div>
                          <CardTitle className="text-center text-sm">{emoji.name}</CardTitle>
                        </CardHeader>
                        <CardFooter className="p-4 pt-0" style={{display: 'flex', gap: '10px'}}>
                          {!doesUserOwnEmoji(emoji.id) && <Button
                            variant="default" 
                            className="w-full" 
                            disabled={(user.coins || 0) < emoji.price}
                            onClick={() => purchaseEmojiMutation.mutate({ emojiId: emoji.id })}
                          >
                            <Coins className="h-4 w-4 mr-2" />
                            {emoji.price}
                          </Button>}
                          {doesUserOwnEmoji(emoji.id) && (
                              <Button
                                  variant="default"
                                  className="w-full"
                                  disabled={doesUserActiveEmoji(emoji.id) || (user.coins || 0) < emoji.price}
                                  onClick={() => changeEmojiMutation.mutate({ emojiId: emoji.id })}
                              >
                                {doesUserActiveEmoji(emoji.id) ? 'Выбран' : 'Выбрать'}
                              </Button>
                          )}
                        </CardFooter>
                      </Card>
                    ))}
                  </div>
                </TabsContent>

                <TabsContent value="badges" className="space-y-4">
                  <div className="flex flex-col items-center w-full gap-6">
                    {SHOP_BADGES.map((badge) => (
                      <Card key={badge.id} className="overflow-hidden">
                        <CardHeader className="p-4">
                          <div className="flex justify-center mb-2">
                            {getBadgeIcon(badge.icon, badge.id)}
                          </div>
                          <CardTitle className="text-center text-sm">{badge.name}</CardTitle>
                        </CardHeader>
                        <CardFooter className="p-4 pt-0" style={{display: 'flex', gap: '10px'}}>
                          {!doesUserOwnBadge(badge.id) && <Button
                              variant="default"
                              className="w-full"
                              disabled={badge.price == 0 || (user.coins || 0) < badge.price}
                              onClick={() => purchaseBadgeMutation.mutate({badgeId: badge.id})}
                          >
                            <Coins className="h-4 w-4 mr-2"/>
                            {badge.price}
                          </Button>}
                          {doesUserOwnBadge(badge.id) && (
                              <Button
                                  variant="default"
                                  className="w-full"
                                  disabled={doesUserActiveBadge(badge.id) || (user.coins || 0) < badge.price}
                                  onClick={() => changeBadgeMutation.mutate({ badgeId: badge.id })}
                              >
                                {doesUserActiveBadge(badge.id) ? 'Выбран' : 'Выбрать'}
                              </Button>
                          )}
                        </CardFooter>
                      </Card>
                    ))}
                  </div>
                </TabsContent>
                <TabsContent value="special" className="space-y-4">
                  {/*<Card className="overflow-hidden mb-4 max-w-xl w-full mx-auto shadow-lg">*/}
                  {/*  <CardHeader className="pb-3">*/}
                  {/*    <CardTitle className="text-xl flex items-center gap-2">*/}
                  {/*      <Crown className="h-6 w-6 text-yellow-500" />*/}
                  {/*      Полная версия игры*/}
                  {/*    </CardTitle>*/}
                  {/*    <CardDescription>*/}
                  {/*      Получите доступ ко всем уровням и функциям без ограничений*/}
                  {/*    </CardDescription>*/}
                  {/*  </CardHeader>*/}
                  {/*  <CardContent className="space-y-4">*/}
                  {/*    <div className="flex gap-3 bg-muted rounded-md px-3 py-1 justify-around">*/}
                  {/*      <button style={{borderBottom: fullGameType === 30 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}*/}
                  {/*              onClick={() => setFullGameType(30)}*/}
                  {/*      >30 дней*/}
                  {/*      </button>*/}
                  {/*      <button style={{borderBottom: fullGameType === 90 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}*/}
                  {/*              onClick={() => setFullGameType(90)}*/}
                  {/*      >90 дней*/}
                  {/*      </button>*/}
                  {/*      <button style={{borderBottom: fullGameType === 365 ? "2px #2765a0 solid" : "2px #c7e2ff solid"}}*/}
                  {/*              onClick={() => setFullGameType(365)}*/}
                  {/*      >365 дней*/}
                  {/*      </button>*/}
                  {/*    </div>*/}
                  {/*    <div className="flex flex-col gap-2">*/}
                  {/*      <div className="flex items-center gap-2">*/}
                  {/*        <ShieldCheck className="h-5 w-5 shrink-0 text-green-500"/>*/}
                  {/*        <span>Доступ ко всем уровням игры на <b>*/}
                  {/*          {fullGameType} дней*/}
                  {/*        </b></span>*/}
                  {/*      </div>*/}
                  {/*      <div className="flex items-center gap-2">*/}
                  {/*        <Crown className="h-5 w-5 shrink-0 text-green-500"/>*/}
                  {/*        <span>10 уровней</span>*/}
                  {/*      </div>*/}
                  {/*      <div className="flex items-center gap-2">*/}
                  {/*        <Star className="h-5 w-5 shrink-0 text-yellow-500"/>*/}
                  {/*        <span>+{Math.round(fullGameType * 500 / 365 /10) * 10} монет в подарок</span>*/}
                  {/*      </div>*/}
                  {/*      <div className="flex items-center gap-2">*/}
                  {/*        <Trophy className="h-5 w-5 shrink-0 text-blue-500"/>*/}
                  {/*        <span>Все ачивки и награды будут открываться быстрее</span>*/}
                  {/*      </div>*/}
                  {/*      <div className="flex items-center gap-2">*/}
                  {/*        <Crown className="h-5 w-5 shrink-0 text-purple-500"/>*/}
                  {/*        <span>Эксклюзивный значок премиум-пользователя</span>*/}
                  {/*      </div>*/}
                  {/*    </div>*/}

                  {/*    <div className="border-t pt-4 mt-2">*/}
                  {/*      <div className="text-2xl font-bold mb-2">{user.is_vip ?*/}
                  {/*        <span><strike>{fullGamePrice} ₽</strike> 0 ₽ (скидка VIP)</span> : `${fullGamePrice} ₽`}</div>*/}
                  {/*      /!*<div className="text-2xl font-bold mb-2">*!/*/}
                  {/*      /!*    <span>9999 ₽</span></div>*!/*/}
                  {/*      <div className="text-sm text-muted-foreground mb-4">*/}
                  {/*        Платёж за {fullGameType} дней*/}
                  {/*      </div>*/}
                  {/*      <Button*/}
                  {/*        className="w-full"*/}
                  {/*        size="lg"*/}
                  {/*        disabled={purchaseFullGameMutation.isPending}*/}
                  {/*        onClick={() => purchaseFullGameMutation.mutate()}*/}
                  {/*      >*/}
                  {/*        {purchaseFullGameMutation.isPending ? (*/}
                  {/*          <Loader2 className="h-4 w-4 animate-spin mr-2"/>*/}
                  {/*        ) : (*/}
                  {/*          <><Wallet className="h-4 w-4 mr-2"/> {user?.allLevelsUnlocked === true ? "Продлить" : "Купить"} полную версию</>*/}
                  {/*        )}*/}
                  {/*      </Button>*/}
                  {/*      {user?.allLevelsUnlocked && (*/}
                  {/*        <div className="text-sm text-green-500 mt-2 flex items-center justify-start">*/}
                  {/*          <ShieldCheck className="h-4 w-4 mr-1"/>*/}
                  {/*          Полная версия уже приобретена<br/>*/}
                  {/*          и доступна {user?.fullGameEndDate ? `до ${new Date(user?.fullGameEndDate).toLocaleDateString()}` : "бессрочно"}*/}
                  {/*        </div>*/}
                  {/*      )}*/}
                  {/*    </div>*/}
                  {/*  </CardContent>*/}
                  {/*</Card>*/}

                  {/*<Card className="overflow-hidden">*/}
                  {/*  <CardHeader className="pb-3">*/}
                  {/*    <CardTitle className="text-xl flex items-center gap-2">*/}
                  {/*      <Star className="h-6 w-6 text-yellow-500"/>*/}
                  {/*      Первый уровень*/}
                  {/*    </CardTitle>*/}
                  {/*    <CardDescription>*/}
                  {/*      Получите доступ к 1 уровню игры с ограничением к командным дуэлям*/}
                  {/*    </CardDescription>*/}
                  {/*  </CardHeader>*/}
                  {/*  <CardContent className="space-y-4">*/}
                  {/*    <div className="flex flex-col gap-2">*/}
                  {/*    <div className="flex items-center gap-2">*/}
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
                  {/*        className="w-full"*/}
                  {/*        size="lg"*/}
                  {/*        disabled={firstLevelPurchaseMutation.isPending || +user?.level !== 0}*/}
                  {/*        onClick={() => firstLevelPurchaseMutation.mutate()}*/}
                  {/*      >*/}
                  {/*        {firstLevelPurchaseMutation.isPending ? (*/}
                  {/*          <Loader2 className="h-4 w-4 animate-spin mr-2" />*/}
                  {/*        ) : (*/}
                  {/*          <><Wallet className="h-4 w-4 mr-2" /> Купить первый уровень</>*/}
                  {/*        )}*/}
                  {/*      </Button>*/}
                  {/*    </div>*/}
                  {/*  </CardContent>*/}
                  {/*</Card>*/}
                  <Card className="overflow-hidden">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-xl flex items-center gap-2">
                        <Shield className="h-6 w-6 shrink-0 text-blue-500" />
                        Защита от сброса прогресса
                      </CardTitle>
                      <CardDescription>
                        Предотвращает сброс прогресса уровня при пропуске дня
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="h-5 w-5 shrink-0 text-green-500" />
                          <span>Прогресс не будет сбрасываться, если вы пропустите день</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <ArrowUpFromLine className="h-5 w-5 shrink-0 text-yellow-500" />
                          <span>Продолжайте с той же точки, на которой остановились</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Brain className="h-5 w-5 text-purple-500" />
                          <span>Меньше стресса от пропущенных дней</span>
                        </div>
                      </div>

                      <div className="border-t pt-4 mt-2">
                        <div className="text-2xl font-bold mb-2">250 <img src="/images/coin.svg" alt="монет" className="w-5 h-5 inline-block" /></div>
                        <div className="text-sm text-muted-foreground mb-4">
                          Единоразовая покупка на уровне, действует один раз при покупке
                        </div>
                        <Button 
                          className="w-full" 
                          size="lg"
                          disabled={purchaseResetProtectionMutation.isPending || (user?.skipLevelReset === true) || (user?.coins || 0) < 250}
                          onClick={() => purchaseResetProtectionMutation.mutate()}
                        >
                          {purchaseResetProtectionMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <><Shield className="h-4 w-4 mr-2" /> Купить защиту</>
                          )}
                        </Button>
                        {user?.skipLevelReset && (
                          <div className="text-sm text-green-500 mt-2 flex items-center justify-center">
                            <ShieldCheck className="h-4 w-4 mr-1" /> 
                            Защита от сброса уже приобретена
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        {/* Balance Overview Cards */}
        <div className="flex flex-col items-center w-full gap-6">
        {/*  <Card>*/}
        {/*    <CardHeader className="pb-2">*/}
        {/*      <CardTitle className="text-lg">Баланс</CardTitle>*/}
        {/*      <CardDescription>Ваш текущий баланс</CardDescription>*/}
        {/*    </CardHeader>*/}
        {/*    <CardContent>*/}
        {/*      <div className="text-3xl font-bold mb-4">{user?.rubles || 0} ₽</div>*/}
        {/*      {showOutput ? <div>*/}
        {/*        <Input type="number" value={cardNumber}*/}
        {/*               onChange={e => setCardNumber(e.target.value)}*/}
        {/*               className="mb-2" placeholder="Номер карты для вывода"/>*/}
        {/*        <Input value={cardHolder}*/}
        {/*               onChange={e => setCardHolder(e.target.value)}*/}
        {/*               className="mb-2" placeholder="Имя держателя карты"/>*/}
        {/*        <Input value={String(outputSum)}*/}
        {/*               onChange={e => setOutputSum(+e.target.value)}*/}
        {/*               type="number" className="mb-2" placeholder="Сумма для вывода"/>*/}
        {/*        <Button*/}
        {/*            className="w-full"*/}
        {/*            onClick={createOutputHandler}*/}
        {/*        >*/}
        {/*          <ArrowUpFromLine className="h-4 w-4 mr-2"/>*/}
        {/*          Отправить заявку на вывод*/}
        {/*        </Button>*/}
        {/*      </div> :*/}
        {/*        <Button*/}
        {/*        className="w-full"*/}
        {/*        onClick={() => setShowOutput(true)}*/}
        {/*    >*/}
        {/*      <ArrowUpFromLine className="h-4 w-4 mr-2"/>*/}
        {/*      Вывод на карту*/}
        {/*    </Button>}*/}

        {/*    </CardContent>*/}
        {/*  </Card>*/}

          <div className="w-full flex justify-center"><div className="w-full max-w-xl"><Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Монеты</CardTitle>
              <CardDescription>Ваши игровые монеты</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-2">
                <img src="/images/coin.svg" alt="Монеты" className="w-6 h-6 object-contain" />
                <span className="text-3xl font-bold">{user?.coins || 0}</span>
              </div>
            </CardContent>
          </Card></div></div>
        </div>
      </div>
    </div>
  );
}
