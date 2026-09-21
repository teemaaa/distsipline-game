import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { User } from "@shared/schema";
import { UserContextType } from "@/types";

// Добавляем типизацию для Telegram Web App
declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        initData?: string;
        initDataUnsafe?: {
          start_param?: string;
          user?: {
            id?: number;
            username?: string;
            first_name?: string;
            last_name?: string;
          };
        };
      };
    };
  }
}


export const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [telegramId, setTelegramId] = useState<string | null>(null);

  // Состояние для хранения id пользователя, который пригласил текущего
  const [referrerId, setReferrerId] = useState<string | null>(null);

  // Get Telegram Web App data
  useEffect(() => {
    // Получаем параметры URL
    const urlParams = new URLSearchParams(window.location.search);
    const urlTelegramId = urlParams.get('telegram_id');
    
    // Приоритет получения telegram_id:
    // 1. Из URL параметра (при открытии из Telegram бота)
    // 2. Из Telegram Web App
    // 3. Из localStorage (если сохранено ранее)
    // 4. Заглушка для разработки

    // 1. Проверяем URL параметр
    if (urlTelegramId) {
      console.log("Telegram ID получен из URL параметра:", urlTelegramId);
      setTelegramId(urlTelegramId);
      localStorage.setItem('telegram_id', urlTelegramId);
    }
    // 2. Проверяем Telegram Web App
    else if (window.Telegram?.WebApp?.initDataUnsafe?.user?.id) {
      const userId = String(window.Telegram.WebApp.initDataUnsafe.user.id);
      console.log("Telegram ID получен из Telegram WebApp:", userId);
      setTelegramId(userId);
      localStorage.setItem('telegram_id', userId);
    } 
    // 3. Проверяем localStorage
    else if (localStorage.getItem('telegram_id')) {
      const savedId = localStorage.getItem('telegram_id');
      if (savedId) {
        setTelegramId(savedId);
        console.log("Telegram ID получен из localStorage:", savedId);
      }
    }
    // 4. Fallback для разработки
    else if (process.env.NODE_ENV === 'development') {
      console.log('Используется заглушка Telegram ID для разработки:', '123456789');
      setTelegramId('123456789');
    }

    // Обработка реферальных параметров
    
    // Параметр из Telegram Mini App
    const tgWebAppStartParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
    // Параметр из Telegram WebApp
    const tgWebAppData = window.Telegram?.WebApp?.initData;
    // Параметр из URL (реферальный код)
    const urlReferrerId = urlParams.get('ref');

    // Приоритет получения referrerId:
    // 1. Из URL параметра ref
    // 2. Из start_param в Telegram WebApp
    // 3. Из localStorage

    // Проверяем URL параметр ref для реферала
    if (urlReferrerId) {
      setReferrerId(urlReferrerId);
      localStorage.setItem('referrer_id', urlReferrerId);
      console.log("Переход по реферальной ссылке. Реферер из URL:", urlReferrerId);
    }
    // Проверяем наличие start параметра (реферальный код)
    else if (tgWebAppStartParam) {
      // Сохраняем ID реферала
      setReferrerId(tgWebAppStartParam);
      localStorage.setItem('referrer_id', tgWebAppStartParam);
      console.log("Переход по реферальной ссылке. Реферер из WebApp:", tgWebAppStartParam);
    } 
    // Восстанавливаем сохраненный ID реферала
    else if (localStorage.getItem('referrer_id')) {
      setReferrerId(localStorage.getItem('referrer_id'));
      console.log("Реферер получен из localStorage:", localStorage.getItem('referrer_id'));
    }
  }, []);

  const {
    data: user,
    isLoading,
    error,
    refetch: refetchUser,
  } = useQuery({
    queryKey: ["/api/users", telegramId],
    queryFn: async () => {
      if (!telegramId) return null;
      
      console.log("Запрашиваем пользователя с ID:", telegramId);
      try {
        const response = await fetch(`/api/users/${telegramId}`);
        console.log("Статус ответа:", response.status);
        
        if (!response.ok) {
          if (response.status === 404) {
            console.log("Пользователь не найден, создаем нового пользователя");
            // User not found, create a new one with defaults
            // return await createNewUser(telegramId);
            return null;
          }
          throw new Error(`Failed to fetch user: ${response.status}`);
        }
        
        const userData = await response.json();
        console.log("Получены данные пользователя:", userData);
        return userData;
      } catch (error) {
        console.error("Ошибка при запросе данных пользователя:", error);
        throw error;
      }
    },
    enabled: !!telegramId,
    retry: 1, // Повторная попытка в случае ошибки
  });

  const updateUserMutation = useMutation({
    mutationFn: async (updates: Partial<Omit<User, "telegram_id">>) => {
      if (!telegramId) throw new Error("No user logged in");
      return await apiRequest("PATCH", `/api/users/${telegramId}`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/users", telegramId] });
    },
  });

  const createNewUser = async (telegramId: string): Promise<User> => {
    // Try to get Telegram user data if available
    let tgUsername = '';
    let nickname = '';

    // Проверяем наличие Telegram WebApp данных
    let avatarUrl = '';
    if (window.Telegram?.WebApp?.initDataUnsafe?.user) {
      const tgUser = window.Telegram.WebApp.initDataUnsafe.user;
      tgUsername = tgUser.username || '';
      nickname = tgUser.first_name || '';
      
      // Получаем URL фото профиля из Telegram WebApp
      avatarUrl = tgUser.photo_url || '';

      if (tgUser.last_name) {
        nickname += ` ${tgUser.last_name}`;
      }

      console.log("Получены данные пользователя из Telegram WebApp:", tgUser);
    }

    // Create a new user with data from Telegram or default values
    const newUser = {
      telegram_id: telegramId,
      username: tgUsername || `user${Math.floor(Math.random() * 10000)}`,
      nickname: nickname || `Пользователь ${Math.floor(Math.random() * 10000)}`,
      level: 0,
      days_completed: 0,
      coins: 50, // Даем стартовые монеты
      language: "ru", // Используем русский язык по умолчанию
      earned_points: 0,
      rubles: 0,
      medals: [],
      consecutive_days: 0,
      // Добавляем аватар из Telegram, если есть
      avatar_url: avatarUrl,
      // Если указан реферер, добавляем его
      referred_by: referrerId
    };

    console.log("Создание нового пользователя:", newUser);

    // Выполняем запрос к API для создания пользователя
    try {
      console.log("Отправка запроса на создание пользователя:", newUser);
      
      const response = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(newUser)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error("Ошибка при создании пользователя:", errorText);
        throw new Error(`Failed to create user: ${response.status} ${errorText}`);
      }
      
      console.log("Пользователь успешно создан!");
      const userData = await response.json();
      
      // Создаем активность о регистрации
      try {
        const activityResponse = await fetch("/api/activities", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            userId: telegramId,
            type: 'registration',
            description: 'Регистрация в системе',
            pointsEarned: 10,
            coinsEarned: 50,
          })
        });
        
        if (activityResponse.ok) {
          console.log("Активность о регистрации создана успешно");
        } else {
          console.error("Ошибка при создании активности:", await activityResponse.text());
        }
      } catch (error) {
        console.error("Ошибка при создании активности:", error);
      }
      
      // Если пользователь пришел по реферальной ссылке, создаем связь
      if (referrerId && referrerId !== telegramId) {
        try {
          const referralResponse = await fetch("/api/referrals", {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              referrerId: referrerId,
              referredId: telegramId
            })
          });
          
          if (referralResponse.ok) {
            console.log(`Создана реферальная связь: ${referrerId} пригласил ${telegramId}`);
            
            // Очищаем сохраненный referrerId после использования
            localStorage.removeItem('referrer_id');
            setReferrerId(null);
          } else {
            console.error("Ошибка при создании реферальной связи:", await referralResponse.text());
          }
        } catch (error) {
          console.error("Ошибка при создании реферальной связи:", error);
        }
      }
      
      return userData;
    } catch (error) {
      console.error("Критическая ошибка при создании пользователя:", error);
      throw error;
    }
  };

  const updateUser = async (updates: Partial<Omit<User, "telegram_id">>) => {
    await updateUserMutation.mutateAsync(updates);
  };

  const value: UserContextType = {
    user: user || null,
    isLoading,
    error: error as Error | null,
    updateUser,
    refetchUser,
  };

  return <UserContext.Provider value={value}>{children}</UserContext.Provider>;
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}