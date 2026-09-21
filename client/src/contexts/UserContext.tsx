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
    const urlParams = new URLSearchParams(window.location.search);

    // Приоритетное определение ID пользователя:
    const urlTelegramId = urlParams.get("telegram_id") || urlParams.get("auth_tg_id");
    const realTgId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    
    let effectiveTelegramId = null;

    if (urlTelegramId) {
      // 1. Если передан в URL - это самый точный ID конкретного клика
      effectiveTelegramId = String(urlTelegramId);
      localStorage.setItem("user_telegram_id", effectiveTelegramId);
      localStorage.setItem("web_user_id", effectiveTelegramId);
    } else if (realTgId && String(realTgId) !== "12345678") {
      // 2. Если есть реальный ID от Telegram WebApp
      effectiveTelegramId = String(realTgId);
      localStorage.setItem("user_telegram_id", effectiveTelegramId);
    } else {
      // 3. Берем сохраненный ранее валидный ID
      effectiveTelegramId = localStorage.getItem("user_telegram_id") || localStorage.getItem("web_user_id");
    }


    const urlAuthTgId = urlParams.get('auth_tg_id');
    const urlUsername = urlParams.get('username');
    if (urlAuthTgId) {
      localStorage.setItem('web_user_id', urlAuthTgId);
      if (urlUsername) localStorage.setItem('web_username', urlUsername);
      if (window.Telegram?.WebApp?.initDataUnsafe?.user) {
        window.Telegram.WebApp.initDataUnsafe.user.id = Number(urlAuthTgId);
        if (urlUsername) window.Telegram.WebApp.initDataUnsafe.user.username = urlUsername;
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    
    // Приоритет получения telegram_id:
    // 1. Из URL параметра (при открытии из Telegram бота)
    // 2. Из Telegram Web App
    // 3. Из localStorage (если сохранено ранее)
    // 4. Заглушка для разработки

    // 1. Приоритет #1: Нативный Telegram Web App (игнорируем любые левые параметры из URL)
    const tgUserId = window?.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (tgUserId && String(tgUserId) !== localStorage.getItem("telegram_id")) {
      localStorage.clear();
    }
    if (tgUserId) {
      const realId = String(tgUserId);
      localStorage.setItem("user_telegram_id", realId);
      localStorage.setItem("web_user_id", realId);
      localStorage.setItem("telegram_id", realId);
      setTelegramId(realId);
    }
    // 2. Если открыто вне Telegram (в обычном браузере), смотрим URL параметр
    else if (effectiveTelegramId) {
      console.log("Telegram ID из URL параметра (браузер):", effectiveTelegramId);
      setTelegramId(effectiveTelegramId);
      localStorage.setItem('telegram_id', effectiveTelegramId);
    }
    // 3. Fallback на сохраненный сеанс в браузере
    else if (localStorage.getItem('telegram_id')) {
      const savedId = localStorage.getItem('telegram_id');
      if (savedId) {
        setTelegramId(savedId);
        console.log("Telegram ID из localStorage:", savedId);
      }
    }
    // 4. Дев-режим
    else if (process.env.NODE_ENV === 'development') {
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
            let tgUsername = "";
            let nickname = "";
            let avatarUrl = "";

            if (window.Telegram?.WebApp?.initDataUnsafe?.user) {
              const tgUser = window.Telegram.WebApp.initDataUnsafe.user;
              tgUsername = tgUser.username || "";
              nickname = tgUser.first_name || "";
              avatarUrl = tgUser.photo_url || "";
              if (tgUser.last_name) nickname += " " + tgUser.last_name;
            }

            const newUserPayload = {
              telegram_id: telegramId,
              username: tgUsername || ("user" + Math.floor(Math.random() * 10000)),
              nickname: nickname || ("Пользователь " + Math.floor(Math.random() * 10000)),
              level: 0,
              days_completed: 0,
              coins: 50,
              language: "ru",
              earned_points: 0,
              rubles: 0,
              medals: [],
              consecutive_days: 0,
              avatar_url: avatarUrl,
              referred_by: referrerId || localStorage.getItem("referrer_id") || null
            };

            const createRes = await fetch("/api/users", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(newUserPayload)
            });

            if (!createRes.ok) {
              throw new Error("Failed to create user on 404: " + createRes.status);
            }

            const createdData = await createRes.json();
            return createdData;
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

  // createNewUser logic inlined into queryFn;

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
