import { useQuery, useMutation } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { Coins, Award, CheckCircle } from "lucide-react";
import { UserAchievementWithDetails } from "@/types";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";

type FilterType = 'all' | 'completed' | 'locked';

export default function AchievementsSection() {
  const { toast } = useToast();
  const { user } = useUser();
  const [statusFilter, setStatusFilter] = useState<FilterType>('all');
  const [isFixingFirstLevelAchievement, setIsFixingFirstLevelAchievement] = useState(false);

  // Мутация для исправления достижения "Первый уровень"
  const fixFirstLevelAchievement = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Пользователь не авторизован');
      try {
        const response = await fetch(`/api/users/${user.telegram_id}/fix-first-level-achievement`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          }
        });
        
        if (!response.ok) {
          throw new Error('Ошибка при вызове API');
        }
        
        return await response.json();
      } catch (error) {
        console.error('Ошибка при вызове API:', error);
        throw error;
      }
    },
    onSuccess: (data) => {
      if (data.success) {
        toast({
          title: "Успех!",
          description: data.message || "Достижение 'Первый уровень' исправлено",
          // @ts-ignore - variant success существует
          variant: "success"
        });
        // Обновляем кеш достижений
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/achievements`] });
        // Обновляем данные пользователя, т.к. могли быть начислены монеты
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}`] });
      } else {
        toast({
          title: "Информация",
          description: data.message || "Достижение не требует исправления",
          variant: "default"
        });
      }
      setIsFixingFirstLevelAchievement(false);
    },
    onError: (error) => {
      console.error('Error fixing achievement:', error);
      toast({
        title: "Ошибка",
        description: "Не удалось исправить достижение. Пожалуйста, попробуйте позже.",
        variant: "destructive"
      });
      setIsFixingFirstLevelAchievement(false);
    }
  });

  const { data: achievements = [], isLoading } = useQuery<UserAchievementWithDetails[]>({
    queryKey: [`/api/users/${user?.telegram_id}/achievements`],
    queryFn: async () => {
      if (!user) return [];

      const response = await fetch(`/api/users/${user.telegram_id}/achievements`);
      if (!response.ok) throw new Error('Failed to fetch achievements');
      const data = await response.json();

      // Рассчитываем процент прогресса для каждого достижения
      return data.map((achievement: any) => ({
        ...achievement,
        progressPercentage: achievement.achievement.requiredCount > 0 
          ? Math.min(100, (achievement.progress / achievement.achievement.requiredCount) * 100)
          : 0
      }));
    },
    enabled: !!user,
  });

  if (isLoading) {
    return (
      <div className="bg-white rounded-xl shadow-sm p-6 col-span-1 lg:col-span-2 flex justify-center items-center" style={{ minHeight: "300px" }}>
        <LoadingSpinner />
      </div>
    );
  }

  const completedCount = achievements?.filter(a => a.completed).length || 0;
  const totalCount = achievements?.length || 0;

  // Фильтрация достижений
  const filteredAchievements = achievements.filter(achievement => {
    // Фильтр по статусу
    if (statusFilter === 'completed' && !achievement.completed) return false;
    if (statusFilter === 'locked' && achievement.completed) return false;

    return true;
  });

  // Удалим группировку по категориям, поскольку теперь отображаем всё в одной группе
  
  // Находим достижение "Первый уровень"
  const firstLevelAchievement = achievements.find(a => 
    a.achievement.name === "Первый уровень"
  );
  
  // Проверяем, нуждается ли достижение в исправлении:
  // - достижение не завершено
  // - но прогресс достаточный или превышает требования
  const needsFixing = firstLevelAchievement && 
    !firstLevelAchievement.completed && 
    firstLevelAchievement.progress >= firstLevelAchievement.achievement.requiredCount;

  return (
    <div className="bg-white rounded-xl shadow-sm p-6 col-span-1 lg:col-span-2">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">Достижения</h2>
        <span className="text-sm text-gray-500">{completedCount}/{totalCount} получено</span>
      </div>
      
      {/* Показываем кнопку исправления, если есть проблема с достижением "Первый уровень" */}
      {needsFixing && (
        <div className="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <div className="flex items-start space-x-3">
            <div className="pt-1">
              <Award className="w-5 h-5 text-yellow-500" />
            </div>
            <div className="flex-1">
              <h3 className="text-sm font-medium">Проблема с достижением "Первый уровень"</h3>
              <p className="text-xs text-gray-500 mt-1">
                Обнаружено несоответствие: вы выполнили {firstLevelAchievement?.progress || 0} задач
                (требуется {firstLevelAchievement?.achievement.requiredCount || 0}),
                но достижение не отмечено как выполненное.
              </p>
              <Button 
                size="sm" 
                variant="outline"
                className="mt-2"
                onClick={() => {
                  setIsFixingFirstLevelAchievement(true);
                  fixFirstLevelAchievement.mutate();
                }}
                disabled={isFixingFirstLevelAchievement || fixFirstLevelAchievement.isPending}
              >
                {isFixingFirstLevelAchievement || fixFirstLevelAchievement.isPending ? (
                  <>
                    <div className="mr-2 inline-block">
                      <LoadingSpinner size="small" />
                    </div>
                    Исправление...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-1" />
                    Исправить и получить 100 монет
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Фильтры достижений */}
      <div className="mb-6">
        <div className="flex flex-wrap gap-2 mb-3">
          <Button 
            variant={statusFilter === 'all' ? "default" : "outline"} 
            size="sm"
            onClick={() => setStatusFilter('all')}
          >
            Все
          </Button>
          <Button 
            variant={statusFilter === 'completed' ? "default" : "outline"} 
            size="sm"
            onClick={() => setStatusFilter('completed')}
          >
            Полученные
          </Button>
          <Button 
            variant={statusFilter === 'locked' ? "default" : "outline"} 
            size="sm"
            onClick={() => setStatusFilter('locked')}
          >
            В прогрессе
          </Button>
        </div>
      </div>

      {/* Отображение отфильтрованных достижений */}
      {filteredAchievements.length === 0 ? (
        <div className="text-center py-10 text-gray-400">
          <span className="material-icons text-4xl mb-2">emoji_events</span>
          <p>Нет доступных достижений в этой категории</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAchievements.map((achievement) => (
            <div 
              key={achievement.id || `new-${achievement.achievementId}`}
              className={`${
                achievement.completed 
                  ? "border border-green-200 bg-green-50" 
                  : "border border-dashed text-gray-400"
              } rounded-lg p-4 flex items-center space-x-4 hover-animation`}
            >
              <div 
                className={`${
                achievement.completed 
                  ? "bg-green-100" 
                  : "bg-gray-100"
                } rounded-full flex items-center justify-center medal p-3`}
              >
                {achievement.completed ? (
                  <span className="material-icons text-green-600">
                    {achievement.achievement.icon}
                  </span>
                ) : (
                  <div className="flex flex-col items-center">
                    <span className="material-icons">lock</span>
                    <div className="text-xs mt-1 flex items-center">
                      +{achievement.achievement.name === "Первый уровень" ? "100" : "20"}
                      <Coins className="w-3 h-3 ml-1" />
                    </div>
                  </div>
                )}
              </div>
              <div className="flex-1">
                <div className="flex justify-between items-start">
                  <h3 className="font-medium text-sm">{achievement.achievement.name}</h3>
                  <span className="text-xs bg-gray-100 px-2 py-1 rounded-full">
                    Ур. {achievement.achievement.requiredLevel}
                  </span>
                </div>
                <p className="text-xs text-gray-500">{achievement.achievement.description}</p>
                {achievement.completed && (
                  <div className="mt-2 text-xs text-gray-500 flex items-center">
                    <Coins className="w-4 h-4 mr-1 text-green-600" />
                    Награда {achievement.achievement.name === "Первый уровень" ? "100" : "20"} монет получена автоматически
                  </div>
                )}
                <div className="flex items-center mt-2">
                  <div className="w-full bg-gray-100 rounded-full h-1.5 mr-2">
                    <div 
                      className={`${
                        achievement.completed 
                          ? "bg-primary" 
                          : "bg-gray-300"
                      } h-1.5 rounded-full`} 
                      style={{ width: `${achievement.progressPercentage}%` }}
                    ></div>
                  </div>
                  <span className="text-xs whitespace-nowrap">
                    {achievement.progress}/{achievement.achievement.requiredCount}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}