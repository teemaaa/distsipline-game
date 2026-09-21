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
import { useQuery } from '@tanstack/react-query';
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
  filterType?: "all" | "completed" | "overdue" | "upcoming";
  onAddTask: () => void;
  setFilterType:  (value: string) => string;
}

export default function TaskList({ tasks, filterType = "all", setFilterType, onAddTask, setIsFirstLevelPurchaseOpen,  setIsFullGamePurchaseOpen}: TaskListProps) {
  const { user, refetchUser } = useUser();
  const { toast } = useToast();
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showTodayTasks, setShowTodayTasks] = useState(true);
  const [isLoading, setIsLoading] = useState(false); // Added loading state
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [countShowTasks, setCountShowTasks] = useState(5);
  const [searchQuery, setSearchQuery] = useState("");
  const [limitInfo, setLimitInfo] = useState<{
    maxTasks: number;
    remainingTasks: number;
  } | null>(null);

  // Фильтрация задач по дате и статусу
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Поиск по названию задачи

  // Calculate all task statistics once to avoid rendering issues
  const taskStats = useMemo(() => {
    // Completed tasks for today
    const completedToday: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'completed' && task.completedAt) {
        const completedDate = new Date(task.completedAt);
        completedDate.setHours(0, 0, 0, 0);
        return completedDate.getTime() === today.getTime();
      }
      return false;
    });

    // Pending tasks for today
    const pendingToday: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'pending' && task.deadline) {
        const deadlineDate = new Date(task.deadline);
        deadlineDate.setHours(0, 0, 0, 0);
        return deadlineDate.getTime() === today.getTime();
      }
      return task.status === 'pending' && !task.deadline;
    });

    // Overdue tasks (deadline in the past but still pending)
    const overdue: Task[] = (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'pending' && task.deadline) {
        const deadlineDate = new Date(task.deadline);
        const now = new Date();
        return deadlineDate < now;
      }
      return false;
    });

    // All tasks for today (completed + pending)
    const todayTasks: Task[] = [...completedToday, ...pendingToday];

    return {
      todayTasks
    };
  }, [tasks]);

  // Хуки фильтрации перенесены в начало
  const filteredTasks = useMemo(() => {
    const now = new Date();
    
    // Используем оригинальный массив задач для фильтрации
    switch (filterType) {
      case "active":
        // Активные (не выполненные и не просроченные)
        return (Array.isArray(tasks) ? tasks : []).filter(task => task.status === "pending" && !isOverdueForComplete(task));
      case "completed":
        // Все выполненные задачи
        return (Array.isArray(tasks) ? tasks : []).filter(task => task.status === 'completed');
      
      case "overdue":
        // Просроченные задачи (дедлайн прошел, но задача не выполнена)
        return (Array.isArray(tasks) ? tasks : []).filter(task => {
          if (task.status === 'pending' && task.deadline) {
            const deadlineDate = new Date(task.deadline);
            return deadlineDate < now;
          }
          return false;
        });
      
      case "upcoming":
        // Предстоящие задачи (дедлайн в будущем)
        return (Array.isArray(tasks) ? tasks : []).filter(task => {
          if (task.status === 'pending' && task.deadline) {
            const deadlineDate = new Date(task.deadline);
            return deadlineDate > now;
          }
          return false;
        });
      
      case "all":
      default:
        // Все задачи без фильтрации
        return tasks;
    }
  }, [tasks, filterType]);

  // Сортировка отфильтрованных задач
  const sortedFilteredTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      // Для сортировки помечаем просроченные задачи, непригодные для выполнения, как выполненные
      const statusA = isOverdueForComplete(a) ? 'completed' : a.status;
      const statusB = isOverdueForComplete(b) ? 'completed' : b.status;
      // Сначала не выполненные
      if (statusA !== statusB) {
        return (statusA === 'pending') ? -1 : 1;
      } else {
        // Вложенная сортировка по дедлайну
        const koef = statusA === 'completed' ? -1 : 1;
        if (a.deadline && b.deadline) {
          return (new Date(a.deadline).getTime() - new Date(b.deadline).getTime()) * koef;
        } else if (a.deadline) {
          return -1 * koef;
        } else if (b.deadline) {
          return 1 * koef;
        }
      }
    })
  }, [filteredTasks, sortOrder]);

  // Фильтрация по названию (по первым буквам / совпадению)
  const searchedTasks = useMemo(() => {
    if (!searchQuery.trim()) return sortedFilteredTasks;
    const q = searchQuery.toLowerCase().trim();
    return (Array.isArray(sortedFilteredTasks) ? sortedFilteredTasks : []).filter(t => 
      t.title && (t.title.toLowerCase().startsWith(q) || t.title.toLowerCase().includes(q))
    );
  }, [sortedFilteredTasks, searchQuery]);

  // Загрузка количества задач и проверка лимитов с учетом удаленных выполненных задач
  useEffect(() => {
    if (user?.telegram_id) {
      const fetchTasksCount = async () => {
        try {
          const response = await fetch(`/api/users/${user.telegram_id}/tasks/level-counts`);
          if (response.ok) {
            const data = await response.json();
            const {planedTasks, progressTasksCount, maxTasksPerCount, tasksPeerDay} = data;

            let todayNotComplete = false;

            // Учитываем все задачи уровня: запланированные, сегодняшние и просроченные,
            // чтобы просроченная задача не возвращала свободный слот в лимит уровня
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const futureTasks = [];
            let todayHasPending = false;
            let overduePastTasksCount = 0;

            planedTasks.forEach(task => {
              if (!task.deadline) return;
              const taskDate = new Date(task.deadline);
              taskDate.setHours(0, 0, 0, 0);

              if (taskDate.getTime() > today.getTime()) {
                futureTasks.push(task);
              } else if (taskDate.getTime() === today.getTime()) {
                todayHasPending = true;
              } else {
                overduePastTasksCount++;
              }
            });

            let totalTasksCount = progressTasksCount + futureTasks.length + overduePastTasksCount;
            if (todayHasPending) {
              totalTasksCount += tasksPeerDay;
            }

            setLimitInfo({
              maxTasks: maxTasksPerCount,
              remainingTasks: Math.max(0, maxTasksPerCount - totalTasksCount),
            });
          } else {
            console.error("Ошибка при проверке лимита задач: код", response.status);
          }
        } catch (error) {
          console.error("Ошибка при проверке лимита задач:", error);
        }
      };

      fetchTasksCount();
    }
  }, [user, tasks]);
      // Destructure for easier access
  const { completedTodayTasks = [], pendingTodayTasks = [], overdueTasks = [], todayTasks = [] } = taskStats || {};

  const futureTasks = useMemo(() => {
    return (Array.isArray(tasks) ? tasks : []).filter(task => {
      if (task.status === 'pending' && task.deadline) {
        const deadlineDate = new Date(task.deadline);
        deadlineDate.setHours(0, 0, 0, 0);
        return deadlineDate.getTime() > today.getTime();
      }
      return false;
    });
  }, [tasks, today.getTime()]);

  // Сортировка задач
  const sortedTodayTasks = useMemo(() => {
    return [...todayTasks].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'pending' ? -1 : 1;
      }

      // Затем сортируем по дате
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
      today.setHours(0, 0, 0, 0);
      const deadlineCopy = new Date(task.deadline);
      deadlineCopy.setHours(0, 0, 0, 0);
      if (today.getTime() !== deadlineCopy.getTime()) {
        toast({
          title: "Невозможно выполнить задачу",
          description: "Пожалуйста, выполняйте задачи в тот день, на который они запланированы",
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
      }
      setIsLoading(false);
      return false;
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

  const handleDeleteTask = async (task: Task) => {
    const today = new Date();
    const deadline = new Date(task.deadline);
    today.setHours(0,0,0,0);
    deadline.setHours(0,0,0,0)
    if (today.getTime() === deadline.getTime()) {
      toast({
        title: "Задача НЕ удалена",
        description: "Нельзя удалить задачу, запланированную на сегодня. Удалите её завтра",
        variant: "destructive"
      });
      return;
    }

    if (!confirm("Вы уверены, что хотите удалить эту задачу?")) {
      return;
    }

    try {
      const response = await apiRequest(
        `/api/tasks/${task.id}`,
        'DELETE'
      );

      if (response.ok) {
        toast({
          title: "Задача удалена",
          description: "Задача была успешно удалена",
        });

        // Обновляем список задач и счетчик лимитов
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/tasks`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/tasks/today-count`] });
      } else {
        const errorText = await response.text().catch(() => 'Неизвестная ошибка');
        throw new Error(errorText || response.statusText);
      }
    } catch (error) {
      console.error('Ошибка при удалении задачи:', error);
      toast({
        title: "Ошибка",
        description: "Произошла ошибка при удалении задачи",
        variant: "destructive"
      });
    }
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

  return (
      <div className="space-y-6">
        <div className="flex justify-between items-center mb-4">
          <div className="space-y-3">
            <h2 className="text-xl font-semibold">Задачи ({sortedFilteredTasks.length})</h2>
            <div className="relative">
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

          {/* Информация о лимите задач */}
          {(user) ? (
              <div className="text-xs sm:text-sm text-gray-500 text-right">
                <span className="text-gray-400">Лимит уровня:</span><br/>
                {limitInfo ? (
                  <span className="font-medium text-gray-700">
                    осталось {limitInfo.remainingTasks} из {limitInfo.maxTasks}
                  </span>
                ) : "загрузка..."}
              </div>
          ) : (
              <div className="text-sm text-gray-500">
                Осталось запланировать:<br/> 0 из 0 задач
              </div>
          )}
        </div>
        {/* Метрики задач - всегда показываем независимо от фильтра */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 mt-4">
          <Button
              onClick={onAddTask}
              variant="outline"
              size="sm"
              className={`py-2 rounded-full ${
                  user && user.level && pendingTodayTasks.length >= user.level * user.level * 7
                      ? 'bg-gray-200 text-gray-600 cursor-not-allowed'
                      : 'bg-blue-100 hover:bg-blue-200 text-blue-800'
              } border-none text-xs sm:text-sm whitespace-nowrap`}
              disabled={false}
              title={
                user && user.level && pendingTodayTasks.length >= user.level * user.level * 7
                    ? `Лимит задач (${user.level * user.level * 7}) достигнут`
                    : 'Добавить задачу'
              }
          >
            <Plus className="h-4 w-4 mr-1"/> Добавить задачу
          </Button>

          <Button
              variant="outline"
              size="sm"
              className="py-2 rounded-full bg-green-500 hover:bg-green-600 text-white border-none text-xs sm:text-sm whitespace-nowrap cursor-pointer"
              onClick={() => setFilterType("completed")}>
            <Check className="h-4 w-4 mr-1"/> Выполнено: {(Array.isArray(tasks) ? tasks : []).filter(t => t.status === 'completed').length}
          </Button>

          <Button
              variant="outline"
              size="sm"
              className="py-2 rounded-full bg-red-500 hover:bg-red-600 text-white border-none text-xs sm:text-sm whitespace-nowrap cursor-pointer"
              onClick={() => setFilterType("upcoming")}>
            <Bell className="h-4 w-4 mr-1"/>
            Активно: {(Array.isArray(tasks) ? tasks : []).filter(t => t.status === 'pending' && !isOverdueForComplete(t)).length}
          </Button>
        </div>

        {/* Фильтры задач */}
        <div>
          <div className="flex gap-1 mb-1 mt-1">
            <Button
                variant="outline"
                size="sm"
                className="bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200"
                onClick={() => setFilterType("all")}
                style={{flexBasis: "50%"}}
            >
              <Filter className="h-4 w-4 mr-0"/> Все задачи
            </Button>
            <Button
                variant="outline"
                size="sm"
                className="bg-green-50 hover:bg-green-100 text-green-800 border-green-200"
                onClick={() => setFilterType("completed")}
                style={{flexBasis: "50%"}}
            >
              <CheckCircle2 className="h-4 w-4 mr-0"/> Выполненные
            </Button>
          </div>
          <div className="flex gap-1 mb-4 mt-1">
            <Button
                variant="outline"
                size="sm"
                className="bg-red-50 hover:bg-red-100 text-red-800 border-red-200"
                onClick={() => setFilterType("overdue")}
                style={{flexBasis: "50%"}}
            >
              <Clock className="h-4 w-4 mr-0"/> Просроченные
            </Button>
            <Button
                variant="outline"
                size="sm"
                className="bg-yellow-50 hover:bg-yellow-100 text-yellow-800 border-yellow-200"
                onClick={() => setFilterType("upcoming")}
                style={{flexBasis: "50%"}}
            >
              <Calendar className="h-4 w-4 mr-0"/> Предстоящие
            </Button>
          </div>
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
              disabled={!!(user && user.level && pendingTodayTasks.length >= user.level * user.level * 7)}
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