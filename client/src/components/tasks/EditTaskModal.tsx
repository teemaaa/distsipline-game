import React, { useState, useEffect } from 'react';
import { X, Clock, Plus, Minus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { apiRequest, queryClient } from '@/lib/queryClient';
import type { Task } from '@shared/schema';
import TimePickerWheel from '@/components/ui/time-picker-wheel';
import { ScrollArea } from "@/components/ui/scroll-area";
import {Slider} from "@/components/ui/slider.tsx";
import {Switch} from "@/components/ui/switch.tsx";

interface EditTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: Task;
}

// Минимальное и максимальное значение для выбора времени уведомления (в минутах)
const MIN_NOTIFY_MINUTES = 0;  // 0 минут для точного времени (во время события)
const MAX_NOTIFY_MINUTES = 120; // 2 часа

export default function EditTaskModal({ isOpen, onClose, task }: EditTaskModalProps) {
  const { user } = useUser();
  const { toast } = useToast();

  const notifyBeforeValues = [0, 1, 5, 15, 30, 60];

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [notifyBefore, setNotifyBefore] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [applyToAll, setApplyToAll] = useState(false);
  const [telegramNotificationsEnabled, setTelegramNotificationsEnabled ] = useState(false);

  useEffect(() => {
    setTelegramNotificationsEnabled(user.notifications_enabled)
  }, [user.notifications_enabled]);

  // Заполняем форму данными задачи при открытии модального окна
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');

      if (task.deadline) {
        // Приведем дату к локальному формату для input datetime-local
        const deadlineDate = new Date(task.deadline);
        const year = deadlineDate.getFullYear();
        const month = String(deadlineDate.getMonth() + 1).padStart(2, '0');
        const day = String(deadlineDate.getDate()).padStart(2, '0');
        const hours = String(deadlineDate.getHours()).padStart(2, '0');
        const minutes = String(deadlineDate.getMinutes()).padStart(2, '0');

        setDeadline(`${year}-${month}-${day}T${hours}:${minutes}`);
      } else {
        setDeadline('');
      }

      setNotifyBefore(notifyBeforeValues.indexOf(task.notify_before) || 0);
    }
  }, [task, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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

    if (!deadline) {
      toast({
        title: "Ошибка",
        description: "Пожалуйста, укажите время выполнения задачи",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const taskDeadlineDate = new Date(deadline);

      const taskDeadline = taskDeadlineDate.toISOString();

      const taskData = {
        title: title.trim(),
        description: description.trim() || null,
        deadline: taskDeadline,
        notify_before: taskDeadline ? notifyBeforeValues[notifyBefore] : null,
        applyToAll: applyToAll, // Включая 0 минут (ВО ВРЕМЯ СОБЫТИЯ)
      };

      console.log('Отправляемые данные для обновления задачи:', taskData);

      const response = await apiRequest(
        `/api/tasks/${task.id}`,
        'PATCH',
        taskData
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => {
          return { message: response.statusText };
        });
        throw new Error(errorData.message || 'Ошибка при обновлении задачи');
      }

      const result = await response.json();

      toast({
        title: "Успешно",
        description: "Задача успешно обновлена",
      });

      // Инвалидируем запрос на получение задач, чтобы обновить список
      queryClient.invalidateQueries({ queryKey: [`/api/users/${user.telegram_id}/tasks`] });

      onClose();
    } catch (error) {
      console.error('Ошибка при обновлении задачи:', error);
      const errorMessage = error instanceof Error ? error.message : "Произошла ошибка при обновлении задачи";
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Редактировать задачу</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <ScrollArea className="h-[60vh]">
            <div className="grid gap-4 py-4 px-4">
            <div className="grid gap-2">
              <Label htmlFor="title">Название</Label>
              <Input 
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Введите название задачи"
                required
              />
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

            <div className="grid gap-2">
              <Label htmlFor="deadline">Срок выполнения</Label>
              <Input 
                type="datetime-local" 
                id="deadline"
                value={deadline}
                onChange={(e) => {
                  const taskDeadlineDate = new Date(e.target.value);
                  const dateForCheck = new Date(deadline);
                  taskDeadlineDate.setHours(0,0,0,0);
                  dateForCheck.setHours(0,0,0,0);
                  if (taskDeadlineDate.getTime() != dateForCheck.getTime()) {
                    toast({
                      title: "Ошибка",
                      description: "Нельзя менять день выполнения задачи",
                    });
                    setDeadline(deadline)
                  } else {
                    setDeadline(e.target.value)
                  }
                }}
              />
            </div>

            {(deadline || task.deadline) && (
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

                    <div className="flex items-center space-x-2 pt-3 pb-2 px-1">
            <input
              type="checkbox"
              id="applyToAll"
              checked={applyToAll}
              onChange={(e) => setApplyToAll(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
            />
            <label htmlFor="applyToAll" className="text-sm font-medium leading-none cursor-pointer">
              Применить ко всем повторяющимся заданиям
            </label>
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Обновление...' : 'Сохранить изменения'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}