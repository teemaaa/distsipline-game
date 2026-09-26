
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Referral, User } from '@shared/schema';
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageSquare, Check, Clock, AlertCircle, Award, Crown } from 'lucide-react';
import { Progress } from '@/components/ui/progress';

interface ReferralsListProps {
  userId: string;
}

interface ReferralWithUser extends Referral {
  user: User;
}

export default function ReferralsList({ userId }: ReferralsListProps) {
  const { data: referrals = [], isLoading, error } = useQuery<ReferralWithUser[]>({
    queryKey: ['referrals', userId],
    queryFn: async () => {
      const response = await fetch(`/api/users/${userId}/referrals`);
      if (!response.ok) {
        throw new Error('Failed to fetch referrals');
      }
      return response.json();
    }
  });

  const [referralsWithProgress, setReferralsWithProgress] = useState<(ReferralWithUser & { 
    completedTasks: number;
    targetTasks: number;
    progress: number;
    premium_purchase?: boolean;
    premium_rewarded?: boolean;
  })[]>([]);

  useEffect(() => {
    const loadReferralProgress = async () => {
      if (!referrals.length) return;

      const updatedReferrals = await Promise.all(
        referrals.map(async (referral) => {
          const tasksResponse = await fetch(`/api/tasks/user/${referral.referred_id}`);
          const tasks = await tasksResponse.json();
          // Получаем информацию о пользователе-реферале
          const userResponse = await fetch(`/api/users/${referral.referred_id}`);
          const userData = await userResponse.json();

          // На 1 уровне 1 задача в день, на последующих - по номеру уровня или 1
          const targetTasks = Math.max(1, userData.level || 1);

          const completedTasks = tasks.filter((task: any) => task.status === 'completed').length;
          const progress = Math.min(100, (completedTasks / targetTasks) * 100);

          return {
            ...referral,
            completedTasks,
            targetTasks,
            progress,
            user: {
              ...referral.user,
              level: userData.level || referral.user.level || 1,
              allLevelsUnlocked: userData.allLevelsUnlocked
            }
          };
        })
      );
      setReferralsWithProgress(updatedReferrals);
    };

    loadReferralProgress();
  }, [referrals]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-red-500 p-4 border border-red-200 rounded-md">
        <AlertCircle className="h-5 w-5 inline-block mr-2" />
        Ошибка загрузки списка рефералов
      </div>
    );
  }

  if (!referrals.length) {
    return (
      <div className="text-center p-6 bg-gray-50 rounded-lg">
        <p className="text-gray-600">У вас пока нет рефералов</p>
        <p className="text-sm text-gray-500 mt-2">
          Поделитесь своей реферальной ссылкой, чтобы пригласить друзей
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {referralsWithProgress.map((referral) => (
        <div key={referral.id} className="border rounded-lg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div className="flex items-center gap-2">
              <div>
                <div className="font-medium text-base flex items-center gap-2">
                  {referral.user.nickname || referral.user.username}
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 ml-2">
                    Уровень {referral.user.level || 1}
                  </span>
                  {referral.user.allLevelsUnlocked && (
                    <Crown className="h-4 w-4 text-yellow-500" title="Premium пользователь" />
                  )}
                </div>
                <div className="text-sm text-gray-500 flex items-center mt-1">
                  <Clock className="h-4 w-4 mr-1 shrink-0" />
                  {new Date(referral.created_at).toLocaleDateString()}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {referral.rewarded ? (
              <div className="bg-green-50 text-green-800 p-3 rounded-md flex items-center">
                <Award className="h-4 w-4 mr-2 shrink-0" />
                Базовая награда получена (50 монет)
              </div>
            ) : (
              <div>
                <div className="flex justify-between text-sm text-gray-600 mb-2">
                  <span>Прогресс выполнения заданий:</span>
                  <span>{referral.completedTasks}/{referral.targetTasks || 1}</span>
                </div>
                <Progress value={referral.progress} className="h-2" />
              </div>
            )}
            
            {referral.user.allLevelsUnlocked && (
              <>
                {referral.premium_rewarded ? (
                  <div className="bg-yellow-50 text-yellow-800 p-3 rounded-md flex items-center">
                    <Crown className="h-4 w-4 mr-2 shrink-0" />
                    Награда за покупку, совершённую рефералом, получена
                  </div>
                ) : (
                  <div className="bg-blue-50 text-blue-800 p-3 rounded-md flex items-center">
                    <Crown className="h-4 w-4 mr-2 shrink-0" />
                    Пользователь совершил оплату! Награда будет начислена в ближайшее время.
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
