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
  Filter, CheckCircle2, Calendar, Swords
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {toast, useToast} from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { queryClient } from '@/lib/queryClient';
import {Task, User} from '@shared/schema';
import EditTaskModal from './EditTaskModal';
import {storage} from "../../../../server/storage.ts";
import {Progress} from "@/components/ui/progress.tsx";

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

interface Duels {
  id: number,
  title: string,
  description: string | null,
  challenger_id: string,
  participants: string[],
  team_a: string[],
  team_b: string[],
  condition_value: number,
  winner_id: string | null,
  starts_at: string,
  ends_at: string
  completed_at: string;
}

interface DuelsListProps {
  duels: Duels[];
  completedDuels: Duels[];
  filterType?: "all" | "completed" | "active";
}

export default function DuelsList({ duels, completedDuels }: DuelsListProps) {
  const { user, refetchUser } = useUser();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isDuelsLoading, setIsDuelsLoading] = useState(false);

  // Use effect to handle loading state
  useEffect(() => {
    if (!isDuelsLoading) {
      setIsLoading(false);
    }
  }, [isDuelsLoading]);


  const handleDuelCompleteTask = async (duelId: number) => {
    try {

      const response = await fetch(`/api/users/${user.telegram_id}/duels/${duelId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          completedAt: new Date().toISOString()
        })
      });

      if (response.ok) {
        // Обновляем все связанные данные
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/active`] }),
          queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/completed`] }),
          refetchUser()
        ]);
        const updatedDuel = await response.json();
        if (updatedDuel.winner_id === user.telegram_id) {
          toast({
            title: "Вы победили!",
            description: `Поздравляем с победой в дуэли! Призовой фонд составил ${
                Math.round(updatedDuel.prize_pool * 0.8) 
            } 🪙`
          });
        } else if (updatedDuel.winning_team && updatedDuel[updatedDuel.winning_team].include(user.telegram_id)) {
          toast({
            title: "Ваша команду победила!",
            description: `Поздравляем с победой в дуэли! Призовой фонд ${
                Math.round(updatedDuel.prize_pool * 0.8)
            } 🪙 будет поровну поделен между участниками команды`
          });
        } else {
          toast({
            title: "Задача выполнена",
            description: "Поздравляем с выполнением задачи по дуэли!"
          });
        }
        return true;
      }
      return false;
    } catch (error) {
      console.error('Ошибка при выполнении задачи:', error);
      toast({
        title: "Ошибка",
        description: "Не удалось отметить задачу как выполненную",
        variant: "destructive"
      });
      return false;
    }
  };

  if (isDuelsLoading) { // Added loading indicator
    return (
      <div className="flex justify-center items-center min-h-[200px]">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full"/>
      </div>
    );
  }

  return (
      <div className="space-y-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">Дуэли ({duels.length + completedDuels.length})</h2>
              <div className="text-sm text-gray-500">
                Количество: {duels.length || 0}
              </div>
        </div>
        {/* Метрики задач - всегда показываем независимо от фильтра */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 mt-4">
          <Button
              onClick={() => {window.location.href = "/duels"}}
              variant="outline"
              size="sm"
              className={`py-2 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 border-none text-xs sm:text-sm whitespace-nowrap`}
          >
            <Swords className="h-4 w-4 mr-1" /> Перейти в систему дуэлей
          </Button>

          <Button
              variant="outline"
              size="sm"
              className="py-2 rounded-full bg-green-500 hover:bg-green-600 text-white border-none text-xs sm:text-sm whitespace-nowrap"
          >
            <Check className="h-4 w-4 mr-1"/> Закончено: {duels.filter(t => !!t.completed_at).length}
          </Button>

          <Button
              variant="outline"
              size="sm"
              className="py-2 rounded-full bg-red-500 hover:bg-red-600 text-white border-none text-xs sm:text-sm whitespace-nowrap"
          >
            <Bell className="h-4 w-4 mr-1"/> Активно: {duels.filter(t => !t.completed_at).length}
          </Button>
        </div>

        <div>
          <div className="mb-2">
            <h2 className="text-xl font-medium text-gray-500">Мои дуэли</h2>
          </div>

          <div className="space-y-3">
            {duels.length + completedDuels.length === 0 ? (
                <div className="text-center py-6 text-gray-500 bg-white p-4 rounded-lg border">
                  У вас пока нет дуэлей. Перейдите в "Систему дуэлей", чтобы принять или создать дуэль.
                </div>
            ) : (
                <>
                  {
                    duels.map((duel) => {
                      const userDuel = {...duel}
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const lastActivityDay = !userDuel.participant_last_activity[user.telegram_id] ? null : new Date(userDuel.participant_last_activity[user.telegram_id]);
                      lastActivityDay?.setHours(0,0,0,0);
                      userDuel.lastActivityToday = !lastActivityDay ? false : lastActivityDay.getTime() === today.getTime();
                      return <DuelCard
                          key={userDuel.id}
                          duel={userDuel}
                          onComplete={() => handleDuelCompleteTask(duel.id)}
                          user={user}
                      />
                    })
                  }
                  {
                    completedDuels.map((duel) => {
                      const userDuel = {...duel}
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      const lastActivityDay = !userDuel.participant_last_activity[user.telegram_id] ? null : new Date(userDuel.participant_last_activity[user.telegram_id]);
                      lastActivityDay?.setHours(0,0,0,0);
                      userDuel.lastActivityToday = !lastActivityDay ? false : lastActivityDay.getTime() === today.getTime();
                      return <DuelCard
                          key={userDuel.id}
                          duel={userDuel}
                          onComplete={() => {}}
                          user={user}
                      />
                    })
                  }
                </>
            )}
          </div>
        </div>

      </div>
  );
}

interface DuelCardProps {
  duel: Duels;
  onComplete: () => void;
  user: User;
}

const timeWord = (val: number) => {
  if (val > 10 && val < 20) return "минут";
  if (val % 10 === 1) return "минуту";
  if (val % 10 > 4 && val % 10 <= 9) return "минут";
  return "минуты";
}

function DuelCard({duel, onComplete, user}: DuelCardProps) {
  const today = new Date();
  today.setHours(0,0,0,0);
  const startDate = new Date(duel.starts_at);
  startDate.setHours(0,0,0,0);
  return (
    <div className={`p-2 sm:p-4 border rounded-lg ${!!duel.completed_at ? 'bg-gray-50' : 'bg-white'}`}>
      <div className="flex flex-col sm:flex-row justify-between items-start gap-2 sm:gap-4">
        <div className="flex items-start gap-2 sm:gap-3 flex-1 min-w-0 w-full">
          <div className="flex-1 min-w-0">
            <h3 className={`font-medium text-sm sm:text-base truncate ${!!duel.completed_at ? 'text-gray-500 line-through' : ''}`}>
              {duel.title}
            </h3>
            {duel.description && (
              <p className={`text-xs sm:text-sm mt-0.5 sm:mt-1 line-clamp-2 ${!!duel.completed_at ? 'text-gray-400' : 'text-gray-600'}`}>
                {duel.description}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center">
          {!!duel.completed_at ? (
              <>
                {duel.winner_id ? duel.winner_id === user.telegram_id || (duel.winning_team && updatedDuel[duel.winning_team].include(user.telegram_id))?
                    <b className="text-lg text-green-800">Победа! 🏆</b> :
                    <b className="text-xs text-red-800">Поражение 😞</b> : ''}
              </>
          ) : today.getTime() >= startDate.getTime() ? <>
          <div
                    onClick={onComplete}
                    className={`w-5 h-5 sm:w-6 sm:h-6 mt-0.5 mr-1 rounded-full flex-shrink-0 flex items-center justify-center cursor-pointer
              ${duel.lastActivityToday
                        ? 'bg-green-500 text-white'
                        : 'border-2 border-gray-300 hover:border-green-500'}`}
                >
                  {duel.lastActivityToday && <Check className="h-3 w-3 sm:h-4 sm:w-4" />}
                </div>
                {duel.lastActivityToday ? <span className="text-xs text-green-800">На сегодня задача выполнена</span> :
                    <span className="text-xs text-blue-800">Выполнить задачу на сегодня</span>}
              </> : <>
            <span className="text-xs text-blue-800">Дуэль ещё не началась. Задачи не доступны для выполнения.</span>
          </>
          }

        </div>
        {!duel.completed_at && <>
          <div className="text-xs sm:text-sm text-gray-500">
          <div className={`text-left`}>
            <div><b>Выполнено:</b> {duel.participant_progress[user.telegram_id] || 0}/{duel.condition_value}
            </div>
          </div>
        </div>
        <Progress value={Math.min(100, (duel.participant_progress[user.telegram_id] / duel.condition_value) * 100)} className="h-2.5" /></>}

        <div className="flex flex-col items-start gap-1 sm:gap-2 flex-shrink-0">
          <div className="text-xs sm:text-sm text-gray-500">
            {duel.starts_at && (<>
                  <div className={`text-left`}>
                    Даты: с {formatDateTime(duel.starts_at).split(" ")[0]} по {formatDateTime(duel.ends_at).split(" ")[0]}
                  </div>
                  <div className={`text-left`}>
                    Количество участников: {duel.participants.length !== 0 ?
                      duel.participants.length : <>
                      <div className="pl-2">Команда А: {duel.team_a}</div>
                    <div className="pl-2">Команда B: {duel.team_b}</div></>
                  }
                    <div className={`text-left`}>
                      <div className="mt-3 mb-2"><b>Рейтинги участников</b></div>
                      {duel.type === "individual" ? duel.participantsData.map(part => (
                          <div key={part.telegram_id} className="flex items-center gap-4">
                            <div className="h-5 w-5 mb-1 rounded-full flex items-center justify-center overflow-hidden">
                              <img
                                  src={part.avatar_url || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E'}
                                  alt={part.nickname || part.username}
                                  className="h-5 w-5 rounded-full object-cover"
                              />
                            </div>
                            <h3>{part.nickname || part.username}{part.emoji || ''}</h3>
                            <span>{part.telegram_id === duel.winner_id ?
                                <>{duel.condition_value}/{duel.condition_value}&nbsp;&nbsp;<b className="text-green-800">Победитель</b></> :
                                `${duel.participant_progress[part.telegram_id] || 0}/${duel.condition_value}`}</span>
                          </div>
                          )
                      ) : (<>
                          <h4>Команда А {duel.winning_team === 'team_a' &&
                              <b className="text-green-800">Победители</b>}</h4>
                            {
                              duel.participantsData.map(part => {
                              if (duel.team_a.includes(part.telegram_id)) {
                                return <div key={part.telegram_id} className="flex items-center gap-4">
                                  <div
                                      className="h-5 w-5 mb-1 rounded-full flex items-center justify-center overflow-hidden">
                                    <img
                                        src={part.avatar_url || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E'}
                                        alt={part.nickname || part.username}
                                        className="h-5 w-5 rounded-full object-cover"
                                    />
                                  </div>
                                  <h3>{part.nickname || part.username}{part.emoji || ''}</h3>
                                  <span>{duel.participant_progress[part.telegram_id] || 0}/{duel.condition_value}</span>
                                </div>
                              }
                                }
                            )
                          }
                            <h4>Команда B {duel.winning_team === 'team_a' &&
                                <b className="text-green-800">Победители</b>}</h4>
                            {
                              duel.participantsData.map(part => {
                                if (duel.team_b.includes(part.telegram_id)) {
                                  return <div key={part.telegram_id} className="flex items-center gap-4">
                                    <div
                                        className="h-5 w-5 mb-1 rounded-full flex items-center justify-center overflow-hidden">
                                      <img
                                          src={part.avatar_url || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"%3E%3Cpath fill="%23ccc" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"%3E%3C/path%3E%3C/svg%3E'}
                                          alt={part.nickname || part.username}
                                          className="h-5 w-5 rounded-full object-cover"
                                      />
                                    </div>
                                    <h3>{part.nickname || part.username}{part.emoji || ''}</h3>
                                    <span>{duel.participant_progress[part.telegram_id] || 0}/{duel.condition_value}</span>
                                  </div>
                                }
                              })
                            }
                          </>
                      )}
                    </div>
                  </div>
                </>
            )}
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

// Задача, просроченная на допустимое время. Её ещё можно выполнить
function isOverdueForComplete(task: Task): boolean {
  if (task.status === 'completed' || !task.deadline) return false;

  const now = new Date();
  const deadline = new Date(task.deadline);
  now.setHours(0,0,0,0);
  deadline.setHours(0,0,0,0);
  return deadline < now;
}