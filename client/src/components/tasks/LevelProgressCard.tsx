import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { User } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Clock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import LevelCompletionModal from "@/components/modals/LevelCompletionModal";
import LevelResetModal from "@/components/modals/LevelResetModal";
import {json} from "drizzle-orm/pg-core";

interface LevelProgressCardProps {
  user: User;
  refetchUser: () => any;
}

interface GameLevel {
  id: number;
  level: number;
  name: string;
  description: string;
  days_required: number;
  tasks_per_day: number;
  points_reward: number;
  coins_cost: number; // Стоимость уровня в монетах
}

interface UserProgress {
  id: number;
  userId: string;
  levelId: number;
  progress_days: number;
  stars_earned: number;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  level: GameLevel;
  levelStartDate?: string;
}

export default function LevelProgressCard({ user, refetchUser }: LevelProgressCardProps) {
  const userId = user.telegram_id;
  const [levelProgress, setLevelProgress] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLevelCompletionModalOpen, setIsLevelCompletionModalOpen] = useState(false);
  const [isLevelResetModalOpen, setIsLevelResetModalOpen] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const { toast } = useToast();

  // Get user progress in game levels
  const { data: userProgress = [], refetch: refetchProgress } = useQuery<UserProgress[]>({
    queryKey: [`/api/users/${userId}/game-progress`],
    enabled: !!userId,
    refetchOnWindowFocus: true
  });

  // Get game levels info
  const { data: gameLevels = [] } = useQuery<GameLevel[]>({
    queryKey: ['/api/game-levels'],
    enabled: !!userId
  });

  // Current user level
  const currentLevel = user.level || 1;

  // Current level progress
  const currentLevelProgress = userProgress.find(
    progress => progress.level.level === currentLevel && !progress.completed
  );

  // If current level progress not found or marked as completed,
  // check if there are any records for this level
  const anyLevelProgress = !currentLevelProgress ? 
    userProgress.find(
      progress => progress.level.level === currentLevel
    ) : 
    currentLevelProgress;

  // Get current level requirements
  const currentLevelData = gameLevels.find(level => level.level === currentLevel);
  const daysRequired = currentLevelData?.days_required || currentLevel * 7;
  const tasksPerDay = currentLevelData?.tasks_per_day || 1;

  // Calculate days completed from progress_days or startDate if we don't have progress
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const startDate = anyLevelProgress?.levelStartDate ? new Date(anyLevelProgress.levelStartDate) : null;
  if (startDate) {
    startDate.setHours(0, 0, 0, 0);
  }

  // Получаем прогресс из user.days_completed
  const daysCompleted = userProgress?.find(progressItem => +progressItem.level.id === +currentLevel)?.progress_days || 0;
  console.log(`Прогресс уровня ${currentLevel}: ${daysCompleted}/${daysRequired} дней`);

  // Обновляем прогресс на основе выполненных задач
  useEffect(() => {
    if (user) {
      // Вычисляем процент прогресса на основе выполненных дней
      const progressPercent = Math.min(100, (daysCompleted / daysRequired) * 100);
      setLevelProgress(progressPercent);
      console.log(`Прогресс уровня ${currentLevel}: ${daysCompleted}/${daysRequired} дней`);

      // Проверяем, завершен ли уровень
      if (daysCompleted >= daysRequired && !isLevelCompletionModalOpen) {
        // Если уровень завершен, показываем модальное окно
        setIsLevelCompletionModalOpen(true);
      }
    }
  }, [user, daysCompleted, daysRequired, currentLevel]);

  // Обновляем при изменении прогресса
  useEffect(() => {
    if (currentLevelProgress) {
      const progressDays = currentLevelProgress.progress_days || 0;
      const progressPercent = Math.min(100, (progressDays / daysRequired) * 100);
      setLevelProgress(progressPercent);
    }
  }, [currentLevelProgress, daysRequired]);

  // Update progress and check for missed days
  useEffect(() => {
    const checkMissedDays = async () => {
      // Проверяем только если у пользователя уже есть ID и уровень
      if (!userId || !user?.level) {
        console.log("Нет данных пользователя, пропускаем проверку");
        return;
      }
      
      // Находим ID текущего уровня
      // Пытаемся найти ID уровня различными способами
      let currentLevelId = userProgress.find(p => p.level.level === user.level)?.levelId || 0;

      if (currentLevelId === 0) {
        // Пытаемся использовать ID из currentLevelData если он доступен
        currentLevelId = currentLevelData?.id || 0;
        
        if (currentLevelId === 0) {
          console.error("Не удалось найти ID текущего уровня");
          return;
        }
      }

      try {
        // Получаем все задачи пользователя
        const allTasksResponse = await apiRequest(
          `/api/users/${userId}/tasks`,
          'GET'
        );

        if (!allTasksResponse.ok) {
          throw new Error('Failed to fetch tasks');
        }

        const allTasks = await allTasksResponse.json();
        
        // Получаем текущую дату и дату начала уровня
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        // Используем startDate из состояния компонента или получаем из прогресса
        const levelStartDate = startDate || (anyLevelProgress?.levelStartDate ? new Date(anyLevelProgress.levelStartDate) : null);
        
        if (!levelStartDate) {
          console.log("Нет даты начала уровня, пропускаем проверку");
          return;
        }
        
        levelStartDate.setHours(0, 0, 0, 0);
        
        // Проверяем, прошел ли хотя бы один день с начала уровня
        const daysSinceStart = Math.floor((today.getTime() - levelStartDate.getTime()) / (1000 * 60 * 60 * 24));
        
        if (daysSinceStart < 1) {
          console.log("Меньше дня прошло с начала уровня, пропускаем проверку");
          return;
        }
        
        // Определим, сколько дней нужно проверить
        // Проверим последние 7 дней максимум (но не меньше 3), чтобы не пропустить пропущенные дни
        const daysToCheck = Math.min(Math.max(daysSinceStart, 3), 7);
        console.log(`Проверяем последние ${daysToCheck} дней на пропуски`);

        // Пройдемся по последним daysToCheck дням (от вчера назад)
        for (let dayOffset = 1; dayOffset <= daysToCheck; dayOffset++) {
          const checkDate = new Date();
          checkDate.setDate(today.getDate() - dayOffset);
          checkDate.setHours(0, 0, 0, 0);

          // Пропускаем проверку, если дата проверки раньше даты начала уровня
          if (checkDate.getTime() < levelStartDate.getTime()) {
            console.log(`Дата ${checkDate.toISOString()} раньше начала уровня, пропускаем`);
            continue;
          }

          // Фильтруем задачи, выполненные в день проверки
          interface Task {
            id: number;
            status: string;
            completedAt?: string | null;
            [key: string]: any;
          }

          const tasksForDay = allTasks.filter((task: Task) => {
            if (task.status !== 'completed' || !task.completedAt) {
              return false;
            }

            const completedDate = new Date(task.completedAt);
            completedDate.setHours(0, 0, 0, 0);
            return completedDate.getTime() === checkDate.getTime();
          });

          const savedDay = currentLevelProgress.saved_day ? new Date(currentLevelProgress.saved_day) : null;
          savedDay?.setHours(0,0,0,0);

          console.log(`Проверка дня ${checkDate.toLocaleDateString()}: выполнено задач: ${tasksForDay.length}, требуется: ${tasksPerDay}`);
          if (!resetLoading) {
            // Проверяем, было ли выполнено достаточное количество задач, если уровень начат
            if (tasksForDay.length < tasksPerDay && daysCompleted > 0) {
              // Если для этого дня применена защита от сброса, останавливаем дальнейшую проверку
              if (savedDay && savedDay.getTime() > checkDate.getTime()) {
                console.log(`Для дня ${checkDate.toLocaleDateString()} ранее применялась защита от сброса. Сброс отменён.`)
                await refetchProgress();
                setIsLevelResetModalOpen(false);
                break;
              }

              setResetLoading(true); // Предотвращаем повторный сброс, пока данные не обновились

              console.log(`День ${checkDate.toLocaleDateString()} пропущен, недостаточно выполненных задач`);

              // Если есть защита от сброса и это первый пропущенный день, используем её
              if (user.skipLevelReset) {
                console.log("Используем защиту от сброса для первого пропущенного дня");
                const response = await apiRequest(`/api/users/${userId}/use-skip-level-reset`, 'POST');
                if (response.ok) {
                  toast({
                    title: "Пропущенный день прощён!",
                    description: "Благодаря защите сброс уровня отменён. Защита была использована."
                  });
                }
                // Обновляем данные пользователя и останавливаем проверку дальнейших дней
                await refetchUser();
                await refetchProgress();
                setIsLevelResetModalOpen(false);
                setResetLoading(false);
                break;
              }
              // Если нет защиты или это не первый пропущенный день (уже более 1), сбрасываем прогресс
              else {
                // console.log(`Сбрасываем прогресс из-за пропуска дня ${checkDate.toLocaleDateString()}`);
                // const resetResponse = await apiRequest(
                //   `/api/users/${userId}/reset-progress`,
                //   'POST'
                // );
                //
                // if (resetResponse.ok) {
                //   // Показываем модальное окно после сброса
                // setIsLevelResetModalOpen(true); // Отключен ложный показ модалки сброса
                setResetLoading(false);
                // toast({
                //   title: "Прогресс сброшен",
                //   description: "Ваш прогресс уровня был сброшен из-за пропуска дня",
                //   variant: "destructive"
                // });
                //setLevelProgress(0);
                await refetchProgress();
                // Останавливаем проверку дальнейших дней после сброса
                break;
                // }
              }
            } else {
              setIsLevelResetModalOpen(false);
            }
          }
        }
      } catch (error) {
        console.error('Error checking missed days:', error);
      }
    };

    checkMissedDays();

    if (daysRequired) {
      const progressPercent = Math.min(100, (daysCompleted / daysRequired) * 100);
      setLevelProgress(progressPercent);
    } else {
      setLevelProgress(0);
    }
  }, [userId, startDate, daysRequired, tasksPerDay, user?.skipLevelReset, userProgress, user?.level]);

  // Refresh progress handler
  const handleRefreshProgress = async () => {
    setIsRefreshing(true);
    try {
      await refetchProgress();
      await refetchUser();
      toast({
        title: "Обновлено",
        description: "Прогресс уровня обновлен"
      });
    } catch (error) {
      toast({
        title: "Ошибка",
        description: "Не удалось обновить прогресс",
        variant: "destructive"
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  // Получаем информацию о следующем уровне
  const nextLevel = currentLevel + 1;
  const nextLevelData = gameLevels.find(level => level.level === nextLevel);

  // Стоимость следующего уровня
  const nextLevelPrice = nextLevelData?.coins_cost || nextLevel * 50;

  // Обработчик закрытия модального окна
  const handleCloseModal = () => {
    setIsLevelCompletionModalOpen(false);
  };

  // Обработчик открытия магазина
  const handleOpenShop = () => {
    setIsLevelCompletionModalOpen(false);
    // Переход на страницу магазина
    window.location.href = '/shop';
  };

  if (!user) return null;

  // Use progress from incomplete level or any level progress if none incomplete
  const progressToShow = currentLevelProgress || anyLevelProgress;

  // If level is completed, show message
  const isLevelCompleted = anyLevelProgress?.completed;

  return (
    <>
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="space-y-4">
            <div className="flex flex-col">
              <div className="flex justify-between items-center mb-2">
                <h3 className="font-semibold text-lg">
                  Уровень {currentLevel}: {currentLevelData?.name || "Уровень " + currentLevel}
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleRefreshProgress}
                  disabled={isRefreshing}
                  className="h-7 w-7"
                >
                  <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                </Button>
              </div>

              <div className="flex justify-between items-center text-sm text-gray-600 mb-2">
                <span>Прошло: {daysCompleted} из {daysRequired} дней</span>
                <div className="flex items-center">
                  <Clock className="h-4 w-4 mr-1" />
                  <span>{tasksPerDay} {tasksPerDay === 1 ? "задача" : "задачи"} в день</span>
                </div>
              </div>
            </div>

            <Progress value={levelProgress} className="h-2.5" />

            {isLevelCompleted && (
              <p className="text-xs text-green-600 font-medium mt-1">
                Уровень завершен! Продолжайте выполнять задачи для получения дополнительных очков.
              </p>
            )}

            {user.skipLevelReset && (
              <p className="text-xs text-primary mt-1">
                У вас активна одноразовая защита от сброса прогресса при пропуске дня
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Модальное окно завершения уровня */}
      <LevelCompletionModal
        isOpen={isLevelCompletionModalOpen}
        onClose={handleCloseModal}
        currentLevel={currentLevel}
        nextLevel={nextLevel}
        levelPrice={nextLevelPrice}
        onOpenShop={handleOpenShop}
      />

      {/* Модальное окно сброса уровня */}
      <LevelResetModal
        isOpen={isLevelResetModalOpen}
        onClose={async () => {
          await refetchProgress();
          await refetchUser();
          setIsLevelResetModalOpen(false);

        }}
        levelId={currentLevelData?.id || 0}
        currentLevel={currentLevel}
      />
    </>
  );
}