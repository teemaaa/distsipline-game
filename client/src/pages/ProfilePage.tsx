import React, {useEffect} from 'react';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/contexts/UserContext';
import { SHOP_EMOJIS, SHOP_BADGES } from '@/constants/shop';
import {
  Shield,
  Award,
  Star,
  Trophy,
  Brain,
  Crown,
  User,
  Briefcase,
  Calendar,
  Clock,
  Coins,
  Loader2,
  Medal
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import AchievementsSection from '@/components/profile/AchievementsSection';
import {getBadgeIcon} from "@/components/ui/get-badge-icon.tsx";
import {apiRequest} from "@/lib/queryClient.ts";
import { Link } from 'wouter';
import { Users } from 'lucide-react';

export default function ProfilePage() {
  const { user, updateUser } = useUser();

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
  
  // Find active badge
  const activeBadge = userBadges?.find(badge => badge.is_active === true);
  const activeBadgeWithIcon = activeBadge ?
      SHOP_BADGES.find(badge => badge.id === activeBadge.badgeId) : null;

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

  // Find active emoji
  const activeEmoji = userEmojis?.find(emoji => emoji.is_active === true);
  const activeEmojiWithIcon = activeEmoji ?
      SHOP_EMOJIS.find(emoji => emoji.id === activeEmoji.emojiId) : null;

  if (!user || isLoadingEmojis || isLoadingBadges) {
    return (
      <div className="flex justify-center items-center h-[80vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-2">Загрузка...</span>
      </div>
    );
  }

  return (
    <div className="container max-w-4xl mx-auto py-6">
      <div className="grid gap-6">
        <Card style={{position: "relative"}}>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center">
                {user.avatar_url || window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url ? (
                  <img 
                    src={user.avatar_url || window.Telegram?.WebApp?.initDataUnsafe?.user?.photo_url} 
                    alt={user.nickname || user.username} 
                    className="h-16 w-16 rounded-full object-cover"
                    onError={(e) => {
                      console.log('Failed to load avatar for user:', user.telegram_id);
                      (e.target as HTMLImageElement).src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E';
                    }}
                  />
                ) : (
                  <User className="h-8 w-8 text-muted-foreground" />
                )}
              </div>
              <div>
                <CardTitle className="text-2xl">{user.nickname || user.username}{activeEmojiWithIcon?.symbol}</CardTitle>
                <CardDescription>@{user.username}</CardDescription>
              </div>

              <div className="ml-auto flex gap-2" style={{position: "absolute", right: "10px", top: "10px"}}>
                {activeBadge && <Badge variant="outline" className="border-purple-500 text-purple-600">
                  {getBadgeIcon(activeBadgeWithIcon?.icon, activeBadge.badgeId, "h-3 w-3 mr-1") }
                  {activeBadgeWithIcon?.name}
                </Badge>  }
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-4">
              <div className="flex items-center gap-2">
                <User className="h-5 w-5 text-muted-foreground" />
                <div>
                  <div className="text-sm text-muted-foreground">Telegram ID</div>
                  <div className="font-medium">
                    {user.telegram_id}
                    {user.allLevelsUnlocked && (
                      <span className="text-yellow-500 font-medium" style={{display: "block"}}>
                        Premium
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-muted-foreground" />
                <div>
                  <div className="text-sm text-muted-foreground">Текущий уровень</div>
                  <div className="font-medium">{user.level}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Coins className="h-5 w-5 text-muted-foreground" />
                <div>
                  <div className="text-sm text-muted-foreground">Монеты</div>
                  <div className="font-medium">{user.coins}</div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>


<div className="mt-4 mb-2">
          <Link href="/referral-system">
            <button className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-medium rounded-xl flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99]">
              <Users className="w-5 h-5" />
              <span>Реферальная программа</span>
            </button>
          </Link>
        </div>
        <AchievementsSection />
      </div>
    </div>
  );
}
