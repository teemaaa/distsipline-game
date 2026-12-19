import React, { useState, useMemo, useEffect } from 'react';
import { useUser } from '@/contexts/UserContext';
import {
  Edit,
  Check,
  Trash,
  Clock,
  ArrowDownAZ,
  SortDesc,
  Plus,
  ChevronDown,
  ChevronUp,
  Bell,
  Filter, CheckCircle2, Calendar, CornerDownRight
} from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {toast, useToast} from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { queryClient } from '@/lib/queryClient';
import { Task } from '@shared/schema';
import EditTaskModal from './EditTaskModal';
import LoadingSpinner from "@/components/ui/loading-spinner.tsx";

// Format date helper function with translations
const FormatDate = ({ dateString }: { dateString?: string | Date }) => {
  if (!dateString) return null;

  const date = new Date(dateString);
  const today = new Date();
  const isToday = date.toDateString() === today.toDateString();

  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');

  // Use browser language for date formatting
  let locale = navigator.language || 'ru-RU';

  if (isToday) {
    return (
      <span>Сегодня, {hours}:{minutes}</span>
    );
  }

  return (
    <span>{date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' })}, {hours}:{minutes}</span>
  );
};

interface TaskListProps {
  tasks: Task[];
  filterType?: "all" | "completed" | "overdue" | "upcoming" | "active";
  onAddTask: () => void;
  setFilterType: (value: any) => void;
  setIsFirstLevelPurchaseOpen?: (value: boolean) => void;
  setIsFullGamePurchaseOpen?: (value: boolean) => void;
}

export default function TaskList({ tasks, filterType = "all", setFilterType, onAddTask, setIsFirstLevelPurchaseOpen,  setIsFullGamePurchaseOpen}: TaskListProps) {
  const { user, refetchUser } = useUser();
  const { toast } = useToast();
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showTodayTasks, setShowTodayTasks] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [countShowTasks, setCountShowTasks] = useState(5);
  const [searchQuery, setSearchQuery] = useState("");
  const [limitInfo, setLimitInfo] = useState<{
    maxTasks: number;
    remainingTasks: number;
  } | null>(null);

  // 1. Базовые параметры уровня
  const currentLevel = user?.level ?? 1;
  const levelTasksPerDay = currentLevel ?? 1;
  const totalDays = currentLevel * 7;
  const totalLevelGoal = currentLevel * totalDays;

  // 2. Текущая дата (начало дня)
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  // 3. Запросы прогресса и счетчиков
  const { data: userProgress = [] } = useQuery<any[]>({
    queryKey: [`/api/users/${user?.telegram_id}/game-progress`],
    enabled: !!user?.telegram_id,
  });

  const { data: levelCountsData } = useQuery<{
    planedTasks: Task[];
    progressTasksCount: number;
    maxTasksPerCount: number;
    tasksPeerDay: number;
    daysCompleted?: number;
    daysRequired?: number;
    availableSlots?: number;
    totalAvailableSlots?: number;
    remainingTasks?: number;
    canCreate?: boolean;
    daySlots?: Array<{ dateStr: string; taskCount: number; availableSlots: number }>;
  }>({
    queryKey: [`/api/users/${user?.telegram_id}/tasks/level-counts`],
    queryFn: async () => {
      if (!user?.telegram_id) return null;
      const res = await fetch(`/api/users/${user.telegram_id}/tasks/level-counts`);
      if (!res.ok) throw new Error("Failed to fetch level counts");
      return res.json();
    },
    enabled: !!user?.telegram_id,
  });

  // 4. Данные текущего уровня
  const currentLevelProgress = useMemo(() => {
    return Array.isArray(userProgress)
      ? userProgress.find((p: any) => +(p?.level?.id ?? p?.levelId) === +currentLevel)
      : null;
  }, [userProgress, currentLevel]);

  const currentLevelStartDate = useMemo(() => {
    if (currentLevelProgress?.levelStartDate) {
      const d = new Date(currentLevelProgress.levelStartDate);
      d.setHours(0, 0, 0, 0);
      return d;
    }
    return null;
  }, [currentLevelProgress]);

  const completedLevelTasksCount = useMemo(() => {
    return (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status !== 'completed') return false;
      if (currentLevelStartDate && task.deadline) {
        const taskDate = new Date(task.deadline);
        return taskDate.getTime() >= currentLevelStartDate.getTime();
      }
      return true;
    }).length;
  }, [tasks, currentLevelStartDate]);

  const daysCompleted = currentLevelProgress?.progress_days ?? (user?.days_completed ?? 0);
  const totalCompleted = Math.min(totalLevelGoal, completedLevelTasksCount);

  const levelEndDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    const remainingDays = Math.max(1, totalDays - daysCompleted);
    d.setDate(d.getDate() + remainingDays);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [totalDays, daysCompleted]);

    // Активные задачи пользователя (все со статусом pending)
  const activeInLevel = useMemo(() => {
    return (Array.isArray(tasks) ? tasks : []).filter(t => t.status === 'pending').length;
  }, [tasks]);
  const activeTasksCount = activeInLevel;

  // Формула доступных слотов уровня: levelGoal - completedInLevel - activeInLevel
  const availableSlots = Math.max(0, totalLevelGoal - totalCompleted - activeInLevel);

  // 5. Статистика задач на сегодня
  const taskStats = useMemo(() => {
    const completedToday: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'completed' && task.completedAt) {
        const completedDate = new Date(task.completedAt);
        completedDate.setHours(0, 0, 0, 0);
        return completedDate.getTime() === today.getTime();
      }
      return false;
    });

    const pendingToday: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'pending' && task.deadline) {
        const deadlineDate = new Date(task.deadline);
        deadlineDate.setHours(0, 0, 0, 0);
        return deadlineDate.getTime() === today.getTime();
      }
      return task.status === 'pending' && !task.deadline;
    });

    const overdue: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'pending' && task.deadline) {
        const deadlineDate = new Date(task.deadline);
        const now = new Date();
        return deadlineDate < now;
      }
      return false;
    });

    const todayTasks: Task[] = [...completedToday, ...pendingToday];

    return {
      completedToday,
      pendingToday,
      overdue,
      todayTasks
    };
  }, [tasks, today]);

  const { completedToday = [], pendingToday = [], overdue = [], todayTasks = [] } = taskStats || {};
  const todayCompletedCount = completedToday?.length ?? 0;
  const todayPlannedCount = (completedToday?.length ?? 0) + (pendingToday?.length ?? 0);

  const tomorrow = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [today]);

  const tomorrowPlannedCount = useMemo(() => {
    return (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status !== 'pending' && task.status !== 'completed') return false;
      if (!task.deadline) return false;
      const deadlineDate = new Date(task.deadline);
      deadlineDate.setHours(0, 0, 0, 0);
      return deadlineDate.getTime() === tomorrow.getTime();
    }).length;
  }, [tasks, tomorrow]);

  // Желтая плашка проверяется на ЗАВТРА в пределах оставшихся дней уровня
  const isTomorrowWithinLevel = daysCompleted < totalDays;
  const shouldShowTomorrowPlanWarning = isTomorrowWithinLevel && (tomorrowPlannedCount < levelTasksPerDay);

  const overdueTasksCount = useMemo(() => {
    const now = new Date();
    return (Array.isArray(tasks) ? tasks : []).filter(t => {
      if (t.status === 'pending' && t.deadline) {
        return new Date(t.deadline).getTime() < now.getTime();
      }
      return false;
    }).length;
  }, [tasks]);

  // Глобальный счетчик: сумма квот полностью пройденных предыдущих уровней + выполнено на текущем уровне
  const totalCompletedAllTime = useMemo(() => {
    let prevLevelsQuota = 0;
    for (let lvl = 1; lvl < currentLevel; lvl++) {
      prevLevelsQuota += lvl * (lvl * 7);
    }
    return prevLevelsQuota + totalCompleted;
  }, [currentLevel, totalCompleted]);

  // 7. Фильтрация задач
  const filteredTasks = useMemo(() => {
    const now = new Date();
    switch (filterType) {
      case "active":
        return (Array.isArray(tasks) ? tasks : []).filter(task => task.status === "pending");
      case "completed":
        // Выполненные задачи строго текущего уровня со статусом completed
        return (Array.isArray(tasks) ? tasks : []).filter(task => {
          if (task.status !== 'completed') return false;
          if (currentLevelStartDate && task.deadline) {
            const taskDate = new Date(task.deadline);
            return taskDate.getTime() >= currentLevelStartDate.getTime();
          }
          return true;
        });
      case "overdue":
        return (Array.isArray(tasks) ? tasks : []).filter(task => {
          if (task.status === 'pending' && task.deadline) {
            return new Date(task.deadline).getTime() < now.getTime();
          }
          return false;
        });
      case "upcoming":
        return (Array.isArray(tasks) ? tasks : []).filter(task => {
          if (task.status === 'pending' && task.deadline) {
            return new Date(task.deadline).getTime() > now.getTime();
          }
          return false;
        });
      case "all":
      default:
        return tasks;
    }
  }, [tasks, filterType, levelEndDate, currentLevelStartDate]);

  // Сортировка отфильтрованных задач
  const sortedFilteredTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      const statusA = isOverdueForComplete(a) ? 'completed' : a.status;
      const statusB = isOverdueForComplete(b) ? 'completed' : b.status;
      if (statusA !== statusB) {
        return (statusA === 'pending') ? -1 : 1;
      } else {
        const koef = statusA === 'completed' ? -1 : 1;
        if (a.deadline && b.deadline) {
          return (new Date(a.deadline).getTime() - new Date(b.deadline).getTime()) * koef;
        } else if (a.deadline) {
          return -1 * koef;
        } else if (b.deadline) {
          return 1 * koef;
        }
      }
    });
  }, [filteredTasks, sortOrder]);

  // Фильтрация по поисковой строке
  const searchedTasks = useMemo(() => {
    if (!searchQuery.trim()) return sortedFilteredTasks;
    const q = searchQuery.toLowerCase().trim();
    return (Array.isArray(sortedFilteredTasks) ? sortedFilteredTasks : []).filter(t => 
      t.title && (t.title.toLowerCase().startsWith(q) || t.title.toLowerCase().includes(q))
    );
  }, [sortedFilteredTasks, searchQuery]);

  // Обновление лимитов при изменении levelCountsData
  useEffect(() => {
    if (!levelCountsData) return;
    const canCreate = levelCountsData.canCreate ?? true;
    const remaining = levelCountsData.remainingTasks ?? (canCreate ? 1 : 0);
    setLimitInfo({
      maxTasks: levelCountsData.maxTasksPerCount ?? (currentLevel * currentLevel * 7),
      remainingTasks: remaining,
    });
  }, [levelCountsData, currentLevel]);

  // Сортировка задач на сегодня
  const sortedTodayTasks = useMemo(() => {
    return [...todayTasks].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'pending' ? -1 : 1;
      }
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });
  }, [todayTasks, sortOrder]);
  const toggleSortOrder = () => {
    setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
  };

  const showMore = () => {
    setCountShowTasks(countShowTasks + 5);
  }

  

  // Use effect to handle loading state
  // useEffect(() => {
  //   if (!isTasksLoading) {
  //     setIsLoading(false);
  //   }
  // }, [isTasksLoading]);


  const handleCompleteTask = async (task: Task) => {
    // early return removed
    // if (user?.level === 0) {
    //   setIsFirstLevelPurchaseOpen(true);
    //   return;
    // }
    // if ((user?.level === 1 && user?.first_level_demo_days === 0 && (!user?.allLevelsUnlocked || new Date(user?.fullGameEndDate) < new Date()))
    //   || (user?.level > 1 && (!user?.allLevelsUnlocked || new Date(user?.fullGameEndDate) < new Date()))) {
    //   setIsFullGamePurchaseOpen(true);
    //   return;
    // }
    try {
      setIsLoading(true);
      if (isOverdueForComplete(task)) {
        toast({
          title: 'Задача просрочена',
          description: 'Срок выполнения этой задачи прошёл более пяти минут назад. Вы не можете её выполнить.',
          variant: 'destructive',
        });
        setIsLoading(false);
        return;
      }
      const today = new Date();
      const taskDeadline = new Date(task.deadline);
      const todayDateString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const taskDateString = `${taskDeadline.getFullYear()}-${String(taskDeadline.getMonth() + 1).padStart(2, '0')}-${String(taskDeadline.getDate()).padStart(2, '0')}`;

      // Запрещаем закрывать задачу, только если её дата строго больше сегодняшнего дня
      if (taskDateString > todayDateString) {
        toast({
          title: "Невозможно выполнить задачу",
          description: "Нельзя выполнить задачу, запланированную на будущий день.",
          variant: "destructive"
        });
        setIsLoading(false);
        return false;
      }

      const response = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          status: 'completed', 
          completedAt: new Date().toISOString() 
        })
      });

      if (response.ok) {
        // Обновляем все связанные данные, включая счетчик задач для проверки лимита
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/tasks`] }),
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/tasks/level-counts`] }),
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/tasks/today-count`] }),
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/game-progress`] }),
          refetchUser(),
          queryClient.invalidateQueries({ queryKey: ['/api/game-levels'] })
        ]);
        toast({
          title: "Задача выполнена",
          description: "Поздравляем с выполнением задачи!"
        });
        setIsLoading(false);
        return true;
      } else {
        const errorData = await response.json().catch(() => ({}));
        toast({
          title: "Ошибка",
          description: errorData.message || "Не удалось отметить задачу как выполненную",
          variant: "destructive"
        });
        setIsLoading(false);
        return false;
      }
    } catch (error) {
      setIsLoading(false);
      console.error('Ошибка при выполнении задачи:', error);
      toast({
        title: "Ошибка",
        description: "Не удалось отметить задачу как выполненную",
        variant: "destructive"
      });
      return false;
    }
  };

  const deleteTaskMutation = useMutation({
    mutationFn: async (taskId: number) => {
      const res = await apiRequest(`/api/tasks/${taskId}`, 'DELETE');
      if (!res.ok) {
        const errorText = await res.text().catch(() => 'Неизвестная ошибка');
        throw new Error(errorText || res.statusText);
      }
      return taskId;
    },
    onSuccess: () => {
      toast({
        title: "Задача удалена",
        description: "Задача была успешно удалена",
      });
      if (user?.telegram_id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/level-counts`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/today-count`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/level-info`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/game-progress`] });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/tasks'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user/level-stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/level-counts'] });
      queryClient.invalidateQueries({ queryKey: ['/api/user'] });
      queryClient.invalidateQueries({ queryKey: ['level-stats'] });
      queryClient.invalidateQueries({ queryKey: ['/api/game-levels'] });
      refetchUser();
    },
    onError: (error: Error) => {
      console.error('Ошибка при удалении задачи:', error);
      toast({
        title: "Ошибка",
        description: error.message || "Произошла ошибка при удалении задачи",
        variant: "destructive"
      });
    }
  });

  const handleDeleteTask = async (task: Task) => {
    if (task.deadline) {
      const today = new Date();
      const deadline = new Date(task.deadline);
      today.setHours(0,0,0,0);
      deadline.setHours(0,0,0,0);
      if (today.getTime() === deadline.getTime()) {
        toast({
          title: "Задача НЕ удалена",
          description: "Нельзя удалить задачу, запланированную на сегодня. Удалите её завтра",
          variant: "destructive"
        });
        return;
      }
    }

    if (!confirm("Вы уверены, что хотите удалить эту задачу?")) {
      return;
    }

    deleteTaskMutation.mutate(task.id);
  };

  const handleReComplete = () => {
    toast({
      title: "Задача уже выполнена",
      description: "Вы уже выполнили эту задачу",
    });
  }
  
  const handleEditTask = (task: Task) => {
    setEditTask(task);
    setIsEditModalOpen(true);
  };
  
  const closeEditModal = () => {
    setIsEditModalOpen(false);
    setEditTask(null);
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'Высокий';
      case 'medium':
        return 'Средний';
      case 'low':
        return 'Низкий';
      default:
        return 'Средний';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 text-red-800 hover:bg-red-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200';
      case 'low':
        return 'bg-green-100 text-green-800 hover:bg-green-200';
      default:
        return 'bg-gray-100 text-gray-800 hover:bg-gray-200';
    }
  };

  

  // Фильтрация задач в соответствии с выбранным типом фильтра
  

  // Определение заголовка секции в зависимости от выбранного фильтра
  const getSectionTitle = () => {
    switch (filterType) {
      case "active": return "Активные задачи";
      case "completed": return "Выполненные задачи";
      case "overdue": return "Просроченные задачи";
      case "upcoming": return "Предстоящие задачи";
      default: return "Все задачи";
    }
  };

  if (!user) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="flex justify-between items-center mb-4">
          <div className="h-8 bg-gray-200 rounded w-1/4" />
          <div className="h-8 bg-gray-200 rounded w-1/4" />
        </div>
        <div className="space-y-3">
          <div className="h-16 bg-gray-100 rounded-xl" />
          <div className="h-16 bg-gray-100 rounded-xl" />
          <div className="h-16 bg-gray-100 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
      <div className="space-y-6">
        <div className="flex flex-col space-y-2 mb-4 w-full">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold">
              Закрыто за уровень: {totalCompleted} из {totalLevelGoal}
            </h2>
            {user ? (
              <div className="mt-1">
                <div className="text-sm sm:text-base font-semibold text-blue-600">
                  План на сегодня: {todayCompletedCount} из {levelTasksPerDay}
                </div>
                {shouldShowTomorrowPlanWarning && (
                  <div className="mt-1">
                    <span className="inline-block text-[11px] leading-tight text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
                      ⚠️ Запланируйте задачи на день
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm text-gray-500 mt-1">
                Загрузка...
              </div>
            )}
          </div>

          <div className="relative w-full">
            <input
              type="text"
              placeholder="Поиск по задачам..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2.5 text-xs text-gray-400 hover:text-gray-600 font-bold"
              >
                ✕
              </button>
            )}
          </div>
        </div>
        {/* Вертикальный список кнопок задач и фильтров на всю ширину */}
        <div className="flex flex-col gap-2 w-full mt-4">
          <Button
              onClick={onAddTask}
              variant="outline"
              size="sm"
              disabled={false}
              className="w-full py-2.5 px-4 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 border-none text-sm font-medium whitespace-nowrap cursor-pointer transition-all flex items-center justify-center"
              title={`Добавить задачу (Осталось: ${availableSlots})`}
          >
            <Plus className="h-4 w-4 mr-1.5"/> Добавить задачу (Осталось: {availableSlots})
          </Button>

          <Button
              variant="outline"
              size="sm"
              className={`w-full py-2.5 px-4 rounded-full bg-blue-500 hover:bg-blue-600 text-white border-none text-sm font-medium whitespace-nowrap cursor-pointer transition-all flex items-center justify-center ${
                filterType === 'active' ? 'ring-2 ring-offset-2 ring-blue-600 shadow-sm' : ''
              }`}
              onClick={() => setFilterType("active")}>
            <Bell className="h-4 w-4 mr-1.5"/> Активно: {activeTasksCount}
          </Button>

          <Button
              variant="outline"
              size="sm"
              className={`w-full py-2.5 px-4 rounded-full bg-green-500 hover:bg-green-600 text-white border-none text-sm font-medium whitespace-nowrap cursor-pointer transition-all flex items-center justify-center ${
                filterType === 'completed' ? 'ring-2 ring-offset-2 ring-green-600 shadow-sm' : ''
              }`}
              onClick={() => setFilterType("completed")}>
            <Check className="h-4 w-4 mr-1.5"/> Выполнено: {totalCompleted}
          </Button>

          <Button
              variant="outline"
              size="sm"
              className={`w-full py-2.5 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white border-none text-sm font-medium whitespace-nowrap cursor-pointer transition-all flex items-center justify-center ${
                filterType === 'overdue' ? 'ring-2 ring-offset-2 ring-red-600 shadow-sm' : ''
              }`}
              onClick={() => setFilterType("overdue")}>
            <Clock className="h-4 w-4 mr-1.5"/> Просроченные {overdueTasksCount}
          </Button>

          <Button
              variant="outline"
              size="sm"
              className={`w-full py-2.5 px-4 rounded-full bg-slate-700 hover:bg-slate-800 text-white border-none text-sm font-medium whitespace-nowrap cursor-pointer transition-all flex items-center justify-center ${
                filterType === 'all' ? 'ring-2 ring-offset-2 ring-slate-700 shadow-sm' : ''
              }`}
              onClick={() => setFilterType("all")}>
            <Filter className="h-4 w-4 mr-1.5"/> Все задачи {totalCompletedAllTime} из 2695
          </Button>
        </div>

        {/* Отфильтрованные задачи */}
        {isLoading ? <div style={{zIndex: "10000"}} className="absolute left-0 top-0 bottom-0 right-0 flex items-center justify-center"><LoadingSpinner size="large" /></div> : ''}
        <div>
          <div className="mb-2">
            <h2 className="text-xl font-medium text-gray-500">{getSectionTitle()}</h2>
          </div>

          <div className="space-y-3">
            {sortedFilteredTasks.length === 0 ? (
                <div className="text-center py-6 text-gray-500 bg-white p-4 rounded-lg border">
                  {filterType === "all"
                      ? "У вас нет задач"
                      : `У вас нет ${filterType === "completed"
                          ? "выполненных"
                          : (filterType === "active" ? "активных" : filterType === "overdue" ? "просроченных" : "предстоящих")
                      } задач`
                  }
                </div>
            ) : (
                searchedTasks.slice(0, countShowTasks < searchedTasks.length ? countShowTasks : searchedTasks.length).map((task) => (
                    <TaskCard
                        key={task.id}
                        task={task}
                        onComplete={() => handleCompleteTask(task)}
                        onReComplete={handleReComplete}
                        onDelete={() => handleDeleteTask(task)}
                        onEdit={() => handleEditTask(task)}
                        priorityLabel={getPriorityLabel(task.priority)}
                        priorityColor={getPriorityColor(task.priority)}
                    />
                ))
            )}
          </div>
          <div className="mt-3">{searchedTasks.length > countShowTasks && <Button
              onClick={showMore}
              variant="outline"
              size="sm"
              className={`py-2 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 border-none text-xs sm:text-sm whitespace-nowrap w-full`}
              disabled={false}
              title={
                'Показать ещё'
              }
          >
            <CornerDownRight className="h-4 w-4 mr-1"/> Показать ещё
          </Button>}
          </div>
        </div>

        {/* Модальное окно редактирования задачи */}
        {editTask && (
            <EditTaskModal
                isOpen={isEditModalOpen}
                onClose={closeEditModal}
                task={editTask}
            />
        )}
      </div>
  );
}

interface TaskCardProps {
  task: Task;
  onComplete: () => void;
  onDelete: () => void;
  onEdit: () => void;
  priorityLabel: string;
  priorityColor: string;
  isFuture?: boolean;
}

const timeWord = (val: number) => {
  if (val > 10 && val < 20) return "минут";
  if (val % 10 === 1) return "минуту";
  if (val % 10 > 4 && val % 10 <= 9) return "минут";
  return "минуты";
}

function TaskCard({task, onComplete, onReComplete, onDelete, onEdit, priorityLabel, priorityColor, isFuture = false }: TaskCardProps) {
  const today = new Date();
  const deadline = new Date(task.deadline);
  today.setHours(0,0,0,0);
  deadline.setHours(0,0,0,0);
  return (
    <div className={`p-2 sm:p-4 border rounded-lg ${task.status === 'completed' ? 'bg-gray-50' : 'bg-white'}`}>
      <div className="flex flex-col sm:flex-row justify-between items-start gap-2 sm:gap-4">
        <div className="flex items-start gap-2 sm:gap-3 flex-1 min-w-0 w-full">
          <div 
            onClick={task.status !== 'completed' ? onComplete: onReComplete}
            className={`w-5 h-5 sm:w-6 sm:h-6 mt-0.5 rounded-full flex-shrink-0 flex items-center justify-center cursor-pointer
              ${task.status === 'completed' 
                ? 'bg-green-500 text-white' : isOverdueForComplete(task) ? 'bg-red-500 text-white'
                : 'border-2 border-gray-300 hover:border-green-500'}`}
          >
            {task.status === 'completed' && <Check className="h-3 w-3 sm:h-4 sm:w-4" />}
            {isOverdueForComplete(task) && <b className="block relative bottom-0.5">-</b> }
          </div>

          <div className="flex-1 min-w-0">
            <h3 className={`font-medium text-sm sm:text-base truncate ${(task.status === 'completed' || isOverdueForComplete(task))? 'text-gray-500 line-through' : ''}`}>
              {task.title}
            </h3>
            {!!task.notify_before && (
              <p className="text-xs sm:text-sm text-blue-500 mt-1">
                Напомнить за {task.notify_before} {timeWord(+task.notify_before)}
              </p>
            )}
            {task.description && (
              <p className={`text-xs sm:text-sm mt-0.5 sm:mt-1 line-clamp-2 ${task.status === 'completed' ? 'text-gray-400' : 'text-gray-600'}`}>
                {task.description}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 sm:gap-2 flex-shrink-0">
          <div className="text-xs sm:text-sm text-gray-500">
            {task.deadline && (
              <div className={`text-right ${isOverdue(task) ? 'text-red-500 font-medium' : ''}`}>
                {formatDateTime(task.deadline)}
              </div>
            )}
          </div>

          <div className="flex space-x-1">
            {task.status !== 'completed' && !isOverdue(task) && (
              <Button onClick={onEdit} size="icon" variant="ghost" className="h-5 w-5 sm:h-6 sm:w-6 text-gray-400 hover:text-blue-500">
                <Edit className="h-3 w-3 sm:h-4 sm:w-4" />
              </Button>
            )}
            <Button onClick={ onDelete} size="icon" variant="ghost" className="h-5 w-5 sm:h-6 sm:w-6 text-gray-400 hover:text-red-500">
              <Trash className="h-3 w-3 sm:h-4 sm:w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Helper function to format time as HH:MM
function formatTime(date: string | Date): string {
  const d = new Date(date);
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
}

// Helper function to format date and time
function formatDateTime(date: string | Date): string {
  const d = new Date(date);
  const day = d.getDate().toString().padStart(2, '0');
  const month = (d.getMonth() + 1).toString().padStart(2, '0');
  const hours = d.getHours().toString().padStart(2, '0');
  const minutes = d.getMinutes().toString().padStart(2, '0');
  
  return `${day}.${month} ${hours}:${minutes}`;
}

// Helper function to check if a task is overdue
function isOverdue(task: Task): boolean {
  if (task.status === 'completed' || !task.deadline) return false;

  const now = new Date();
  const deadline = new Date(task.deadline);
  return deadline < now;
}

// Задача, просроченная на недопустимое время. Её уже нельзя выполнить
function isOverdueForComplete(task: Task): boolean {
  if (task.status === 'completed' || !task.deadline) return false;

  const now = new Date();
  const deadline = new Date(task.deadline);
  now.setHours(0,0,0,0);
  deadline.setHours(0,0,0,0);
  return deadline < now;
}