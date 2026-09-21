import {useEffect, useState} from 'react';
import { X, Calendar, Coins, Award, CheckCircle } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { User } from '@shared/schema';
import {newDate} from "react-datepicker/dist/date_utils";
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from "@/components/ui/select.tsx";

// Константы для дуэлей
const DUEL_TYPE = {
  INDIVIDUAL: 'individual',
  TEAM: 'team',
};

const MAX_INDIVIDUAL_DUEL_PARTICIPANTS = 5;
const MAX_TEAM_DUEL_PARTICIPANTS = 20;

interface AddDuelModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AddDuelModal({ isOpen, onClose }: AddDuelModalProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State для формы
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'individual' | 'team'>('individual');
  const [endsAt, setEndsAt] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [stake, setStake] = useState<number | undefined>(undefined);
  const [requiredLevel, setRequiredLevel] = useState<number>(1);
  const [conditionType, setConditionType] = useState<'tasks'>('tasks');
  const [conditionValue, setConditionValue] = useState<number | undefined>(undefined);
  const [error, setError] = useState('');
  const [isPublic, setIsPublic] = useState(true);

  // Получаем пользователя из контекста
  const { user } = useUser();

  useEffect(() => {
    if (type !== "individual" && +user.level > 1 && requiredLevel < 2) {
      setRequiredLevel(2);
    }
  }, [type]);

  useEffect(() => {
    const today = new Date();
    const offset = today.getTimezoneOffset() * 60 * 1000;
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    tomorrow.setHours(0,0,0,0);
    if (startsAt !== '' && new Date(startsAt).getTime() < tomorrow.getTime()) {
      setStartsAt(new Date(tomorrow.getTime() - offset ).toISOString().split('T')[0]);
      return;
    }
    if (startsAt !== '' && endsAt !== '') {
      if (new Date(startsAt).getTime() >= new Date(endsAt).getTime()) {
        setEndsAt(new Date(new Date(startsAt).getTime() + 1000 * 60 * 60 * 24).toISOString().split('T')[0]);
      } else {
        const differenceInMilliseconds = new Date(endsAt).getTime() - new Date(startsAt).getTime();
        console.log(differenceInMilliseconds, Math.floor(differenceInMilliseconds / (1000 * 60 * 60 * 24)))
        setConditionValue(Math.floor(differenceInMilliseconds / (1000 * 60 * 60 * 24)) + 1);
      }
    }
  }, [endsAt, startsAt]);

  // Загрузка списка друзей (упрощенно, в реальном приложении нужно будет реализовать загрузку друзей)
  const { data: friends = [] } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'friends'] : ['/api/nodata'],
    enabled: isOpen && !!user,
    initialData: [],
  });

  // Мутация для создания дуэли
  const createDuelMutation = useMutation({
    mutationFn: async (duelData: any) => {
      console.log('Отправка данных дуэли:', duelData);
      return apiRequest('/api/duels', 'POST', duelData);
    },
    onSuccess: () => {
      if (user) {
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'duels'] });
        queryClient.invalidateQueries({ queryKey: ['/api/users', user.telegram_id, 'duels', 'active'] });
        queryClient.invalidateQueries({ queryKey: ['/api/duels/notdeleted'] });
        queryClient.invalidateQueries({ queryKey: ['/api/duels/public'] });
      }

      toast({
        title: 'Дуэль создана',
        description: 'Дуэль успешно создана и готова к началу!',
      });

      // Сбрасываем форму и закрываем модальное окно
      resetForm();
      onClose();
    },
    onError: (error: any) => {
      console.error('Error creating duel:', error);
      setError(error.message || 'Ошибка при создании дуэли. Пожалуйста, попробуйте еще раз.');
    }
  });

  // Сброс формы
  const resetForm = () => {
    setTitle('');
    setDescription('');
    setType('individual');
    setEndsAt('');
    setStake(undefined);
    setRequiredLevel(1);
    setConditionType('tasks');
    setConditionValue(undefined);
    setError('');
    setIsPublic(true);
    setStartsAt('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!title.trim()) {
      setError('Введите название дуэли');
      return;
    }

    // Проверка наличия достаточного количества монет для ставки
    if (stake && stake > 0 && user && (user.coins || 0) < stake) {
      setError(`У вас недостаточно монет для ставки. Ваш баланс: ${user.coins || 0} монет`);
      return;
    }

    // Проверка уровня
    if (requiredLevel < 1 || requiredLevel > 10) {
      setError('Уровень должен быть от 1 до 10');
      return;
    }

    // Проверка даты
    if (startsAt === '' || endsAt === '') {
      setError('Должна быть указана дата начала и завершения дуэли');
      return;
    }

    try {
      if (!user) {
        setError('Пользователь не найден');
        return;
      }

      // Подготовка данных для создания дуэли
      const duelData = {
        title,
        description: description || null,
        type,
        required_level: requiredLevel,
        stake: stake || 0,
        is_public: isPublic,
        challenger_id: user.telegram_id,
        status: 'open',
        starts_at: startsAt,
        ends_at: endsAt,
        condition_type: conditionType, // исправление
        condition_value: conditionValue
      };

      // Отправляем запрос на создание дуэли
      createDuelMutation.mutate(duelData);
    } catch (error) {
      console.error('Error creating duel:', error);
      setError('Ошибка при создании дуэли. Пожалуйста, попробуйте еще раз.');
    }
  };

  const maxParticipants = type === 'individual'
    ? MAX_INDIVIDUAL_DUEL_PARTICIPANTS
    : MAX_TEAM_DUEL_PARTICIPANTS;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Создать дуэль</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="title">Название дуэли*</Label>
              <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Введите название дуэли"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="description">Описание</Label>
              <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Введите описание дуэли (необязательно)"
                  rows={3}
              />
            </div>

            <div className="grid gap-2">
              <Label>Тип дуэли</Label>
              <div className="flex gap-2">
                <Button
                    type="button"
                    variant={type === 'individual' ? 'default' : 'outline'}
                    onClick={() => setType('individual')}
                    className="flex-1"
                >
                  Индивидуальная
                </Button>
                <Button
                    type="button"
                    variant={type === 'team' ? 'default' : 'outline'}
                    onClick={() => setType('team')}
                    className="flex-1"
                >
                  Командная
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">
                {type === 'individual'
                    ? `Индивидуальная дуэль: от 2 до ${MAX_INDIVIDUAL_DUEL_PARTICIPANTS} участников`
                    : `Командная дуэль: до ${MAX_TEAM_DUEL_PARTICIPANTS} участников (2 команды)`
                }
              </p>
            </div>
            {(type !== 'individual' && +user.level === 1) ? <>
              <Alert variant="destructive" className="mb-4">
                <AlertDescription>Командные дуэли станут доступны после достижения уровня 2</AlertDescription>
              </Alert>
            </> : <>
              <div className="grid gap-2">
                <Label htmlFor="endsAt">Дата начала</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-400"/>
                  <Input
                      id="startsAt"
                      type="date"
                      value={startsAt}
                      onChange={(e) => setStartsAt(e.target.value)}
                      className="pl-10"
                  />
                </div>
              </div>
              {startsAt && <div className="grid gap-2">
                <Label htmlFor="endsAt">Дата завершения</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-3 h-4 w-4 text-gray-400"/>
                  <Input
                      id="endsAt"
                      type="date"
                      value={endsAt}
                      onChange={(e) => setEndsAt(e.target.value)}
                      className="pl-10"
                  />
                </div>
              </div>}

              {!!conditionValue && <div className="grid gap-2">
                <Label>Количество заданий для победы: {conditionValue}</Label>
                {/*<div className="relative">*/}
                {/*  <CheckCircle className="absolute left-3 top-3 h-4 w-4 text-gray-400"/>*/}
                {/*  <Input*/}
                {/*      type="number"*/}
                {/*      min="1"*/}
                {/*      max="100"*/}
                {/*      value={conditionValue === undefined ? '' : conditionValue}*/}
                {/*      onChange={(e) => {*/}
                {/*        const inputValue = e.target.value;*/}
                {/*        if (inputValue === '') {*/}
                {/*          setConditionValue(undefined);*/}
                {/*        } else {*/}
                {/*          const value = parseInt(inputValue);*/}
                {/*          if (!isNaN(value)) {*/}
                {/*            setConditionValue(Math.min(Math.max(1, value), 100));*/}
                {/*          }*/}
                {/*        }*/}
                {/*      }}*/}
                {/*      className="pl-10"*/}
                {/*      placeholder="Количество для выполнения условия"*/}
                {/*  />*/}
                {/*</div>*/}
                <p className="text-xs text-muted-foreground">
                  Победителем станет тот, кто первым выполнит из все, либо до завершения дуэли закончит больше заданий,
                  чем соперники.
                </p>
              </div>}

              <div className="grid gap-2">
                <Label htmlFor="stake">Ставка (монеты)</Label>
                <div className="relative">
                  <Coins className="absolute left-3 top-3 h-4 w-4 text-gray-400"/>
                  <Input
                      id="stake"
                      type="number"
                      min="0"
                      max={user?.coins || 0}
                      value={stake === undefined ? '' : stake}
                      onChange={(e) => {
                        const inputValue = e.target.value;
                        if (inputValue === '') {
                          setStake(undefined);
                        } else {
                          const value = parseInt(inputValue);
                          if (!isNaN(value)) {
                            const maxCoins = user?.coins || 0;
                            setStake(Math.min(Math.max(0, value), maxCoins));
                          }
                        }
                      }}
                      className="pl-10"
                      placeholder="Введите количество монет для ставки"
                  />
                </div>
                {/*<p className="text-sm text-muted-foreground mt-1">*/}
                {/*  Доступно монет: {user?.coins || 0}*/}
                {/*</p>*/}
                <p className="text-xs text-muted-foreground">
                  {stake && stake > 0
                      ? `Каждый участник должен внести ${stake} монет для участия. Победитель получит 80% призового фонда!`
                      : 'Дуэль без ставок'
                  }
                </p>
                {user?.coins !== undefined && (
                    <p className="text-xs text-muted-foreground">
                      Доступно монет: {user.coins}
                    </p>
                )}
              </div>

              <div className="grid gap-2">
                <Label htmlFor="requiredLevel">Требуемый уровень участников</Label>
                <p className="text-xs text-muted-foreground">Выберите минимальный уровень для участия</p>
                <div className="relative">
                  <Award className="absolute left-3 top-3 h-4 w-4 text-gray-400"/>
                  <Select
                      value={`${requiredLevel}`}
                      onValueChange={(value) => setRequiredLevel(value ? parseInt(value) : null)}
                  >
                    <SelectTrigger className="pl-10" id="level-filter">
                      <SelectValue placeholder="Уровень 1"/>
                    </SelectTrigger>
                    <SelectContent className="pl-10">
                      {[...Array(10)].map((e, i) => (
                          <SelectItem disabled={i + 1 > +user.level || (i === 0 && type !== "individual")} key={i} value={String(i + 1)}>
                            Уровень {i + 1}
                          </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {/*<Input*/}
                  {/*    id="requiredLevel"*/}
                  {/*    type="number"*/}
                  {/*    min="1"*/}
                  {/*    max={`${user.level}`}*/}
                  {/*    value={requiredLevel === undefined ? '' : requiredLevel}*/}
                  {/*    onChange={(e) => {*/}
                  {/*      const inputValue = e.target.value;*/}
                  {/*      if (inputValue === '') {*/}
                  {/*        setRequiredLevel(undefined);*/}
                  {/*      } else {*/}
                  {/*        const value = parseInt(inputValue);*/}
                  {/*        if (!isNaN(value)) {*/}
                  {/*          setRequiredLevel(Math.min(Math.max(1, value), user.level));*/}
                  {/*        }*/}
                  {/*      }*/}
                  {/*    }}*/}
                  {/*    className="pl-10"*/}
                  {/*    placeholder="Минимальный уровень для участия"*/}
                  {/*/>*/}
                </div>
                <p className="text-xs text-muted-foreground">
                  {requiredLevel > 0
                      && `Только игроки уровня ${requiredLevel} и выше смогут участвовать`
                  }
                </p>
              </div>


              <div style={{display: "none"}} className="flex items-center space-x-2">
                <Checkbox
                    id="public"
                    checked={isPublic}
                    onCheckedChange={(checked) => setIsPublic(!!checked)}
                />
                <Label htmlFor="public">Публичная дуэль (видна всем пользователям)</Label>
              </div>
            </>}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" disabled={createDuelMutation.isPending}>
              {createDuelMutation.isPending ? 'Создание...' : 'Создать'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}