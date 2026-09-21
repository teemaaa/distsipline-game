import { useState, useEffect } from "react";
import { Sparkles, Upload, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { apiRequest } from "@/lib/queryClient";

interface Wallpaper {
  id: number;
  name: string;
  description: string; 
  image_url: string;
  required_level: number;
  is_premium: boolean;
  price: number;
  created_at: string;
}

interface UserWallpaper {
  id: number;
  userId: string;
  wallpaperId: number;
  purchased_at: string;
  is_active: boolean;
  wallpaper: Wallpaper;
}

export default function WallpapersPage() {
  const { user, updateUser } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [customImageUrl, setCustomImageUrl] = useState("");
  const [activeTab, setActiveTab] = useState("available");

  // Получаем обои доступные для уровня пользователя
  const { data: availableWallpapers, isLoading: isLoadingAvailable } = useQuery({
    queryKey: ['/api/wallpapers'],
    queryFn: async () => {
      // Получаем все обои
      const response = await apiRequest<Wallpaper[]>('/api/wallpapers');
      // Фильтруем обои по уровню пользователя
      return response ? response.filter(
        (wallpaper) => wallpaper.required_level <= (user?.level || 1)
      ) : [];
    },
    enabled: !!user
  });

  // Получаем обои пользователя
  const { data: userWallpapers, isLoading: isLoadingUserWallpapers } = useQuery({
    queryKey: ['/api/users', user?.telegram_id, 'wallpapers'],
    queryFn: async () => {
      if (!user?.telegram_id) return [];
      return apiRequest<UserWallpaper[]>(`/api/users/${user.telegram_id}/wallpapers`);
    },
    enabled: !!user?.telegram_id
  });

  // Мутация для покупки обоев
  const purchaseMutation = useMutation({
    mutationFn: async (wallpaperId: number) => {
      if (!user?.telegram_id) throw new Error("Пользователь не авторизован");
      return apiRequest(`/api/users/${user.telegram_id}/wallpapers/${wallpaperId}/purchase`, {
        method: 'POST'
      });
    },
    onSuccess: () => {
      if (!user?.telegram_id) return;
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'wallpapers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      toast({
        title: "Обои приобретены",
        description: "Новые обои добавлены в вашу коллекцию"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Ошибка при покупке обоев",
        description: error.message || "Не удалось приобрести обои",
        variant: "destructive"
      });
    }
  });

  // Мутация для активации обоев
  const activateMutation = useMutation({
    mutationFn: async (wallpaperId: number) => {
      if (!user?.telegram_id) throw new Error("Пользователь не авторизован");
      return apiRequest(`/api/users/${user.telegram_id}/wallpapers/${wallpaperId}/activate`, {
        method: 'POST'
      });
    },
    onSuccess: () => {
      if (!user?.telegram_id) return;
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'wallpapers'] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      toast({
        title: "Обои активированы",
        description: "Фон приложения изменен"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Ошибка при активации обоев",
        description: error.message || "Не удалось активировать обои",
        variant: "destructive"
      });
    }
  });

  // Мутация для активации функции пользовательских обоев
  const enableCustomWallpaperMutation = useMutation({
    mutationFn: async () => {
      if (!user?.telegram_id) throw new Error("Пользователь не авторизован");
      return apiRequest(`/api/users/${user.telegram_id}/custom-wallpaper/enable`, {
        method: 'POST'
      });
    },
    onSuccess: (data: any) => {
      updateUser(data);
      if (!user?.telegram_id) return;
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      toast({
        title: "Функция активирована",
        description: "Теперь вы можете загружать собственные обои"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Ошибка при активации функции",
        description: error.message || "Не удалось активировать функцию пользовательских обоев",
        variant: "destructive"
      });
    }
  });

  // Мутация для установки пользовательских обоев
  const setCustomWallpaperMutation = useMutation({
    mutationFn: async (image_url: string) => {
      if (!user?.telegram_id) throw new Error("Пользователь не авторизован");
      return apiRequest(`/api/users/${user.telegram_id}/custom-wallpaper`, {
        method: 'POST',
        body: JSON.stringify({ image_url })
      });
    },
    onSuccess: (data: any) => {
      updateUser(data);
      if (!user?.telegram_id) return;
      queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      toast({
        title: "Обои установлены",
        description: "Ваши пользовательские обои применены"
      });
    },
    onError: (error: any) => {
      toast({
        title: "Ошибка при установке обоев",
        description: error.message || "Не удалось установить пользовательские обои",
        variant: "destructive"
      });
    }
  });

  // Функция для покупки обоев
  const handlePurchase = (wallpaperId: number) => {
    purchaseMutation.mutate(wallpaperId);
  };

  // Функция для активации обоев
  const handleActivate = (wallpaperId: number) => {
    activateMutation.mutate(wallpaperId);
  };

  // Функция для включения пользовательских обоев
  const handleEnableCustomWallpaper = () => {
    enableCustomWallpaperMutation.mutate();
  };

  // Функция для установки пользовательских обоев
  const handleSetCustomWallpaper = () => {
    if (!customImageUrl) {
      toast({
        title: "Ошибка",
        description: "Введите URL изображения",
        variant: "destructive"
      });
      return;
    }
    setCustomWallpaperMutation.mutate(customImageUrl);
  };

  // Проверка, куплены ли обои пользователем
  const isWallpaperPurchased = (wallpaperId: number) => {
    if (!userWallpapers) return false;
    return userWallpapers.some(wp => wp.wallpaperId === wallpaperId);
  };

  // Проверка, активны ли обои
  const isWallpaperActive = (wallpaperId: number) => {
    if (!userWallpapers) return false;
    return userWallpapers.some(wp => wp.wallpaperId === wallpaperId && wp.is_active);
  };

  return (
    <div className="container py-6">
      <Card>
        <CardHeader>
          <CardTitle>Настройка обоев</CardTitle>
          <CardDescription>
            Выберите или загрузите фоновое изображение для приложения
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid grid-cols-3 mb-4">
              <TabsTrigger value="available">Доступные обои</TabsTrigger>
              <TabsTrigger value="purchased">Мои обои</TabsTrigger>
              <TabsTrigger value="custom">Пользовательские</TabsTrigger>
            </TabsList>
            
            {/* Раздел доступных обоев */}
            <TabsContent value="available" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {isLoadingAvailable ? (
                  <div className="col-span-full text-center py-8">Загрузка обоев...</div>
                ) : availableWallpapers && availableWallpapers.length > 0 ? (
                  availableWallpapers.map((wallpaper) => (
                    <div 
                      key={wallpaper.id}
                      className="border rounded-lg overflow-hidden flex flex-col"
                    >
                      <div 
                        className="h-40 bg-cover bg-center relative"
                        style={{ backgroundImage: `url(${wallpaper.image_url})` }}
                      >
                        {wallpaper.is_premium && (
                          <div className="absolute top-2 right-2 bg-yellow-500 text-white px-2 py-1 rounded-md flex items-center text-xs">
                            <Sparkles className="h-3 w-3 mr-1" />
                            Премиум
                          </div>
                        )}
                        {wallpaper.required_level > 1 && (
                          <div className="absolute top-2 left-2 bg-blue-500 text-white px-2 py-1 rounded-md text-xs">
                            Уровень {wallpaper.required_level}
                          </div>
                        )}
                      </div>
                      <div className="p-3 bg-card">
                        <h3 className="font-semibold">{wallpaper.name}</h3>
                        <p className="text-sm text-muted-foreground">{wallpaper.description}</p>
                        
                        <div className="mt-2 flex justify-between items-center">
                          {wallpaper.is_premium ? (
                            <div className="font-semibold text-amber-500">{wallpaper.price} монет</div>
                          ) : (
                            <div className="font-semibold text-green-500">Бесплатно</div>
                          )}
                          
                          {isWallpaperPurchased(wallpaper.id) ? (
                            isWallpaperActive(wallpaper.id) ? (
                              <Button variant="outline" disabled className="ml-auto">
                                <Check className="h-4 w-4 mr-1" /> Активно
                              </Button>
                            ) : (
                              <Button 
                                variant="outline" 
                                className="ml-auto"
                                onClick={() => handleActivate(wallpaper.id)}
                              >
                                Активировать
                              </Button>
                            )
                          ) : (
                            <Button 
                              variant={wallpaper.is_premium ? "secondary" : "default"} 
                              className="ml-auto"
                              onClick={() => handlePurchase(wallpaper.id)}
                            >
                              {wallpaper.is_premium ? `Купить за ${wallpaper.price}` : "Добавить"}
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-full text-center py-8">Нет доступных обоев</div>
                )}
              </div>
            </TabsContent>
            
            {/* Раздел купленных обоев */}
            <TabsContent value="purchased" className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {isLoadingUserWallpapers ? (
                  <div className="col-span-full text-center py-8">Загрузка обоев...</div>
                ) : userWallpapers && userWallpapers.length > 0 ? (
                  userWallpapers.map((userWallpaper) => (
                    <div 
                      key={userWallpaper.id}
                      className={`border rounded-lg overflow-hidden flex flex-col ${userWallpaper.is_active ? 'border-primary border-2' : ''}`}
                    >
                      <div 
                        className="h-40 bg-cover bg-center relative"
                        style={{ backgroundImage: `url(${userWallpaper.wallpaper.image_url})` }}
                      >
                        {userWallpaper.is_active && (
                          <div className="absolute top-2 right-2 bg-primary text-primary-foreground px-2 py-1 rounded-md flex items-center text-xs">
                            <Check className="h-3 w-3 mr-1" />
                            Активно
                          </div>
                        )}
                      </div>
                      <div className="p-3 bg-card">
                        <h3 className="font-semibold">{userWallpaper.wallpaper.name}</h3>
                        <p className="text-sm text-muted-foreground">{userWallpaper.wallpaper.description}</p>
                        
                        <div className="mt-2 flex justify-end">
                          {!userWallpaper.is_active && (
                            <Button 
                              onClick={() => handleActivate(userWallpaper.wallpaperId)}
                            >
                              Активировать
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="col-span-full text-center py-8">У вас пока нет обоев</div>
                )}
              </div>
            </TabsContent>
            
            {/* Раздел пользовательских обоев */}
            <TabsContent value="custom" className="space-y-4">
              {user?.custom_wallpaper_enabled ? (
                <>
                  <div className="p-4 border rounded-lg">
                    <h3 className="font-semibold mb-2">Загрузить свои обои</h3>
                    <p className="text-sm text-muted-foreground mb-4">
                      Введите URL изображения для установки в качестве фона
                    </p>
                    
                    <div className="flex flex-col gap-4">
                      <input
                        type="text"
                        placeholder="https://example.com/image.jpg"
                        className="border rounded-md p-2 w-full"
                        value={customImageUrl}
                        onChange={(e) => setCustomImageUrl(e.target.value)}
                      />
                      
                      {customImageUrl && (
                        <div className="h-40 bg-cover bg-center rounded-md" style={{ backgroundImage: `url(${customImageUrl})` }} />
                      )}
                      
                      <Button 
                        onClick={handleSetCustomWallpaper} 
                        disabled={!customImageUrl}
                        className="w-full"
                      >
                        <Upload className="h-4 w-4 mr-2" />
                        Установить обои
                      </Button>
                    </div>
                  </div>
                  
                  {user?.custom_wallpaper_url && (
                    <div className="p-4 border rounded-lg">
                      <h3 className="font-semibold mb-2">Текущие пользовательские обои</h3>
                      <div 
                        className="h-40 bg-cover bg-center rounded-md" 
                        style={{ backgroundImage: `url(${user.custom_wallpaper_url})` }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="p-6 border border-dashed rounded-lg flex flex-col items-center justify-center">
                  <Sparkles className="h-10 w-10 mb-4 text-amber-500" />
                  <h3 className="font-semibold text-lg mb-2">Разблокируйте пользовательские обои</h3>
                  <p className="text-center text-muted-foreground mb-4">
                    Загружайте собственные обои за 250 монет
                  </p>
                  
                  <Button 
                    onClick={handleEnableCustomWallpaper}
                    variant="secondary"
                    className="px-8"
                    disabled={user?.coins < 250 || enableCustomWallpaperMutation.isPending}
                  >
                    {enableCustomWallpaperMutation.isPending ? (
                      "Активация..."
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 mr-2" />
                        Активировать за 250 монет
                      </>
                    )}
                  </Button>
                  
                  {user?.coins < 250 && (
                    <p className="text-sm text-red-500 mt-2">
                      Недостаточно монет. Вам нужно еще {250 - (user?.coins || 0)} монет.
                    </p>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}