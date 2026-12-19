import React, { useState, useEffect, useMemo } from 'react';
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
    queryKey: [`/api/users/${user?.telegram_id}/game-progress`],
    enabled: !!user?.telegram_id,
    refetchOnWindowFocus: true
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
    canCreateEmergencyTaskToday?: boolean;
    todayTasksCount?: number;
    todayCompletedCount?: number;
    daySlots?: Array<{ dateStr: string; taskCount: number; availableSlots: number }>;
  }>({
    queryKey: [`/api/users/${user?.telegram_id}/tasks/level-counts`],
    queryFn: async () => {
      if (!user?.telegram_id) return null;
      const res = await fetch(`/api/users/${user.telegram_id}/tasks/level-counts`);
      if (!res.ok) throw new Error("Failed to fetch level counts");
      return res.json();
    },
    enabled: !!user?.telegram_id && isOpen,
  });

  // Current user level
  const currentLevel = user?.level ?? 1;
  const levelTasksPerDay = currentLevel ?? 1;

  const daysCompleted = Array.isArray(userProgress) 
    ? (userProgress.find(p => (p?.levelId === +currentLevel || p?.level?.id === +currentLevel))?.progress_days ?? (user?.days_completed ?? 0))
    : (user?.days_completed ?? 0);
  const remainingDaysOfLevel = Math.max(1, (currentLevel * 7) - daysCompleted);
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const levelEndDate = useMemo(() => {
    const d = new Date(today.getTime() + remainingDaysOfLevel * 24 * 60 * 60 * 1000);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [today, remainingDaysOfLevel]);

    // Доступные слоты уровня (единый источник правды)
  const totalLevelGoal = currentLevel * (currentLevel * 7);
  const availableSlots = useMemo(() => {
    if (typeof levelCountsData?.availableSlots === 'number') {
      return levelCountsData.availableSlots;
    }
    const completedCount = (Array.isArray(existingTasks) ? existingTasks : []).filter(t => t.status === 'completed').length;
    const pendingCount = (Array.isArray(existingTasks) ? existingTasks : []).filter(t => t.status === 'pending').length;
    return Math.max(0, totalLevelGoal - completedCount - pendingCount);
  }, [levelCountsData, currentLevel, existingTasks, totalLevelGoal]);
  const remainingSlots = availableSlots;

  const tomorrow = useMemo(() => {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [today]);

  // Проверка: занят ли полностью день
  const isDateLimitReached = (date: Date | null): boolean => {
    if (!date) return true;

    const checkDate = new Date(date);
    checkDate.setHours(0, 0, 0, 0);

    // Задачи ставятся строго заранее, начиная с завтрашней даты. На "сегодня" и в прошлое ставить НЕЛЬЗЯ!
    if (checkDate.getTime() < tomorrow.getTime()) {
      return true;
    }

    if (availableSlots <= 0) return true;
    if (levelEndDate && checkDate.getTime() > levelEndDate.getTime()) return true;

    const dYear = checkDate.getFullYear();
    const dMonth = checkDate.getMonth();
    const dDay = checkDate.getDate();

    const count = (Array.isArray(existingTasks) ? existingTasks : []).filter(t => {
      if (t?.status === "cancelled" || !t?.deadline) return false;
      if (t?.status !== "pending" && t?.status !== "completed") return false;
      const tDate = new Date(t.deadline);
      return tDate.getFullYear() === dYear && tDate.getMonth() === dMonth && tDate.getDate() === dDay;
    }).length;
    return count >= levelTasksPerDay;
  };

  // Состояния формы создания задачи
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadlineTime, setDeadlineTime] = useState("");
  const [notifyBefore, setNotifyBefore] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [taskCount, setTaskCount] = useState(0);
  const [canCreate, setCanCreate] = useState(true);
  const effectiveCanCreate = canCreate && (availableSlots > 0);
  const [telegramNotificationsEnabled, setTelegramNotificationsEnabled] = useState(true);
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

  const handleTitleChange = (val: string) => {
    setTitle(val);
    const match = taskTemplates.find(t => t.title.toLowerCase() === val.trim().toLowerCase());
    if (match && match.description && (!description || description.trim() === "")) {
      setDescription(match.description);
    }
  };

  // Максимальная дата окончания для повторяющейся задачи (ровно availableSlots свободных дней)
  const maxAllowedEndDate = useMemo(() => {
    const start = startDate || new Date();
    const maxSlots = remainingSlots;
    if (maxSlots <= 0) return start;

    let availableCount = 0;
    let cur = new Date(start);
    cur.setHours(0, 0, 0, 0);
    let lastValidDate = new Date(start);

    for (let i = 0; i < 90; i++) {
      if (!isDateLimitReached(cur)) {
        availableCount++;
        lastValidDate = new Date(cur);
        if (availableCount >= maxSlots) {
          break;
        }
      }
      cur.setDate(cur.getDate() + 1);
    }

    return lastValidDate;
  }, [startDate, remainingSlots, existingTasks, currentLevel, availableSlots]);

  useEffect(() => {
    setTelegramNotificationsEnabled(user?.notifications_enabled ?? true);
  }, [user?.notifications_enabled]);

  // При открытии модального окна автоматически выбираем ПЕРВЫЙ свободный день (начиная с завтра)
  useEffect(() => {
    if (!isOpen) return;

    if (availableSlots <= 0) {
      setDateRange([null, null]);
      return;
    }
    const candidate = new Date(tomorrow);
    let found = false;
    for (let i = 0; i < 60; i++) {
      if (levelEndDate && candidate.getTime() > levelEndDate.getTime()) break;
      if (!isDateLimitReached(candidate)) {
        found = true;
        break;
      }
      candidate.setDate(candidate.getDate() + 1);
    }
    if (found) {
      setDateRange([new Date(candidate), null]);
    } else {
      setDateRange([null, null]);
    }
  }, [isOpen, availableSlots, existingTasks, currentLevel, tomorrow, levelEndDate]);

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
            const remaining = data.totalAvailableSlots ?? data.remainingTasks ?? (data.canCreate ? 1 : 0);
            const canCreateTasks = data.canCreate ?? (remaining > 0);

            setTaskCount(data.daysCompleted ?? 0);
            setCanCreate(canCreateTasks);
            setShowLimitNotification(!canCreateTasks);
            setLimitInfo({
              canCreate: canCreateTasks,
              maxTasks: data.maxTasksPerCount,
              remainingTasks: remaining
            });

            // При исчерпании лимитов блокировка происходит внутри модалки без модального алерта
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
            const today = new Date();
            today.setHours(0, 0, 0, 0);

            // Проверяем, закрыта ли дневная норма на сегодня
            const todayTasksCount = levelTasks.filter(task => {
              const taskDate = new Date(task.deadline);
              taskDate.setHours(0, 0, 0, 0);
              return taskDate.getTime() === today.getTime();
            }).length;
            const isTodayCompleted = todayTasksCount >= levelTasksForDayCount;

            // Определяем количество оставшихся дней для планирования задач
            const remainingDays = Math.max(1, (levelDaysCount || 21) - (daysCompleted || 0));
            const countDays = remainingDays + (isTodayCompleted ? 1 : 0);

            // Заполняем дни начиная с СЕГОДНЯШНЕГО дня
            for (let i = 0; i < countDays; i++) {
              const loopDate = new Date(today);
              loopDate.setDate(today.getDate() + i);

              const tasksCount = levelTasks.filter(task => {
                const taskDate = new Date(task.deadline);
                taskDate.setHours(0, 0, 0, 0);
                return taskDate.getTime() === loopDate.getTime();
              }).length;

              if (tasksCount < levelTasksForDayCount) {
                days.push({
                  label: loopDate.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" }),
                  value: loopDate.getTime(),
                });
              } else {
                disabledDays.push({
                  date: new Date(loopDate),
                  message: "Дневной лимит по количеству задач в этот день достигнут",
                });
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
    if (availableSlots < 2 && periodicTask) {
      setPeriodicTask(false);
      setDateRange([startDate || new Date(), null]);
    }
  }, [availableSlots, periodicTask]);

  useEffect(() => {
    if (!periodicTask) {
      setDateRange([startDate, null]);
    } else {
      let initialStart = startDate || new Date();
      if (isDateLimitReached(initialStart)) {
        const nextAvailable = new Date(initialStart);
        for (let i = 0; i < 60; i++) {
          if (!isDateLimitReached(nextAvailable)) {
            initialStart = new Date(nextAvailable);
            break;
          }
          nextAvailable.setDate(nextAvailable.getDate() + 1);
        }
      }
      setDateRange([initialStart, maxAllowedEndDate]);
    }
  }, [periodicTask, maxAllowedEndDate]);

  useEffect(() => {
    if (periodicTask && endDate && maxAllowedEndDate && endDate.getTime() > maxAllowedEndDate.getTime()) {
      setDateRange([startDate, maxAllowedEndDate]);
    }
  }, [periodicTask, endDate, maxAllowedEndDate, startDate]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setPeriodicTask(false);
    setDateRange([null, null]);
    setDeadlineTime('');
    setNotifyBefore(0); // Reset to exact time
    setShowLimitNotification(false); // Hide notification on reset
    setIsLimitModalOpen(false);
    setShowPeriodLimitWarring(false);
  };

  // Reset form completely when modal opens
  useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen]);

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

    if (!effectiveCanCreate) {
      toast({
        title: "Лимит уровня достигнут",
        description: "На текущем уровне все дни заполнены.",
        variant: "destructive"
      });
      return;
    }

    if (!startDate || isDateLimitReached(startDate)) {
      toast({
        title: "Некорректная дата",
        description: "На выбранную дату уже запланирован максимум задач. Пожалуйста, выберите свободный день.",
        variant: "destructive"
      });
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

    // Проверка: нельзя ставить задачу на прошедшее время
    const [hours, minutes] = deadlineTime.split(":").map(Number);
    const firstTaskDate = new Date(dateRange[0]);
    firstTaskDate.setHours(hours, minutes, 0, 0);
    if (firstTaskDate.getTime() < Date.now()) {
      toast({
        title: "Некорректное время",
        description: "Время выполнения задачи уже прошло. Пожалуйста, укажите время позже текущего.",
        variant: "destructive"
      });
      return;
    }

    // Проверка дневного лимита задач по уровню игрока
    if (!periodicTask || !dateRange[1]) {
      if (isDateLimitReached(dateRange[0])) {
        toast({
          title: "Лимит задач исчерпан",
          description: `На выбранную дату уже запланирован максимум задач для вашего уровня (${currentLevel} ${getPluralForm(currentLevel, 'задача', 'задачи', 'задач')} в день)`,
          variant: "destructive"
        });
        return;
      }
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
        currentDate?.setHours(+time[0], +time[1], 0, 0);
        const endLimit = new Date(dateRange[1]);
        endLimit.setHours(23, 59, 59, 999);
        let skippedDaysCount = 0;
        while (currentDate.getTime() <= endLimit.getTime()) {
          if (!isDateLimitReached(currentDate) && taskDisabledDates.filter(dis => {
            const disDate = new Date(dis.date);
            disDate.setHours(+time[0], +time[1], 0, 0);
            return disDate.getTime() === currentDate.getTime();
          }).length === 0) {
            const deadlineDate = new Date(currentDate);
            deadlineDate?.setHours(+time[0], +time[1], 0, 0);
            deadlines.push(deadlineDate?.toISOString());
            if (deadlines.length >= remainingSlots) {
              break;
            }
          } else {
            skippedDaysCount++;
          }
          currentDate.setDate(currentDate.getDate() + 1);
        }

        if (deadlines.length === 0) {
          toast({
            title: "Лимит задач исчерпан",
            description: `На выбранные даты уже запланирован максимум задач для вашего уровня (${currentLevel} в день)`,
            variant: "destructive"
          });
          setIsSubmitting(false);
          return;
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

      // Проверка плана на завтра для показа In-App уведомления
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tYear = tomorrow.getFullYear();
      const tMonth = tomorrow.getMonth();
      const tDate = tomorrow.getDate();

      const existingTomorrowCount = existingTasks.filter(t => {
        if (t.status === "cancelled" || !t.deadline) return false;
        const d = new Date(t.deadline);
        return d.getFullYear() === tYear && d.getMonth() === tMonth && d.getDate() === tDate;
      }).length;

      const newTomorrowCount = deadlines.filter(dl => {
        const d = new Date(dl);
        return d.getFullYear() === tYear && d.getMonth() === tMonth && d.getDate() === tDate;
      }).length;

      const tomorrowTotalCount = existingTomorrowCount + newTomorrowCount;

      if (tomorrowTotalCount < levelTasksPerDay) {
        const remainingForTomorrow = levelTasksPerDay - tomorrowTotalCount;
        const taskPhrase = remainingForTomorrow === 1 && levelTasksPerDay === 2
          ? "вторую задачу"
          : remainingForTomorrow === 1
          ? "ещё одну задачу"
          : "остальные задачи";
        toast({
          title: "Внимание к плану на завтра",
          description: `⚠️ На завтра запланировано ${tomorrowTotalCount} из ${levelTasksPerDay} задач. Обязательно добавьте ${taskPhrase} на завтра или заполните весь уровень, иначе прогресс уровня будет сброшен!`,
          className: "border-amber-400 bg-amber-50 text-amber-900",
        });
      } else {
        toast({
          title: "План на завтра",
          description: "✅ План на завтра укомплектован! Рекомендуем распланировать задачи на весь уровень, чтобы закрепить стрик.",
          className: "border-blue-400 bg-blue-50 text-blue-900",
        });
      }

      // Инвалидируем запросы на получение задач и проверку лимитов, чтобы обновить списки
      if (user?.telegram_id) {
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/level-counts`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/level-info`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks/today-count`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/game-progress`] });
      }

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

  if (!isOpen) return null;

  if (!user) {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <div className="flex justify-center items-center p-8">
            <LoadingSpinner size="large" />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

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
              </div>

              <div className="grid gap-2">
                <Label htmlFor="description">Описание</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Введите описание задачи (необязательно)"
                />
              </div>

              <div className="grid gap-2">
                <Label>Срок выполнения</Label>
                <div className="text-sm font-medium mb-1">Дата:</div>
                <div className="flex gap-2">
                  <Input style={{width: "1rem", height: "1rem"}} type="radio" id="not-periodical" name="periodical"
                         checked={!periodicTask}
                         onChange={() => {
                           setPeriodicTask(false);
                           setDateRange([startDate || tomorrow, null]);
                         }}/>
                  <Label style={{fontWeight: "normal"}} htmlFor="not-periodical">Разовая задача</Label>
                </div>
                {availableSlots >= 2 ? (
                  <div className="flex gap-2">
                    <Input  style={{width: "1rem", height: "1rem"}} type="radio" id="is-periodical" name="periodical"
                           checked={periodicTask}
                           onChange={() => {
                             setPeriodicTask(true);
                             let initialStart = startDate || tomorrow;
                             if (isDateLimitReached(initialStart)) {
                               const nextAvailable = new Date(initialStart);
                               while (isDateLimitReached(nextAvailable) && nextAvailable.getTime() <= levelEndDate.getTime()) {
                                 nextAvailable.setDate(nextAvailable.getDate() + 1);
                               }
                               if (nextAvailable.getTime() <= levelEndDate.getTime()) {
                                 initialStart = nextAvailable;
                               }
                             }
                             setDateRange([initialStart, maxAllowedEndDate]);
                           }}/>
                    <Label style={{fontWeight: "normal"}} htmlFor="is-periodical">Повторяющаяся задача</Label>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-md border border-amber-200 dark:border-amber-800 mt-1">
                    <Info className="h-3.5 w-3.5 text-amber-600 flex-shrink-0" />
                    <span>Для повторяющейся задачи нужно минимум 2 свободных слота (свободно: {availableSlots})</span>
                  </div>
                )}

                {(!taskDates || taskDates.length === 0) && (!taskDisabledDates || taskDisabledDates.length === 0) ? (
                  <LoadingSpinner size="large"/>
                ) : (
                  <p className="text-sm text-gray-500">{periodicTask ? 'Выберите период, в течение которого будет повторяться задача' : 'Выберите день выполнения задачи'}</p>
                )}

                {periodicTask ? (
                  <>
                    <div className="flex gap-1"><label style={{width: "2rem", flexShrink: "0"}}>с </label>
                      <div className="grow">
                        <DatePicker dateFormat="dd.MM.yyyy"
                          className="bg-background border-input border rounded-md w-full h-10 px-3 text-sm"
                          showIcon
                          icon={<FaCalendarAlt/>}
                          selected={startDate}
                          startDate={startDate}
                          endDate={endDate || maxAllowedEndDate}
                          filterDate={(date: Date) => !isDateLimitReached(date)}
                          onChange={(update: Date | null) => {
                            setDateRange([update, maxAllowedEndDate]);
                          }}
                          minDate={tomorrow}
                          maxDate={levelEndDate} withPortal
                        />
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <label style={{width: "2rem", flexShrink: "0"}}>по </label>
                      <div className="grow">
                        <DatePicker dateFormat="dd.MM.yyyy"
                          className="bg-background border-input border rounded-md w-full grow h-10 px-3 text-sm"
                          showIcon
                          selected={endDate || maxAllowedEndDate}
                          icon={<FaCalendarAlt/>}
                          startDate={startDate}
                          endDate={endDate || maxAllowedEndDate}
                          filterDate={(date: Date) => !isDateLimitReached(date)}
                          onChange={(update: Date | null) => {
                            let valid = update;
                            if (valid && valid.getTime() > maxAllowedEndDate.getTime()) {
                              valid = maxAllowedEndDate;
                            }
                            setDateRange([startDate, valid]);
                          }}
                          minDate={startDate || tomorrow}
                          maxDate={maxAllowedEndDate}
                          selectsEnd
                          withPortal
                        />
                      </div>
                    </div>
                    <p className="text-xs text-blue-600 dark:text-blue-400 font-medium mt-1">
                      Период ограничен доступными слотами: максимум {availableSlots} {getPluralForm(availableSlots, 'свободный день', 'свободных дня', 'свободных дней')}.
                    </p>
                  </>
                ) : (
                  <DatePicker dateFormat="dd.MM.yyyy"
                    className="bg-background border-input border rounded-md w-full h-10 px-3 text-sm"
                    showIcon
                    icon={<FaCalendarAlt/>}
                    selected={startDate}
                    filterDate={(date: Date) => !isDateLimitReached(date)}
                    onChange={(update: Date | null) => {
                      setDateRange([update, null]);
                    }}
                    minDate={tomorrow}
                    maxDate={levelEndDate} withPortal
                  />
                )}

                <div className="mt-2">
                  <Label htmlFor="deadline">Время</Label>
                  <Input
                    type="time"
                    id="deadline"
                    value={deadlineTime}
                    onChange={(e) => setDeadlineTime(e.target.value)}
                  />
                </div>

                <div className="grid gap-2 mt-3">
                  <div className="flex mb-1 items-center justify-between p-2.5 bg-gray-50 border border-gray-200 rounded-lg">
                    <div>
                      <p className="font-medium text-sm text-gray-900">Уведомления в Telegram</p>
                      <p className={`text-xs ${telegramNotificationsEnabled ? 'text-green-600' : 'text-gray-500'}`}>
                        {telegramNotificationsEnabled
                          ? 'Уведомления отправляются в бот'
                          : 'Уведомления отключены'}
                      </p>
                    </div>
                    <Switch
                      checked={telegramNotificationsEnabled}
                      onCheckedChange={async (checked) => {
                        setTelegramNotificationsEnabled(checked);
                        if (user?.telegram_id) {
                          await apiRequest(`/api/users/${user.telegram_id}`, 'PATCH', {
                            notifications_enabled: checked,
                          });
                        }
                      }}
                      aria-label="Переключить уведомления"
                    />
                  </div>

                  <Label htmlFor="notifyBefore">Уведомить за</Label>
                  <div className="bg-secondary/30 rounded-lg p-2">
                    <TimePickerWheel
                      value={notifyBefore}
                      onChange={setNotifyBefore}
                      min={0}
                      max={5}
                      step={1}
                    />
                    {notifyBefore === 0 && (
                      <div className="text-xs text-center mt-1 text-blue-600 font-medium">
                        Уведомление придет точно во время события
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </ScrollArea>

            <DialogFooter className="flex-col sm:flex-col gap-2">
              {!effectiveCanCreate && (
                <div className="w-full text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-center font-medium">
                  На текущем уровне все дни заполнены
                </div>
              )}
              <Button
                  type="submit"
                  disabled={isSubmitting || !effectiveCanCreate || !startDate || isDateLimitReached(startDate)}
                  variant={effectiveCanCreate ? "default" : "secondary"}
                  className="w-full"
              >
                {isSubmitting
                  ? 'Создание...'
                  : !effectiveCanCreate
                    ? 'На текущем уровне все дни заполнены'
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