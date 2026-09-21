import {useState, ReactNode, useEffect, useRef} from "react";
import Sidebar from "./Sidebar";
import { useUser } from "@/contexts/UserContext";
import { useLocation } from "wouter";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { cn } from "@/lib/utils";

interface MainLayoutProps {
  children: ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { user, isLoading } = useUser();
  const [location, setLocation] = useLocation();
  const [error, setError] = useState<string | null>(null);

  const mainRef = useRef();

  useEffect(() => {
    if (!user) return;
    if (!window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url) return;
    if (window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url === user.avatar_url) return;
    apiRequest(`/api/users/${user.telegram_id}`, 'PATCH', {
      avatar_url: window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url,
    });
  }, [user?.avatar_url]);

  useEffect(() => {
    if (!user) return;
    const userDate = new Date();
    const offsetTime = userDate.getTimezoneOffset();
    if (user.timezone_offset === offsetTime) return;
    apiRequest(`/api/users/${user.telegram_id}`, 'PATCH', {
      timezone_offset: offsetTime,
    });
  }, [user?.timezone_offset]);

  // Используем маршрутизацию к главной странице по умолчанию
  useEffect(() => {
    console.log("MainLayout загружен, текущий путь:", location);
    if (mainRef.current) {
      mainRef.current.scrollTo(0,0);
    }
  }, [location]);

  // Логирование для отладки
  useEffect(() => {
    console.log("MainLayout - Пользователь:", user);
    console.log("MainLayout - Загрузка:", isLoading);
    console.log("MainLayout - Текущий путь:", location);
  }, [user, isLoading, location]);

  // Получаем активные обои пользователя
  const { 
    data: userWallpapers = [], 
    error: wallpapersError,
    isLoading: isWallpapersLoading 
  } = useQuery({
    queryKey: ['/api/users', user?.telegram_id, 'wallpapers'],
    enabled: !!user?.telegram_id,
    retry: 1,
    // Удалили onError который вызывает проблемы с типизацией
    select: (data) => {
      try {
        // Ensure we have valid JSON data
        if (typeof data === 'string') {
          data = JSON.parse(data);
        }
        // Return empty array if data is not an array
        return Array.isArray(data) ? data : [];
      } catch (err) {
        console.warn('Invalid wallpapers data:', err);
        return [];
      }
    }
  });

  // Нового пользователя перенаправляем на правила игры
  useEffect(() => {
    if (!user) return;
    if (!user.visited) {
      fetch(`/api/users/${user.telegram_id}/first-visit`).then(() => {
        window.location.href = "/video-messages";
      })
    }
  }, [user])

  // Логирование для отладки обоев
  useEffect(() => {
    console.log("MainLayout - Обои пользователя:", userWallpapers);
    // if (wallpapersError) {
    //   console.error("Ошибка при загрузке обоев:", wallpapersError);
    // }
  }, [userWallpapers, wallpapersError]);

  // Находим активные обои, если они есть
  const activeWallpaper = Array.isArray(userWallpapers) 
    ? userWallpapers.find((wp: any) => wp.is_active) 
    : undefined;

  // Стиль фона в зависимости от настроек пользователя
  const backgroundStyle = user?.custom_wallpaper_url 
    ? { backgroundImage: `url(${user.custom_wallpaper_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : activeWallpaper 
      ? { backgroundImage: `url(${activeWallpaper.wallpaper.image_url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : { backgroundColor: 'hsl(210 100% 97%)' }; // Светло-голубой фон по умолчанию

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location]);

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  // Отображаем сообщение об ошибке
  if (error) {
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-4 p-4">
        <div className="bg-red-50 text-red-800 p-4 rounded-lg max-w-lg text-center">
          <h2 className="text-xl font-semibold mb-2">Ошибка при загрузке</h2>
          <p>{error}</p>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Обновить страницу
          </button>
        </div>
      </div>
    );
  }

  // Проверяем, что user существует, иначе показываем ошибку
  if (!user && location !== "/admin") {
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-4 p-4">
        <div className="bg-yellow-50 text-yellow-800 p-4 rounded-lg max-w-lg text-center">
          <h2 className="text-xl font-semibold mb-2">Ошибка аутентификации</h2>
          <p>Не удалось получить данные пользователя. Попробуйте обновить страницу или перезапустить приложение.</p>
          <div style={{display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: "center"}}>
            <button
                onClick={() => window.location.reload()}
                className="mt-4 px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700"
            >
              Обновить страницу
            </button>
            {/*<button*/}
            {/*    onClick={() => window.location.href = '/start'}*/}
            {/*    className="mt-4 px-4 py-2 bg-yellow-600 text-white rounded-md hover:bg-yellow-700"*/}
            {/*>*/}
            {/*  Перейти на стартовую страницу*/}
            {/*</button>*/}
          </div>

        </div>
      </div>
    );
  }

  try {
    return (
        <div className="flex h-screen bg-cover bg-center"
             style={backgroundStyle}> {/* Applied bg-cover, bg-center to the main div */}
          {location !== "/admin" && <Sidebar isOpen={isSidebarOpen} user={user}/>}

          {/* Mobile header with menu button */}
          <div className="flex flex-col flex-1 h-screen overflow-hidden">
            <header className="md:hidden flex items-center px-4 h-16 bg-card border-b">
              {location !== '/admin' && <button
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-2 hover:bg-accent rounded-lg"
              >
                <span className="material-icons">menu</span>
              </button>}
          <h1 className="ml-4 text-xl font-bold">БОГ ДИСЦИПЛИНЫ</h1>
        </header>

        {/* Main content */}
        <main ref={mainRef} className="flex-1 overflow-auto p-4 md:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Overlay for mobile sidebar */}
      {isSidebarOpen && location !== "/admin" && (
        <div
          className="fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
    </div>
  );
  } catch (err: any) {
    console.error("Ошибка рендеринга компонента:", err);
    return (
      <div className="flex h-screen items-center justify-center flex-col gap-4 p-4">
        <div className="bg-red-50 text-red-800 p-4 rounded-lg max-w-lg text-center">
          <h2 className="text-xl font-semibold mb-2">Ошибка при загрузке интерфейса</h2>
          <p>{err.message || "Произошла неизвестная ошибка"}</p>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
          >
            Обновить страницу
          </button>
        </div>
      </div>
    );
  }
}