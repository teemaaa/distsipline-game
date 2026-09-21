import { useState } from 'react';
import { Trash2, Users, RefreshCw, Filter, Award, Clock, CheckCircle, Crown } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import { format, addDays, differenceInDays } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Coins, Trophy } from 'lucide-react';
import AddDuelModal from './AddDuelModal';

// Константы для дуэлей
const DUEL_TYPE = {
  INDIVIDUAL: 'individual',
  TEAM: 'team',
};

const DUEL_TYPE_LABELS: Record<string, string> = {
  'individual': 'Индивидуальная',
  'team': 'Командная',
};

const DUEL_STATUS_LABELS: Record<string, string> = {
  'open': 'Открыта',
  'in_progress': 'В процессе',
  'completed': 'Завершена',
  'cancelled': 'Отменена',
};

const MAX_INDIVIDUAL_DUEL_PARTICIPANTS = 5;
const MAX_TEAM_DUEL_PARTICIPANTS = 20;

// Функция для расчета предполагаемой даты завершения на основе прогресса
const calculateEstimatedCompletionDate = (startDate: Date, currentProgress: number, totalRequired: number): string => {
  if (!startDate || !currentProgress || !totalRequired) return 'Н/Д';
  
  const today = new Date();
  const daysSinceStart = Math.max(1, differenceInDays(today, startDate));
  
  // Рассчитываем среднее количество задач в день
  const tasksPerDay = currentProgress / daysSinceStart;
  
  // Если прогресс равен 0, возвращаем "Н/Д"
  if (tasksPerDay <= 0) return 'Н/Д';
  
  // Рассчитываем, сколько дней потребуется для завершения
  const remainingTasks = totalRequired - currentProgress;
  const daysRequired = Math.ceil(remainingTasks / tasksPerDay);
  
  // Рассчитываем предполагаемую дату завершения
  const estimatedCompletionDate = addDays(today, daysRequired);
  
  return `Завершение: ${format(estimatedCompletionDate, 'dd.MM.yyyy')}`;
};

// Интерфейсы
interface DuelsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface DuelCardProps {
  duel: any;
  user: any;
  onDelete: (duelId: number) => void;
  onJoin: (duelId: number, team?: string) => void;
  onComplete: (duelId: number, winnerId?: string, winningTeam?: string) => void;
}

// Компонент карточки дуэли
function DuelCard({ duel, user, onDelete, onJoin, onComplete }: DuelCardProps) {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <Card>
      <CardHeader className="pb-2 cursor-pointer" onClick={() => setShowDetails(true)}>
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-lg">{duel.title}</CardTitle>
            <div className="flex flex-wrap items-center gap-2 mt-1">
              <Badge variant={duel.type === 'individual' ? 'default' : 'secondary'}>
                {DUEL_TYPE_LABELS[duel.type]}
              </Badge>
              <Badge variant={
                duel.status === 'open' ? 'outline' : 
                duel.status === 'in_progress' ? 'default' : 
                'secondary'
              }>
                {DUEL_STATUS_LABELS[duel.status]}
              </Badge>
              {duel.required_level > 1 && (
                <Badge variant="outline" className="bg-secondary/20">
                  Уровень: {duel.required_level}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2" onClick={(e) => e.stopPropagation()}>
            {duel.challenger_id === user?.telegram_id && duel.status === 'open' && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Удалить дуэль?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Вы уверены, что хотите удалить эту дуэль? Это действие нельзя отменить.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Отмена</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onDelete(duel.id)}>
                      Удалить
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

            {duel.status === 'in_progress' && duel.challenger_id === user?.telegram_id && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <Trophy className="h-4 w-4" />
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Завершить дуэль?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Завершение дуэли приведет к распределению призового фонда согласно условиям. 
                      Победитель будет определен автоматически по текущему прогрессу участников.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Отмена</AlertDialogCancel>
                    <AlertDialogAction onClick={() => onComplete(duel.id)}>
                      Завершить
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="cursor-pointer" onClick={() => setShowDetails(true)}>
        {duel.description && (
          <CardDescription className="mb-3">{duel.description}</CardDescription>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-muted-foreground mb-2">
          <div className="flex items-center">
            <Users className="h-4 w-4 mr-1" />
            <span>
              {duel.participants ? duel.participants.length : 0} 
              {duel.type === 'individual' 
                ? ` / ${MAX_INDIVIDUAL_DUEL_PARTICIPANTS}` 
                : ` / ${MAX_TEAM_DUEL_PARTICIPANTS}`}
            </span>
          </div>

          {duel.stake > 0 && (
            <div className="flex items-center">
              <Coins className="h-4 w-4 mr-1" />
              <span>Ставка: {duel.stake}</span>
            </div>
          )}

          {duel.prize_pool > 0 && (
            <div className="flex items-center">
              <Trophy className="h-4 w-4 mr-1" />
              <span>Банк: {duel.prize_pool}</span>
            </div>
          )}

          {(duel.starts_at && duel.ends_at) && (
              <div className="flex items-center">
                <Clock className="h-4 w-4 mr-1" />
                <span>
                Начало: {new Date(duel.starts_at).toLocaleDateString()}<br/>
                  До {new Date(duel.ends_at).toLocaleDateString()}
              </span>
              </div>
          )}

          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 mr-1" />
            <span>
              {
                duel.condition_type === 'tasks' ? 'Заданий: ' :
                    duel.condition_type === 'stars' ? 'Звезд: ' : 'Дней: '
              } {duel.condition_value}
            </span>
          </div>
        </div>
      </CardContent>

      {/* Actions */}
      {duel.status === 'open' && duel.challenger_id !== user?.telegram_id && 
       (!duel.participants || !duel.participants.includes(user?.telegram_id)) &&
          (!duel.team_a || !duel.team_a.includes(user?.telegram_id)) && (!duel.team_b || !duel.team_b.includes(user?.telegram_id)) && ((duel.type === 'individual' && duel.participants.length < 5) || (duel.type !== 'individual' && duel.team_a.length < 10 || duel.team_b.length < 10)) &&
          (
        <CardFooter className="flex flex-col pt-2" onClick={(e) => e.stopPropagation()}>
          <Separator className="mb-3" />

          {duel.type === 'individual' ? (
            <Button 
              className="w-full" 
              onClick={() => onJoin(duel.id)}
              disabled={duel.required_level > user.level}
            > {duel.required_level > user.level ?
                `Требуется ${duel.required_level} уровень` :
            user.coins < duel.stake ? 'Не хватает монет' :
              <>Присоединиться{duel.stake > 0 ? ` (ставка: ${duel.stake})` : ''}</>}
            </Button>
          ) : (
            <div className="flex gap-2 w-full">
              <p>{duel.required_level > user.level ?
                  `Требуется ${duel.required_level} уровень` :
                  user.coins < duel.stake ? 'Не хватает монет' :
                      <>Присоединиться{duel.stake > 0 ? ` (ставка: ${duel.stake})` : ''}</>}</p>
              <Button
                className="flex-1"
                onClick={() => onJoin(duel.id, 'A')}
                disabled={duel.required_level > user.level || +user.level < 2}
              >
                Команда A ({duel.team_a?.length || 0})
              </Button>
              <Button 
                className="flex-1" 
                variant="secondary"
                onClick={() => onJoin(duel.id, 'B')}
                disabled={duel.required_level > user.level || +user.level < 2}
              >
                Команда B ({duel.team_b?.length || 0})
              </Button>
            </div>
          )}
        </CardFooter>
      )}

      {/* Подробная информация о дуэли */}
      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{duel.title}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {/* Основная информация */}
            <div>
              <h3 className="text-sm font-semibold mb-2">Информация о дуэли</h3>
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div>Тип:</div>
                <div>{DUEL_TYPE_LABELS[duel.type]}</div>

                <div>Статус:</div>
                <div>{DUEL_STATUS_LABELS[duel.status]}</div>

                <div>Мин. уровень:</div>
                <div>{duel.required_level}</div>

                <div>Ставка:</div>
                <div>{duel.stake} монет</div>

                <div>Общий банк:</div>
                <div>{duel.prize_pool} монет</div>

                <div>Условие:</div>
                <div>
                  {duel.condition_value} {
                    duel.condition_type === 'tasks' ? 'заданий' : 
                    duel.condition_type === 'stars' ? 'звезд' : 'дней'
                  }
                </div>

                {duel.starts_at && (
                  <>
                    <div>Дата начала:</div>
                    <div>{new Date(duel.starts_at).toLocaleDateString()}</div>
                  </>
                )}

                <div>Создатель:</div>
                <div>{duel.challenger_username || duel.challenger_id}</div>

                {duel.rating && (
                  <>
                    <div>Рейтинг дуэли:</div>
                    <div>{duel.rating} очков</div>
                  </>
                )}
              </div>
            </div>

            {/* Участники */}
            <div>
              <h3 className="text-sm font-semibold mb-2">Участники</h3>
              {duel.type === 'individual' ? (
                <div className="space-y-2 max-h-[200px] overflow-y-auto">
                  {duel.participants && duel.participants.length > 0 ? (
                    duel.participants.map((participantId: string, index: number) => (
                      <div key={index} className="flex justify-between items-center text-sm bg-secondary/10 p-2 rounded">
                        <div className="flex items-center gap-2">
                          {(duel.participant_usernames && duel.participant_usernames[participantId]) || 
                           participantId}
                           {duel.participant_premium && duel.participant_premium[participantId] && (
                            <>
                              <Crown className="h-4 w-4 text-yellow-500" />
                              <span className="text-xs text-yellow-500">Premium</span>
                            </>
                          )}
                          {participantId === duel.challenger_id && ' (Создатель)'}
                        </div>
                        <div className="flex flex-col items-end">
                          <div className="flex items-center">
                            <div className="mr-2">
                              {duel.participant_progress && duel.participant_progress[participantId] || 0}
                              {duel.condition_value ? ` / ${duel.condition_value}` : ''}
                            </div>
                            <Award className="h-4 w-4" />
                          </div>
                          {duel.starts_at && duel.condition_value && duel.participant_progress && duel.participant_progress[participantId] > 0 && (
                            <div className="text-xs text-muted-foreground mt-1">
                              {calculateEstimatedCompletionDate(
                                new Date(duel.starts_at), 
                                duel.participant_progress[participantId],
                                duel.condition_value
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-muted-foreground text-sm">Нет участников</div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h4 className="text-xs font-medium mb-1">Команда A</h4>
                    <div className="space-y-1 max-h-[100px] overflow-y-auto">
                      {duel.team_a && duel.team_a.length > 0 ? (
                        duel.team_a.map((memberId: string, index: number) => (
                          <div key={index} className="flex justify-between items-center text-sm bg-secondary/10 p-2 rounded">
                            <div className="flex items-center gap-2">
                              {(duel.participant_usernames && duel.participant_usernames[memberId]) || 
                               memberId}
                              {duel.participant_premium && duel.participant_premium[memberId] && (
                                <>
                                  <Crown className="h-4 w-4 text-yellow-500" />
                                  <span className="text-xs text-yellow-500">Premium</span>
                                </>
                              )}
                              {memberId === duel.challenger_id && ' (Создатель)'}
                            </div>
                            <div className="flex flex-col items-end">
                              <div className="flex items-center">
                                <div className="mr-2">
                                  {duel.participant_progress && duel.participant_progress[memberId] || 0}
                                  {duel.condition_value ? ` / ${duel.condition_value}` : ''}
                                </div>
                                <Award className="h-4 w-4" />
                              </div>
                              {duel.starts_at && duel.condition_value && duel.participant_progress && duel.participant_progress[memberId] > 0 && (
                                <div className="text-xs text-muted-foreground mt-1">
                                  {calculateEstimatedCompletionDate(
                                    new Date(duel.starts_at), 
                                    duel.participant_progress[memberId],
                                    duel.condition_value
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-muted-foreground text-sm">Нет участников</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-medium mb-1">Команда B</h4>
                    <div className="space-y-1 max-h-[100px] overflow-y-auto">
                      {duel.team_b && duel.team_b.length > 0 ? (
                        duel.team_b.map((memberId: string, index: number) => (
                          <div key={index} className="flex justify-between items-center text-sm bg-secondary/10 p-2 rounded">
                            <div className="flex items-center gap-2">
                              {(duel.participant_usernames && duel.participant_usernames[memberId]) || 
                               memberId}
                              {duel.participant_premium && duel.participant_premium[memberId] && (
                                <>
                                  <Crown className="h-4 w-4 text-yellow-500" />
                                  <span className="text-xs text-yellow-500">Premium</span>
                                </>
                              )}
                              {memberId === duel.challenger_id && ' (Создатель)'}
                            </div>
                            <div className="flex flex-col items-end">
                              <div className="flex items-center">
                                <div className="mr-2">
                                  {duel.participant_progress && duel.participant_progress[memberId] || 0}
                                  {duel.condition_value ? ` / ${duel.condition_value}` : ''}
                                </div>
                                <Award className="h-4 w-4" />
                              </div>
                              {duel.starts_at && duel.condition_value && duel.participant_progress && duel.participant_progress[memberId] > 0 && (
                                <div className="text-xs text-muted-foreground mt-1">
                                  {calculateEstimatedCompletionDate(
                                    new Date(duel.starts_at), 
                                    duel.participant_progress[memberId],
                                    duel.condition_value
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="text-muted-foreground text-sm">Нет участников</div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// Основной компонент модального окна дуэлей
export default function DuelsModal({ isOpen, onClose }: DuelsModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State
  const [activeTab, setActiveTab] = useState('all_active'); // Changed default tab
  const [isAddDuelModalOpen, setIsAddDuelModalOpen] = useState(false);
  const [activeDuelsFilter, setActiveDuelsFilter] = useState<string>('all'); // Фильтр для активных дуэлей: all, created, participating, completed
  const [showFilters, setShowFilters] = useState(false);

  // Получаем пользователя из контекста
  const { user } = useUser();

  // Загрузка созданных пользователем дуэлей
  const { data: myDuels = [] } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels'] : ['/api/nodata'],
    enabled: isOpen && !!user,
  });

  // Загрузка активных дуэлей пользователя
  const { data: activeDuels = [] } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels', 'active'] : ['/api/nodata'],
    enabled: isOpen && !!user,
  });


  // Загрузка всех публичных дуэлей
  const { data: publicDuels = [] } = useQuery({
    queryKey: ['/api/duels/public'],
    enabled: isOpen,
  });

  // Загрузка всех активных дуэлей
  const { data: allActiveDuels = [] } = useQuery({
    queryKey: ['/api/duels/active'],
    enabled: isOpen && activeTab === 'all_active',
  });

  // Загрузка всех не удалённых дуэлей
  const { data: allDuels = [] } = useQuery({
    queryKey: ['/api/duels/notdeleted'],
    enabled: isOpen && activeTab === 'all_active',
  });

  // Загрузка игровых уровней
  const { data: gameLevels = [] } = useQuery<any[]>({
    queryKey: ['/api/game-levels'],
    enabled: isOpen,
  });

  // Мутация для удаления дуэли
  const deleteDuelMutation = useMutation({
    mutationFn: async (duelId: number) => {
      return apiRequest(`/api/duels/${duelId}`, "DELETE", { userId: user?.telegram_id });
    },
    onSuccess: () => {
      // После успешного удаления дуэли обновляем список дуэлей
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'duels'] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/active`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/completed`] });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/duels/public'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/notdeleted'] });

      toast({
        title: 'Дуэль удалена',
        description: 'Дуэль успешно удалена.',
      });
    },
    onError: (error) => {
      console.error('Error deleting duel:', error);
      toast({
        title: 'Ошибка',
        description: 'Не удалось удалить дуэль. Пожалуйста, попробуйте еще раз.',
        variant: 'destructive',
      });
    }
  });

  // Мутация для присоединения к дуэли
  const joinDuelMutation = useMutation({
    mutationFn: async ({ duelId, team }: { duelId: number; team?: string }) => {
      return apiRequest('/api/duels/' + duelId + '/join', "POST", { 
        userId: user?.telegram_id,
        team: team === 'A' ? 'team_a' : team === 'B' ? 'team_b' : undefined
      });
    },
    onSuccess: () => {
      // После успешного присоединения к дуэли обновляем список дуэлей и информацию пользователя
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'duels'] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/active`] });
        queryClient.invalidateQueries({ queryKey: [`/api/users/${user?.telegram_id}/duels/completed`] });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/duels/public'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/notdeleted'] });

      toast({
        title: 'Присоединение к дуэли',
        description: 'Вы успешно присоединились к дуэли!',
      });
    },
    onError: (error) => {
      console.error('Error joining duel:', error);
      toast({
        title: 'Ошибка',
        description: 'Не удалось присоединиться к дуэли. Пожалуйста, попробуйте еще раз.',
        variant: 'destructive',
      });
    }
  });

  // Мутация для завершения дуэли
  const completeDuelMutation = useMutation({
    mutationFn: async ({ duelId, winnerId, winningTeam }: { duelId: number; winnerId?: string; winningTeam?: string }) => {
      return apiRequest('/api/duels/' + duelId + '/complete', "POST", { winnerId, winningTeam });
    },
    onSuccess: () => {
      // После успешного завершения дуэли обновляем список дуэлей и информацию пользователя
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'duels'] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id] });
      }
      queryClient.invalidateQueries({ queryKey: ['/api/duels/public'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/duels/notdeleted'] });

      toast({
        title: 'Дуэль завершена',
        description: 'Дуэль успешно завершена! Награды распределены.',
      });
    },
    onError: (error) => {
      console.error('Error completing duel:', error);
      toast({
        title: 'Ошибка',
        description: 'Не удалось завершить дуэль. Пожалуйста, попробуйте еще раз.',
        variant: 'destructive',
      });
    }
  });

  // Фильтрация дуэлей согласно выбранному фильтру
  let filteredDuels = Array.isArray(allDuels) ? [...allDuels] : [];

  // Фильтрация дуэлей в соответствии с выбранным фильтром
  if (activeDuelsFilter === 'created') {
    // Отображаем только дуэли, созданные пользователем
    filteredDuels = filteredDuels.filter(duel =>
      duel.challenger_id === user?.telegram_id
    );
  } else if (activeDuelsFilter === 'participating') {
    // Отображаем дуэли, в которых пользователь участник или создатель
    filteredDuels = filteredDuels.filter(duel =>
      (duel.participants && duel.participants.includes(user?.telegram_id)) ||
      duel.challenger_id === user?.telegram_id
    );
  } else if (activeDuelsFilter === 'completed') {
    // Отображаем только завершенные дуэли пользователя
    filteredDuels = filteredDuels.filter(duel =>
      duel.status === 'completed' && 
      ((duel.participants && duel.participants.includes(user?.telegram_id)) || 
      duel.challenger_id === user?.telegram_id)
    );
  } else if (activeDuelsFilter === 'active') {
    // Отображаем только доступные для вступления
    filteredDuels = filteredDuels.filter(duel =>
        duel.status === 'open' && duel.required_level <= user.level && duel.challenger_id !== user?.telegram_id &&
        (!duel.participants || !duel.participants.includes(user?.telegram_id)) &&
        (!duel.team_a || !duel.team_a.includes(user?.telegram_id)) && (!duel.team_b || !duel.team_b.includes(user?.telegram_id)) && ((duel.type === 'individual' && duel.participants.length < 5) || (duel.type !== 'individual' && duel.team_a.length < 10 || duel.team_b.length < 10))
    );
  }

  // Сортируем активные дуэли по дате создания (новые сверху)
  filteredDuels.sort((a, b) =>
    new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const handleDeleteDuel = (duelId: number) => {
    deleteDuelMutation.mutate(duelId);
  };

  const handleJoinDuel = (duelId: number, team?: string) => {
    // Находим дуэль в списке
    const myDuelsArray = Array.isArray(myDuels) ? myDuels : [];
    const publicDuelsArray = Array.isArray(publicDuels) ? publicDuels : [];
    const duel = [...myDuelsArray, ...publicDuelsArray].find((d: any) => d.id === duelId);

    // Проверяем, достаточно ли у пользователя монет для участия
    if (duel && duel.stake && duel.stake > (user?.coins || 0)) {
      toast({
        title: 'Недостаточно монет',
        description: `Требуется: ${duel.stake}, ваш баланс: ${user?.coins || 0}`,
        variant: 'destructive',
      });
      return;
    }

    joinDuelMutation.mutate({ duelId, team });
  };

  const handleCompleteDuel = (duelId: number, winnerId?: string, winningTeam?: string) => {
    completeDuelMutation.mutate({ duelId, winnerId, winningTeam });
  };

  const resetFilters = () => {
    setActiveDuelsFilter('all');
  };

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-[800px] w-[95vw] min-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Дуэли</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
            <div className="w-full">
              <div className="w-full">
              <div className="flex items-center justify-end mb-4 gap-2">
                <Button 
                  variant="outline"
                  onClick={() => setShowFilters(!showFilters)}
                  className="gap-2"
                >
                  <Filter className="h-4 w-4" />
                  Фильтр
                </Button>
                {activeDuelsFilter !== 'all' && (
                  <Button 
                    variant="ghost"
                    onClick={resetFilters}
                    className="gap-2"
                  >
                    <RefreshCw className="h-4 w-4" />
                    Сбросить
                  </Button>
                )}
              </div>

              {showFilters && (
                <div className="mb-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {activeTab === 'all_active' && (
                      <div>
                        <Label htmlFor="active-duels-filter">Тип дуэлей</Label>
                        <Select
                          value={activeDuelsFilter}
                          onValueChange={(value) => setActiveDuelsFilter(value)}
                        >
                          <SelectTrigger id="active-duels-filter">
                            <SelectValue placeholder="Все дуэли" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="all">Все дуэли</SelectItem>
                            <SelectItem value="active">Доступные для принятия</SelectItem>
                            <SelectItem value="created">Созданные мной</SelectItem>
                            <SelectItem value="participating">Участвую</SelectItem>
                            <SelectItem value="completed">Законченные мной</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    )}


                  </div>
                </div>
              )}

                {/* Duels List */}
                <div className={showFilters ? "h-[calc(100vh-350px)]" : "h-[calc(100vh-250px)]"}>
                  {!Array.isArray(filteredDuels) || filteredDuels.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8">
                      <p className="text-muted-foreground mb-4">
                        {activeDuelsFilter === 'all' 
                          ? 'Нет активных дуэлей' 
                          : activeDuelsFilter === 'created' 
                            ? 'Вы не создавали дуэлей' 
                            : activeDuelsFilter === 'participating' 
                              ? 'Вы не участвуете в дуэлях' 
                              : activeDuelsFilter === 'active'
                                        ? 'Нет дуэлей, доступных для принятия'
                                        : 'У вас нет завершенных дуэлей'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4 h-full overflow-y-auto pr-2 pb-2">
                      {filteredDuels.map((duel: any) => (
                        <DuelCard
                          key={duel.id}
                          duel={duel}
                          user={user}
                          onDelete={handleDeleteDuel}
                          onJoin={handleJoinDuel}
                          onComplete={handleCompleteDuel}
                        />
                      ))}
                    </div>
                  )}
                </div>

              </div>
            </div>
          </div>


        </DialogContent>
      </Dialog>

      {/* Модальное окно создания дуэли */}
      <AddDuelModal 
        isOpen={isAddDuelModalOpen} 
        onClose={() => setIsAddDuelModalOpen(false)} 
      />
    </>
  );
}