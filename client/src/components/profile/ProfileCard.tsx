import { useState, useRef } from "react";
import { User } from "@shared/schema";
import NicknameEditor from "./NicknameEditor";
import UserProgressMetrics from "./UserProgressMetrics";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from "@/components/ui/accordion";

interface ProfileCardProps {
  user: User;
  onUpdateNickname: (nickname: string) => Promise<void>;
  onUpdateLanguage?: (language: string) => Promise<void>;
}

export default function ProfileCard({ user, onUpdateNickname, onUpdateLanguage }: ProfileCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const { toast } = useToast();

  const handleSaveNickname = async (nickname: string) => {
    await onUpdateNickname(nickname);
    setIsEditing(false);
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveLanguage = async (language: string) => {
    if (onUpdateLanguage) {
      await onUpdateLanguage(language);
    }
  };

  // Функция для получения URL фотографии пользователя Telegram
  const getTelegramPhotoUrl = () => {
    // Проверяем фото из Telegram WebApp
    const webAppPhoto = window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
    if (webAppPhoto) {
      return webAppPhoto;
    }
    
    // Используем сохраненный аватар если есть
    if (user.avatar_url && !user.avatar_url.includes('undefined')) {
      return user.avatar_url;
    }

    // Фоллбек на дефолтную иконку если нет фото
    return 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E';
  };

  const levelProgress = Math.min(((user.level - 1) / 9) * 100, 100); // assuming max level is 10

  // Получаем название языка в соответствии с кодом
  const getLanguageName = (code: string) => {
    switch (code) {
      case 'ru': return 'Русский';
      case 'en': return 'English';
      case 'de': return 'Deutsch';
      case 'fr': return 'Français';
      case 'es': return 'Español';
      case 'it': return 'Italiano';
      case 'zh': return '中文';
      default: return code;
    }
  };

  // Placeholder for getBadgeIcon -  Needs proper implementation
  const getBadgeIcon = (icon: string) => {
    // Replace this with actual badge rendering logic
    return <span className="material-icons">{icon || "badge"}</span>;
  };

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden col-span-1">
      <div className="h-28 bg-gradient-to-r from-primary to-secondary relative">
        <div className="absolute -bottom-12 left-4">
          <div className="w-24 h-24 rounded-full bg-white p-1 relative">
            <img
              src={getTelegramPhotoUrl()}
              alt="Аватар пользователя"
              className="w-full h-full rounded-full object-cover border-4 border-white"
              loading="eager"
              onLoad={(e) => {
                console.log('Avatar loaded successfully');
              }}
              onError={(e) => {
                console.log('Failed to load avatar for user:', user.telegram_id);
                (e.target as HTMLImageElement).src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E';
              }}
            />
          </div>
        </div>
      </div>
      <div className="pt-14 pb-6 px-4">
        {/* Nickname Section */}
        <div className="mb-6">
          {isEditing ? (
            <NicknameEditor
              currentNickname={user.nickname || user.username}
              onSave={handleSaveNickname}
              onCancel={handleCancelEdit}
            />
          ) : (
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-medium">
                  {user.nickname || user.username}
                  {user.activeEmoji && <span className="ml-1">{user.activeEmoji.symbol}</span>}
                  {user.is_great && <span className="ml-2 text-purple-600 font-medium">Величайший</span>}
                </h3>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1">
                    <img src="/images/coin.svg" alt="Монеты" className="w-5 h-5" />
                    <span className="text-sm font-medium">{user.coins || 0}</span>
                  </div>
                  <div className="flex items-center gap-1 bg-gray-50 px-2 py-1 rounded-lg">
                    {user.activeBadge && (
                      <div className="hover:scale-110 transition-transform" title={user.activeBadge.name}>
                        {getBadgeIcon(user.activeBadge.icon, user.activeBadge.id)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setIsEditing(true)}
                className="text-primary hover:text-primary-600 focus:outline-none"
              >
                <span className="material-icons text-sm">edit</span>
              </button>
            </div>
          )}

          <div className="text-gray-500 text-sm mb-4">
            <div className="flex items-center">
              <span className="material-icons text-xs mr-1">tag</span>
              Telegram ID: <span className="font-medium ml-1">{user.telegram_id}</span>
            </div>
          </div>

          <div className="flex items-center text-sm text-gray-500">
            <span className="material-icons text-xs mr-1">translate</span>
            Язык:{" "}
            <span className="font-medium ml-1">
              {getLanguageName(user.language)}
            </span>
          </div>
        </div>

        {/* Progress */}
        <UserProgressMetrics user={user} levelProgress={levelProgress} />

      </div>
    </div>
  );
}