import React, { useState, useEffect } from 'react';
import { X, Clock, Plus, Minus, Info } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription
} from '@/components/ui/dialog';
import FirstLevelPurchaseModal from '@/components/modals/FirstLevelPurchaseModal';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { apiRequest, queryClient } from '@/lib/queryClient';
import type { Task } from '@shared/schema';
import TimePickerWheel from '@/components/ui/time-picker-wheel';
import {Tooltip, TooltipProvider, TooltipTrigger, TooltipContent} from '@radix-ui/react-tooltip';
import { canCreateTask, getTaskLimitMessage, getPluralForm } from '@/utils/taskLimits';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel, AlertDialogFooter } from '@/components/ui/alert-dialog';
import { ScrollArea } from "@/components/ui/scroll-area";
import FullGamePurchaseModal from "@/components/modals/FullGamePurchaseModal.tsx";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select';
import {Checkbox} from "@/components/ui/checkbox.tsx";
import {Switch} from "@/components/ui/switch.tsx";
import DatePicker from "react-datepicker";
import LoadingSpinner from "@/components/ui/loading-spinner.tsx";
import { FaCalendarAlt } from "react-icons/fa";
import {useQuery} from "@tanstack/react-query";


interface AddTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  withReminder?: boolean;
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

export default function AddTaskModal({ isOpen, onClose, withReminder }: AddTaskModalProps) {
  const { user } = useUser();
  const { toast } = useToast();

  // Get user progress in game levels
    // Получаем список задач для истории и автоподстановки
  const { data: existingTasks = [] } = useQuery<Task[]>({
    queryKey: [`/api/users/${user?.telegram_id}/tasks`],
    enabled: !!user?.telegram_id,
  });

  const taskTemplates = React.useMemo(() => {
    const map = new Map<string, string>();
    // Идем с конца, чтобы брать самые свежие описания
    [...existingTasks].reverse().forEach(t => {
      const trimmedTitle = t.title?.trim();
      if (trimmedTitle && !map.has(trimmedTitle.toLowerCase())) {
        map.set(trimmedTitle.toLowerCase(), t.description || "");
      }
    });
    return Array.from(map.entries()).map(([_, desc], idx) => {
      const orig = [...existingTasks].reverse().find(t => t.title?.trim().toLowerCase() === _);
      return { title: orig?.title?.trim() || "", description: desc };
    });
  }, [existingTasks]);

  const { data: userProgress = [], refetch: refetchProgress } = useQuery<UserProgress[]>({
    queryKey: [`/api/users/${user.telegram_id}/game-progress`],
    enabled: !!user.telegram_id,
    refetchOnWindowFocus: true
  });

  // Current user level
  const currentLevel = user.level || 1;

  const daysCompleted = userProgress?.find(progressItem => +progressItem.level.id === +currentLevel)?.progress_days || 0;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const handleTitleChange = (val: string) => {
    setTitle(val);
    const match = taskTemplates.find(t => t.title.toLowerCase() === val.trim().toLowerCase());
    if (match && match.description && (!description || description.trim() === "")) {
      setDescription(match.description);
    }
  };

  const applyTemplate = (tpl: { title: string; description: string }) => {
    setTitle(tpl.title);
    if (tpl.description) {
      setDescription(tpl.description);
    }
  };
  // const [deadlineDateIndex, setDeadlineDateIndex] = useState('0');
  const [deadlineTime, setDeadlineTime] = useState("");
  // const [deadline, setDeadline] = useState("");
  const [notifyBefore, setNotifyBefore] = useState<number>(0); // Default to exact time
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [taskCount, setTaskCount] = useState(0);
  const [canCreate, setCanCreate] = useState(true);
  const [telegramNotificationsEnabled, setTelegramNotificationsEnabled ] = useState(false);
  const [limitInfo, setLimitInfo] = useState<{ 
    canCreate: boolean;
    maxTasks: number;
    remainingTasks: number;
  } | null>(null);
  const [taskDates, setTaskDates] = useState<{value: Date, label: string}[]>([]);
  const [taskDisabledDates, setTaskDisabledDates] = useState<{date: Date, message?: string}[]>([]);
  const [showLimitNotification, setShowLimitNotification] = useState(false);
  const [isLimitModalOpen, setIsLimitModalOpen] = useState(false);
  const [isFirstLevelPurchaseOpen, setIsFirstLevelPurchaseOpen] = useState(false);
  const [isFullGamePurchaseOpen, setIsFullGamePurchaseOpen] = useState(false);
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([
    null,
    null,
  ]);
  const [startDate, endDate] = dateRange;
  const [periodicTask, setPeriodicTask] = useState<boolean>(false);
  const [showPeriodLimitWarring, setShowPeriodLimitWarring] = useState<boolean>(false);

  useEffect(() => {
    setTelegramNotificationsEnabled(user.notifications_enabled)
  }, [user.notifications_enabled]);

  // При открытии модального окна, если лимит задач достигнут, 
  // сразу показываем предупреждение
  useEffect(() => {
    if (isOpen && !canCreate && limitInfo) {
      setIsLimitModalOpen(true);
    }
  }, [isOpen, canCreate, limitInfo]);

  // useEffect(() => {
  //   if (!deadlineTime) return;
  //   const deadlineDate = new Date(taskDates[+deadlineDateIndex].value);
  //   const time = deadlineTime.split(':');
  //   deadlineDate.setHours(+time[0], +time[1]);
  //   setDeadline(deadlineDate.toISOString());
  // }, [deadlineTime, deadlineDateIndex]);

  // При открытии модального окна проверяем, имеет ли пользователь доступ к первому уровню
  // useEffect(() => {
  //   if (isOpen && user?.telegram_id) {
  //     // Если у пользователя 0-й уровень, показываем окно покупки первого уровня
  //     if (user.level === 0) {
  //       setIsFirstLevelPurchaseOpen(true);
  //     } else if (user.level > 1 && !user.allLevelsUnlocked) {
  //       setIsFullGamePurchaseOpen(true);
  //     }
  //   }
  // }, [isOpen, user?.telegram_id, user?.level]);

  // Загрузка количества задач и проверка лимитов с учетом удаленных выполненных задач
  useEffect(() => {
    if (isOpen && user?.telegram_id) {
      // Используем новый эндпоинт, который учитывает и удаленные выполненные задачи
      const fetchTasksCount = async () => {
        try {
          const response = await fetch(`/api/users/${user.telegram_id}/tasks/level-counts`);
          if (response.ok) {
            const data = await response.json();
            const {planedTasks, progressTasksCount, maxTasksPerCount, tasksPeerDay} = data;

            let todayNotComplete = false;

            // Отбрасываем просроченные задачи
            const planedTasksReal = planedTasks.filter(task => {
              const taskDate = new Date(task.deadline);
              const today = new Date();
              taskDate.setHours(0, 0, 0, 0);
              today.setHours(0, 0, 0, 0);
              if (taskDate.getTime() === today.getTime()) {
                todayNotComplete = true;
              }
              return taskDate.getTime() > today.getTime();
            }) || 0;

            let totalTasksCount = progressTasksCount + planedTasksReal.length;

            // Если сегодняшний день не окончен (есть невыполненные задачи),
            // то добавляем его в лимит
            if (todayNotComplete) totalTasksCount += tasksPeerDay

            // Проверка превышения лимита с учетом выполненных и удаленных задач
            const wouldExceedLimit = totalTasksCount >= maxTasksPerCount;

            // Обновляем состояния
            setTaskCount(totalTasksCount);
            setCanCreate(!wouldExceedLimit);
            setShowLimitNotification(wouldExceedLimit);
            setLimitInfo({
              canCreate: !wouldExceedLimit,
              maxTasks: maxTasksPerCount,
              remainingTasks: Math.max(0, maxTasksPerCount - totalTasksCount)
            });

            // Показываем модальное окно с предупреждением, если лимит превышен
            if (wouldExceedLimit) {
              setIsLimitModalOpen(true);
            }
          } else {
            console.error("Ошибка при проверке лимита задач: код", response.status);
          }
        } catch (error) {
          console.error("Ошибка при проверке лимита задач:", error);
        }
      };
      fetchTasksCount();

      const fetchTasksDates = async () => {
        try {
          const response = await fetch(`/api/users/${user.telegram_id}/tasks/level-info`);
          if (response.ok) {
            const data = await response.json();
            const {levelStartDate, levelDaysCount, progressTasksCount, levelTasksForDayCount, levelTasks} = data;

            // Отбрасываем старые задачи
            const tasksReal = levelTasks.filter(task => {
              const taskDate = new Date(task.deadline);
              const today = new Date();
              taskDate.setHours(0, 0, 0, 0);
              today.setHours(0, 0, 0, 0);
              return taskDate.getTime() > today.getTime();
            }) || 0;

            // Формируем дни уровня
            const days = [];
            const disabledDays = [];
            let currentDate = new Date();
            currentDate.setHours(0,0,0,0);

            // Если уровень ещё не начался, то предполагаем, что он начнётся сегодня
            const startDate = levelStartDate ? new Date(levelStartDate) : new Date();
            //if (!levelStartDate) startDate.setDate(startDate.getDate() + 1);
            startDate.setHours(0,0,0,0);

            // Определяем количество оставшихся дней для планирования задач
            let countDays = levelDaysCount - daysCompleted;
            const todayNotComplete = levelTasks.filter(task => {
              const taskDate = new Date(task.deadline);
              taskDate.setHours(0,0,0,0);
              return taskDate.getTime() === currentDate.getTime() && task.status !== "completed";
            }).length

            // Если сегодняшний день не закончен (есть не выполненные задачи),
            // то его тоже отнимаем от количества оставшихся для планирования
            if (currentDate.getTime() >= startDate.getTime() && todayNotComplete > 0) {
              countDays--;
            }

            // Заполняем дни, доступные и не доступные для планирования задач
            for (let i = 0; i < countDays; i++) {
              currentDate.setDate(currentDate.getDate() + 1);
              const tasksCount = levelTasks.filter(task => {
                    const taskDate = new Date(task.deadline);
                    taskDate.setHours(0,0,0,0);
                    return taskDate.getTime() === currentDate.getTime();
                  }).length;
              if (tasksCount < levelTasksForDayCount) {
                days.push({
                  label: currentDate.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }),
                  value: currentDate.getTime(),
                });
              } else {
                disabledDays.push({
                  date: new Date(currentDate),
                  message: "Дневной лимит по количеству задач в этот день достигнут",
                })
              }
            }

            setTaskDates(days);
            setTaskDisabledDates(disabledDays);
            // Обновляем состояния
          } else {
            console.error("Ошибка при проверке лимита задач: код", response.status);
          }
        } catch (error) {
          console.error("Ошибка при проверке лимита задач:", error);

        }
      };
      fetchTasksDates()

    }
  }, [isOpen, user?.telegram_id, toast, user?.level]);

  // useEffect(() => {
  //   if (isOpen && user?.telegram_id) {
  //     // Используем новый эндпоинт, который учитывает и удаленные выполненные задачи
  //     const fetchTasksCount = async () => {
  //       try {
  //         const response = await fetch(`/api/users/${user.telegram_id}/tasks/today-count`);
  //         if (response.ok) {
  //
  //
  //           const data = await response.json();
  //
  //           // Извлекаем данные из ответа
  //           const { totalTasksCount, userLevel, maxTasksPerDay } = data;
  //
  //           // Проверка превышения лимита с учетом выполненных и удаленных задач
  //           const wouldExceedLimit = totalTasksCount >= maxTasksPerDay;
  //
  //           // Обновляем состояния
  //           setTaskCount(totalTasksCount);
  //           setCanCreate(!wouldExceedLimit);
  //           setShowLimitNotification(wouldExceedLimit);
  //           setLimitInfo({
  //             canCreate: !wouldExceedLimit,
  //             maxTasks: maxTasksPerDay,
  //             remainingTasks: Math.max(0, maxTasksPerDay - totalTasksCount)
  //           });
  //
  //           // Показываем модальное окно с предупреждением, если лимит превышен
  //           if (wouldExceedLimit) {
  //             setIsLimitModalOpen(true);
  //           }
  //         } else {
  //           console.error("Ошибка при проверке лимита задач: код", response.status);
  //
  //           // Если новый эндпоинт недоступен, используем старую логику
  //           fallbackToOldLogic();
  //         }
  //       } catch (error) {
  //         console.error("Ошибка при проверке лимита задач:", error);
  //
  //         // В случае ошибки используем старую логику
  //         fallbackToOldLogic();
  //       }
  //     };
  //
  //     // Резервная логика, если новый эндпоинт недоступен
  //     const fallbackToOldLogic = async () => {
  //       try {
  //         const response = await fetch(`/api/users/${user.telegram_id}/tasks`);
  //         if (response.ok) {
  //           const tasks = await response.json();
  //
  //           // Get today's date at midnight for comparison
  //           const today = new Date();
  //           today.setHours(0, 0, 0, 0);
  //
  //           // Count tasks created today
  //           const tasksCreatedToday = tasks.filter((task: any) => {
  //             const taskDate = new Date(task.createdAt);
  //             taskDate.setHours(0, 0, 0, 0);
  //             return taskDate.getTime() === today.getTime();
  //           }).length;
  //
  //           // Get current level data
  //           const maxTasksPerDay = user.level || 1; // Default to 1 if level not found
  //
  //           // Check if creating this task would exceed the daily limit
  //           const wouldExceedLimit = tasksCreatedToday >= maxTasksPerDay;
  //
  //           // Update states
  //           setTaskCount(tasksCreatedToday);
  //           setCanCreate(!wouldExceedLimit);
  //           setShowLimitNotification(wouldExceedLimit);
  //           setLimitInfo({
  //             canCreate: !wouldExceedLimit,
  //             maxTasks: maxTasksPerDay,
  //             remainingTasks: Math.max(0, maxTasksPerDay - tasksCreatedToday)
  //           });
  //
  //           // Show limit modal if limit reached
  //           if (wouldExceedLimit) {
  //             setIsLimitModalOpen(true);
  //           }
  //         }
  //       } catch (error) {
  //         console.error('Ошибка при загрузке задач:', error);
  //         toast({
  //           title: "Ошибка",
  //           description: "Не удалось загрузить информацию о лимитах задач",
  //           variant: "destructive"
  //         });
  //       }
  //     };
  //
  //     fetchTasksCount();
  //   }
  // }, [isOpen, user?.telegram_id, toast, user?.level]);

  useEffect(() => {
    setShowPeriodLimitWarring(false);
    if (!dateRange[0] || !dateRange[1] || ! taskDisabledDates || taskDisabledDates.length === 0) return;
    const start = new Date(dateRange[0]);
    const end = new Date(dateRange[1]);
    start.setHours(0,0,0,0);
    end.setHours(0,0,0,0);
    end.setDate(end.getDate() + 1);
    taskDisabledDates.forEach(date => {
      const current = new Date(date.date);
      if (current.getTime() >= start.getTime() && current.getTime() < end.getTime()) {
        setShowPeriodLimitWarring(true);
      }
    })

  }, [dateRange]);

  useEffect(() => {
    if (!periodicTask) {
      setDateRange([dateRange[0], null]);
    }
  }, [periodicTask]);

  const resetForm = () => {
    setTitle('');
    setPeriodicTask(false);
    setDateRange([null, null]);
    setDeadlineTime('');
    setNotifyBefore(0); // Reset to exact time
    setShowLimitNotification(false); // Hide notification on reset
    setIsLimitModalOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // // Если у пользователя 0-й уровень, показываем окно покупки первого уровня
    // if (user?.level === 0) {
    //   setIsFirstLevelPurchaseOpen(true);
    //   return;
    //   // Если у пользователя уровень выше 1, но не куплена полная версия, показываем окно покупки полной версии
    // } else if (user?.level > 1 && !user.allLevelsUnlocked) {
    //   setIsFullGamePurchaseOpen(true);
    //   return;
    // }

    if (!canCreate) {
      setIsLimitModalOpen(true);
      return;
    }

    if (!title.trim()) {
      toast({
        title: "Ошибка",
        description: "Пожалуйста, введите название задачи",
        variant: "destructive"
      });
      return;
    }

    if (!user?.telegram_id) {
      toast({
        title: "Ошибка",
        description: "Не удалось определить пользователя",
        variant: "destructive"
      });
      return;
    }

    if (!dateRange[0]) {
      toast({
        title: "Ошибка",
        description: periodicTask ? "Пожалуйста, укажите даты выполнения задачи" : "Пожалуйста, укажите дату выполнения задачи",
        variant: "destructive"
      });
      return;
    }

    if (!deadlineTime) {
      toast({
        title: "Ошибка",
        description: "Пожалуйста, укажите время выполнения задачи",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // let taskDeadlineDate: Date | null = null;
      // let taskDeadline: string | null = null;
      let deadlines = [];
      const time = deadlineTime.split(':');

      if (!dateRange[1] && dateRange[0]) {
        const deadlineDate = new Date(dateRange[0]);
        deadlineDate?.setHours(+time[0], +time[1]);
        deadlines.push(deadlineDate?.toISOString())
      } else {
        const currentDate = new Date(dateRange[0]);
        currentDate?.setHours(+time[0], +time[1]);
        while (currentDate.getTime() < dateRange[1]?.getTime() + 24 * 60 * 60 * 1000) {
          if (taskDisabledDates.filter(dis => {
            const disDate = new Date(dis.date);
            disDate.setHours(+time[0], +time[1]);
            return disDate.getTime() === currentDate.getTime();
          }).length === 0) {
            const deadlineDate = new Date(currentDate);
            deadlineDate?.setHours(+time[0], +time[1]);
            deadlines.push(deadlineDate?.toISOString())
          }
          currentDate.setDate(currentDate.getDate() + 1);
        }
      }

      // if (deadline) {
        // taskDeadlineDate = new Date(deadline);
        // const dateTomorrow = new Date();
        // const dateForCheck = new Date(taskDeadlineDate);
        // dateTomorrow.setDate(dateTomorrow.getDate() + 1);
        // dateTomorrow.setHours(0,0,0,0);
        // dateForCheck.setHours(0,0,0,0);
        //
        // if (dateForCheck.getTime() !== dateTomorrow.getTime()) {
        //   toast({
        //     title: "Ошибка",
        //     description: "Пожалуйста, планируйте задачи только на завтра",
        //     variant: "destructive"
        //   });
        //   return;
        // } else {
        //   taskDeadline = taskDeadlineDate.toISOString();
        // }
      //   taskDeadlineDate = new Date(deadline);
      //   taskDeadline = taskDeadlineDate.toISOString();
      // }

      const notifyBeforeValues = [0, 1, 5, 15, 30, 60];

      for (let i = 0; i < deadlines.length; i++) {
        const taskData = {
          title: title.trim(),
          description: description.trim() || null,
          deadline: deadlines[i],
          priority: 'medium',  // Устанавливаем средний приоритет по умолчанию
          status: 'pending',
          userId: user.telegram_id,
          notify_before: deadlines[i] ? notifyBeforeValues[notifyBefore] : null, // Отправить в указанное время, включая 0 минут (ВО ВРЕМЯ СОБЫТИЯ)
          completedAt: null,
        };

        console.log('Отправляемые данные задачи:', taskData);

        const response = await apiRequest(
            '/api/tasks',
            'POST',
            taskData
        );

        if (!response.ok) {
          const errorData = await response.json().catch(() => {
            return { message: response.statusText };
          });
          throw new Error(errorData.message || 'Ошибка при создании задачи');
        }
        const result = await response.json();
      }

      toast({
        title: "Успешно",
        description: "Задача успешно создана",
      });

      // Инвалидируем запросы на получение задач и проверку лимитов, чтобы обновить списки
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks`] });
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/today-count`] });

      resetForm();
      onClose();
    } catch (error) {
      console.error('Ошибка при создании задачи:', error);
      const errorMessage = error instanceof Error ? error.message : "Произошла ошибка при создании задачи";
      toast({
        title: "Ошибка",
        description: errorMessage,
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Добавить задачу</DialogTitle>
            <p className="text-sm text-muted-foreground mt-1">
              Создайте новую задачу для отслеживания и контроля выполнения
            </p>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <ScrollArea className="h-[60vh]">
            <div className="grid gap-4 py-4 px-4">
              <div className="grid gap-2">
                <Label htmlFor="title">Название</Label>
                <Input 
                  id="title"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Введите название задачи"
                  required
                />
                {taskTemplates.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {taskTemplates.slice(0, 5).map((tpl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => applyTemplate(tpl)}
                        className="text-xs px-2 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full transition-colors border border-gray-200 truncate max-w-[150px]"
                      >
                        {tpl.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="description">Описание</Label>
                <Textarea 
                  id="description" 
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Введите описание задачи (необязательно)"
                />
              </div>

              {canCreate && <div className="grid gap-2">
                <label>Срок выполнения</label>
                <Label>Дата:</Label>
                <div className="flex gap-2">
                  <Input style={{width: "1rem", height: "1rem"}} type="radio" id="not-periodical" name="periodical"
                         checked={!periodicTask}
                         onChange={() => setPeriodicTask(false)}/>
                  <Label style={{fontWeight: "normal"}} htmlFor="not-periodical">Разовая задача</Label>
                </div>
                <div className="flex gap-2">
                  <Input disabled={taskDates.length < 2} style={{width: "1rem", height: "1rem"}} type="radio" id="is-periodical" name="periodical"
                         checked={periodicTask}
                         onChange={() => setPeriodicTask(true)}/>
                  <Label style={{fontWeight: "normal"}} className={taskDates.length < 2 ? "text-gray-500" : ""} htmlFor="is-periodical">Повторяющаяся задача</Label>
                </div>

                {!taskDates || taskDates.length == 0 ?
                    <LoadingSpinner size="large"/> :
                    <p className="text-sm text-gray-500">{periodicTask ? 'Выберите период, в течение которого будет повторяться задача' : 'Выберите день выполнения задачи'}</p>}

                {taskDates && taskDates.length !== 0 && (periodicTask ? <>
                  <div className="flex gap-1"><label style={{width: "2rem", flexShrink: "0"}}>с </label>
                    <div className="grow"><DatePicker dateFormat="dd.MM.yyyy"
                        className="bg-background border-input border rounded-md w-full h-10 px-3 px-3 text-sm text-sm"
                        showIcon
                        icon={<FaCalendarAlt/>}
                        selected={startDate}
                        startDate={startDate}
                        endDate={endDate}
                        onChange={(update: Date | null) => {
                          setDateRange([update, endDate]);
                        }}
                        minDate={taskDates[0].value}
                        maxDate={taskDates[taskDates.length - 1].value}
                        withPortal
                        //showDisabledMonthNavigation
                        excludeDates={taskDisabledDates}
                    /></div>
                  </div>
                  <div className="flex gap-1">
                    <label style={{width: "2rem", flexShrink: "0"}}>по </label>
                    <div className="grow"><DatePicker dateFormat="dd.MM.yyyy"
                        className="bg-background border-input border rounded-md w-full grow h-10 px-3 px-3 text-sm text-sm"
                        showIcon
                        selected={endDate}
                        electsStart
                        icon={<FaCalendarAlt/>}
                        startDate={startDate}
                        endDate={endDate}
                        onChange={(update: Date | null) => {
                          setDateRange([startDate, update]);
                        }}
                        minDate={taskDates[0].value}
                        maxDate={taskDates[taskDates.length - 1].value}
                        selectsEnd
                        withPortal
                        //showDisabledMonthNavigation
                        excludeDates={taskDisabledDates}
                    /></div>
                  </div>
                </> : <DatePicker dateFormat="dd.MM.yyyy"
                    className="bg-background border-input border rounded-md w-full h-10 px-3 px-3 text-sm text-sm"
                    showIcon
                    icon={<FaCalendarAlt/>}
                    selected={startDate}
                    onChange={(update: Date | null) => {
                      setDateRange([update, null]);
                    }}
                    minDate={taskDates[0].value}
                    maxDate={taskDates[taskDates.length - 1].value}
                    withPortal
                    //showDisabledMonthNavigation
                    excludeDates={taskDisabledDates}
                />)}

                {showPeriodLimitWarring &&
                    <p className="text-sm text-red-500">* Дни уровня с набранным лимитом задач, автоматически
                      исключаются из периода </p>}

                <Label htmlFor="deadline">Время</Label>
                <Input
                    type="time"
                    id="deadline"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                />
              </div>}

              {!!deadlineTime && (
                <div className="grid gap-2">
                  {!telegramNotificationsEnabled &&
                      <div className="flex mb-2 items-center justify-between">
                        <div>
                          <p className="font-medium text-red-700">Включи уведомления!</p>
                          <p className="text-sm text-gray-500">
                            {telegramNotificationsEnabled
                                ? 'Уведомления отправляются в Telegram бота'
                                : 'Уведомления отключены в боте'}
                          </p>
                        </div>
                        <Switch
                            checked={telegramNotificationsEnabled}
                            onCheckedChange={async (checked) => {
                              setTelegramNotificationsEnabled(checked);
                              await apiRequest(`/api/users/${user.telegram_id}`, 'PATCH', {
                                notifications_enabled: checked,
                              });
                            }}
                            aria-label="Toggle Telegram notifications"
                        />
                      </div>}
                  <Label htmlFor="notifyBefore">Уведомить за</Label>
                  <div className="bg-secondary/30 rounded-lg p-2">
                    <TimePickerWheel
                        value={notifyBefore}
                        onChange={setNotifyBefore}
                        min={0}
                        max={5}
                        step={1}
                    />
                    {notifyBefore === 0 &&
                        <div className="text-xs text-center mt-1 text-blue-600 font-medium">
                          Уведомление придет точно во время события
                        </div>}
                  </div>
                </div>
              )}

            </div>
            </ScrollArea>

            <DialogFooter>
              <Button
                  type="submit"
                  disabled={isSubmitting || !canCreate}
                  variant={canCreate ? "default" : "destructive"}
                  // onClick={user?.level === 0 ? (e) => {
                  //   e.preventDefault();
                  //   setIsFirstLevelPurchaseOpen(true);
                  // } : (user?.level === 1 && user?.first_level_demo_days === 0 && !user?.allLevelsUnlocked) || (user?.level > 1 && !user?.allLevelsUnlocked) ? (e) => {
                  //   e.preventDefault();
                  //   setIsFullGamePurchaseOpen(true);
                  // } : undefined}
              >
                {/*{isSubmitting*/}
                {/*    ? 'Создание...'*/}
                {/*    : !canCreate*/}
                {/*        ? 'Лимит задач достигнут'*/}
                {/*        : (user?.level === 0)*/}
                {/*            ? 'Купить доступ за 1₽'*/}
                {/*      : (user?.allLevelsUnlocked ||*/}
                {/*                (user?.level === 1 && user?.first_level_demo_days > 0))*/}
                {/*                ? 'Создать задачу' : 'Купить полную версию'}*/}
                {isSubmitting
                  ? 'Создание...'
                  : !canCreate
                    ? 'Лимит задач достигнут'
                    : 'Создать задачу'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={isLimitModalOpen} onOpenChange={setIsLimitModalOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ограничение на уровне {user?.level || 1}</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 pt-2">
              <p className="font-semibold text-destructive">
                На уровне {user?.level || 1} можно планировать только {user?.level || 1} {getPluralForm(user?.level || 1, 'задачу', 'задачи', 'задач')} в день каждый день уровня.
              </p>
              <p>
                Чтобы создавать больше задач, постепенно повышайте свой игровой уровень, завершая текущие задачи.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setIsLimitModalOpen(false)}>Понятно</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <FirstLevelPurchaseModal
        isOpen={isFirstLevelPurchaseOpen}
        onClose={() => setIsFirstLevelPurchaseOpen(false)}
      />

      <FullGamePurchaseModal
          isOpen={isFullGamePurchaseOpen}
          onClose={() => setIsFullGamePurchaseOpen(false)}
      />
    </>
  );
}