
import { useUser } from "@/contexts/UserContext";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { WallpaperModal } from "@/components/modals/WallpaperModal";
import { Switch } from "@/components/ui/switch"; 
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useState } from 'react';

export default function SettingsPage() {
  const { toast } = useToast();
  const { user, isLoading } = useUser();
  const queryClient = useQueryClient(); 
  const [telegramNotificationsEnabled, setTelegramNotificationsEnabled] = useState(user?.notifications_enabled === true || false);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold text-gray-800 mb-2">User Not Found</h2>
        <p className="text-gray-600">Unable to load user data.</p>
      </div>
    );
  }

  return (
    <div>
      <Tabs defaultValue="account" className="w-full">
        <TabsList className="mb-6">
          <TabsTrigger value="account">Аккаунт</TabsTrigger>
          <TabsTrigger value="notifications">Уведомления</TabsTrigger>
        </TabsList>

        {/* Настройки аккаунта */}
        <TabsContent value="account">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-medium mb-4">Данные аккаунта</h3>
            <div className="space-y-4">
              <div>
                <p className="text-sm font-medium text-gray-500">Имя пользователя</p>
                <p className="text-base">{user.username}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Никнейм</p>
                <p className="text-base">{user.nickname || 'Не указан'}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-gray-500">Язык</p>
                <p className="text-base">{user.language}</p>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t">
              {/*<h3 className="text-lg font-medium text-red-600 mb-4">Опасная зона</h3>*/}
              {/*<div className="space-y-4">*/}
              {/*  <AlertDialog>*/}
              {/*    <AlertDialogTrigger asChild>*/}
              {/*      <Button variant="destructive">Удалить аккаунт</Button>*/}
              {/*    </AlertDialogTrigger>*/}
              {/*    <AlertDialogContent>*/}
              {/*      <AlertDialogHeader>*/}
              {/*        <AlertDialogTitle>Вы уверены что хотите удалить аккаунт?</AlertDialogTitle>*/}
              {/*        <AlertDialogDescription>*/}
              {/*          Это действие нельзя отменить. Все ваши данные будут удалены безвозвратно.*/}
              {/*          При новом входе вы будете зарегистрированы как новый пользователь.*/}
              {/*        </AlertDialogDescription>*/}
              {/*      </AlertDialogHeader>*/}
              {/*      <AlertDialogFooter>*/}
              {/*        <AlertDialogCancel>Отмена</AlertDialogCancel>*/}
              {/*        <AlertDialogAction*/}
              {/*          onClick={async () => {*/}
              {/*            try {*/}
              {/*              await apiRequest(`/api/users/${user.telegram_id}`, 'DELETE');*/}
              {/*              window.location.href = '/';*/}
              {/*            } catch (error) {*/}
              {/*              toast({*/}
              {/*                title: "Ошибка",*/}
              {/*                description: "Не удалось удалить аккаунт",*/}
              {/*                variant: "destructive"*/}
              {/*              });*/}
              {/*            }*/}
              {/*          }}*/}
              {/*          className="bg-red-600 hover:bg-red-700"*/}
              {/*        >*/}
              {/*          Удалить*/}
              {/*        </AlertDialogAction>*/}
              {/*      </AlertDialogFooter>*/}
              {/*    </AlertDialogContent>*/}
              {/*  </AlertDialog>*/}
              {/*</div>*/}
            </div>
          </div>
        </TabsContent>

        {/* Настройки уведомлений */}
        <TabsContent value="notifications">
          <div className="bg-white rounded-lg shadow-sm p-6">
            <h3 className="text-lg font-medium mb-4">Настройки уведомлений</h3>
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Уведомления в Telegram</p>
                  <p className="text-sm text-gray-500">
                    {telegramNotificationsEnabled 
                      ? 'Уведомления отправляются в Telegram бота' 
                      : 'Уведомления отключены в боте'}
                  </p>
                </div>
                <Switch
                  checked={telegramNotificationsEnabled}
                  onCheckedChange={async (checked) => {
                    setTelegramNotificationsEnabled(checked);
                    await apiRequest(`/api/users/${user.telegram_id}`, 'PATCH', {
                      notifications_enabled: checked,
                    });
                  }}
                  aria-label="Toggle Telegram notifications"
/>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
