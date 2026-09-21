import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { User } from "@shared/schema";
import { useUser } from "@/contexts/UserContext";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, Shield, LockOpen, Lock, User as UserIcon } from "lucide-react";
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

export default function AdminPage() {
  const { user, isLoading: isUserLoading } = useUser();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [foundUser, setFoundUser] = useState<User | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  // Only allow access to user with ID 123456789
  const isAdmin = user?.telegram_id === "123456789";

  // Search for user by ID
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      toast({
        title: "Введите ID пользователя",
        description: "ID пользователя не может быть пустым",
        variant: "destructive",
      });
      return;
    }

    setIsSearching(true);
    try {
      console.log("Fetching user with ID:", searchQuery.trim());
      const response = await apiRequest(
        `/api/admin/users/${searchQuery.trim()}`,
        "GET",
        null,
        {
          headers: {
            "x-user-id": user?.telegram_id || "" // Pass admin's ID in header for authentication
          }
        }
      );

      console.log("Search response:", response);

      // Type checking for proper response format
      if (response && typeof response === 'object' && 'success' in response && response.success === true && 'user' in response) {
        setFoundUser(response.user as User);
      } else {
        setFoundUser(null);
        toast({
          title: "Пользователь не найден",
          description: `Пользователь с ID ${searchQuery} не найден`,
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Error searching for user:", error);
      setFoundUser(null);
      toast({
        title: "Ошибка поиска",
        description: "Не удалось выполнить поиск пользователя",
        variant: "destructive",
      });
    } finally {
      setIsSearching(false);
    }
  };

  // Grant full game access
  const unlockAllLevelsMutation = useMutation({
    mutationFn: (userId: string) => {
      console.log("Unlocking all levels for user ID:", userId);
      // Use the updated apiRequest with correct headers for admin authorization
      return apiRequest(`/api/admin/users/${userId}/unlock-all-levels`, "POST", null, {
        headers: {
          "x-user-id": user?.telegram_id || "" // Pass admin's ID in header for authentication
        }
      });
    },
    onSuccess: (data) => {
      console.log("Unlock response:", data);
      toast({
        title: "Успешно",
        description: "Все уровни разблокированы для пользователя",
      });
      // Update found user data
      if (foundUser) {
        setFoundUser({
          ...foundUser,
          allLevelsUnlocked: true,
        });
      }

      // Refresh user data from server
      handleSearch();
    },
    onError: (error) => {
      console.error("Error unlocking levels:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось разблокировать уровни",
        variant: "destructive",
      });
    },
  });

  // Grant access only to level 1
  const resetToLevel1Mutation = useMutation({
    mutationFn: (userId: string) => {
      console.log("Resetting user to level 1, user ID:", userId);
      return apiRequest(`/api/admin/users/${userId}/reset-to-level1`, "POST", null, {
        headers: {
          "x-user-id": user?.telegram_id || "" // Pass admin's ID in header for authentication
        }
      });
    },
    onSuccess: (data) => {
      console.log("Reset to level 1 response:", data);
      toast({
        title: "Успешно",
        description: "Пользователь сброшен до 1 уровня",
      });
      // Update found user data
      if (foundUser) {
        setFoundUser({
          ...foundUser,
          level: 1,
          allLevelsUnlocked: false,
        });
      }

      // Refresh user data from server
      handleSearch();
    },
    onError: (error) => {
      console.error("Error resetting user to level 1:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось сбросить пользователя до 1 уровня",
        variant: "destructive",
      });
    },
  });

  // Toggle block user
  const toggleBlockUserMutation = useMutation({
    mutationFn: ({ userId, blocked }: { userId: string; blocked: boolean }) => {
      console.log("Toggling block status for user ID:", userId, "blocked:", blocked);
      return apiRequest(
        `/api/admin/users/${userId}/toggle-block`, 
        "POST", 
        { blocked },
        {
          headers: {
            "x-user-id": user?.telegram_id || "" // Pass admin's ID in header for authentication
          }
        }
      );
    },
    onSuccess: (data) => {
      console.log("Toggle block response:", data);
      // Get block status from the response object in the correct format
      const isBlocked = data && typeof data === 'object' && 'blocked' in data ? Boolean(data.blocked) : false;

      toast({
        title: "Успешно",
        description: isBlocked
          ? "Пользователь заблокирован"
          : "Пользователь разблокирован",
      });

      // Update found user data
      if (foundUser) {
        setFoundUser({
          ...foundUser,
          is_blocked: isBlocked,
        });
      }

      // Refresh user data from server
      handleSearch();
    },
    onError: (error) => {
      console.error("Error toggling block status:", error);
      toast({
        title: "Ошибка",
        description: "Не удалось изменить статус блокировки пользователя",
        variant: "destructive",
      });
    },
  });

  if (isUserLoading) {
    return (
      <div className="flex justify-center items-center py-12">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container mx-auto p-4 sm:p-6">
        <div className="text-center py-12">
          <Shield className="mx-auto h-12 w-12 text-red-500 mb-4" />
          <h2 className="text-xl font-semibold text-gray-800 mb-2">Доступ запрещен</h2>
          <p className="text-gray-600">У вас нет доступа к этой странице.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Админ-панель</h1>
        <p className="text-gray-600">Управление пользователями и их доступом к игре</p>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Поиск пользователя</CardTitle>
          <CardDescription>Введите Telegram ID пользователя для поиска</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                type="text"
                placeholder="Telegram ID пользователя"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    handleSearch();
                  }
                }}
              />
            </div>
            <Button onClick={handleSearch} disabled={isSearching}>
              {isSearching ? (
                <LoadingSpinner size="small" className="mr-2" />
              ) : (
                <Search className="mr-2 h-4 w-4" />
              )}
              Найти
            </Button>
          </div>
        </CardContent>
      </Card>

      {foundUser && (
        <Card>
          <CardHeader>
            <CardTitle>Информация о пользователе</CardTitle>
            <CardDescription>ID: {foundUser.telegram_id}</CardDescription>
          </CardHeader>
          <CardContent>
            
<div className="flex flex-col lg:flex-row gap-4 items-start">
                  <div className="flex-1 w-full">
                    <div className="flex items-center gap-2 mb-3">
                      <UserIcon className="h-6 w-6 text-gray-500" />
                      <span className="font-medium text-lg">
                        {foundUser.nickname || foundUser.username || "Без имени"}
                      </span>
                    </div>
                    <div className="text-sm md:text-base text-gray-600 space-y-2 mb-6">
                      <p className="flex items-center gap-2">
                        <span className="material-icons text-gray-400">alternate_email</span>
                        @{foundUser.username}
                      </p>
                      <p className="flex items-center gap-2">
                        <span className="material-icons text-gray-400">star_outline</span>
                        Уровень: {foundUser.level}
                      </p>
                      
                      <p className="flex items-center gap-2">
                        <span className="material-icons text-gray-400">
                          {foundUser.allLevelsUnlocked ? "verified" : "pending"}
                        </span>
                        {foundUser.allLevelsUnlocked ? "Все уровни открыты" : "Базовый доступ"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col w-full lg:w-auto gap-3">

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant={foundUser.allLevelsUnlocked ? "outline" : "default"}
                        className="w-full sm:w-auto"
                      >
                        <LockOpen className="mr-2 h-4 w-4" />
                        {foundUser.allLevelsUnlocked
                          ? "Уже разблокировано"
                          : "Разблокировать все уровни"}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Разблокировать все уровни?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Пользователь получит доступ ко всем уровням игры. Это действие нельзя
                          отменить.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => unlockAllLevelsMutation.mutate(foundUser.telegram_id)}
                        >
                          Разблокировать
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="secondary"
                        className="w-full sm:w-auto"
                      >
                        <Lock className="mr-2 h-4 w-4" />
                        Открыть первый уровень - дать доступ к созданию задач
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Открыть первый уровень?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Пользователь получит доступ к первому уровню и возможность создавать задачи.
                          Доступ к остальным уровням будет закрыт. Это действие нельзя отменить.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Отмена</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => resetToLevel1Mutation.mutate(foundUser.telegram_id)}
                        >
                          Сбросить
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  
                </div>
              </div>
            
          </CardContent>
        </Card>
      )}
    </div>
  );
}