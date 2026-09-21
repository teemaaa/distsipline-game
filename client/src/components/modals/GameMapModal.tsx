import {useState, useEffect, useRef} from 'react';
import { X, MapPin, Star, Lock, Check, Award, Coins } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import { LEVEL_NAMES, LEVEL_DAYS_REQUIRED, LEVEL_POINTS, STARS_TO_COINS_RATE } from '@/utils/constants';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { useUser } from '@/contexts/UserContext';

interface GameMapModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GameLevel {
  id: number;
  level: number;
  name: string;
  description: string;
  days_required: number;
  points_reward: number;
  created_at: string;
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
}

export default function GameMapModal({ isOpen, onClose }: GameMapModalProps) {
  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: currentUser } = useUser();
  const userId = currentUser?.telegram_id || '';

  // Получаем данные пользователя из API
  const { data: user } = useQuery({ 
    queryKey: ['/api/users', userId],
    enabled: isOpen && !!userId
  });

  const targetRef = useRef(null);

  const scrollToTarget = () => {
    if (targetRef.current) {
      targetRef.current.scrollIntoView({
        //behavior: 'smooth', // Плавная прокрутка
        block: 'start'     // Выравнивание по верху
      });
    }
  };

  useEffect(() => {
    setSelectedLevel(user?.level || 1)
  }, [user?.level])

  useEffect(() => {
    scrollToTarget()
  }, [selectedLevel])

  // Запрос уровней игры
  const { data: gameLevels = [] } = useQuery<GameLevel[]>({ 
    queryKey: ['/api/game-levels'],
    enabled: isOpen
  });

  // Запрос прогресса пользователя
  const { data: userProgress = [] } = useQuery<UserProgress[]>({ 
    queryKey: ['/api/users', userId, 'game-progress'],
    enabled: isOpen && !!userId
  });

  // Мутация для конвертации звезд в монеты
  const convertStarsMutation = useMutation({
    mutationFn: (amount: number) => 
      apiRequest(`/api/users/${userId}/convert-stars`, 'POST', { 
        starsAmount: amount 
      }),
    onSuccess: () => {
      toast({
        title: "Успешно",
        description: "Звезды конвертированы в монеты",
      });
      // Обновляем данные пользователя и прогресса
      queryClient.invalidateQueries({ queryKey: ['/api/users', userId] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', userId, 'game-progress'] });
    },
    onError: () => {
      toast({
        title: "Ошибка",
        description: "Не удалось конвертировать звезды",
        variant: "destructive"
      });
    }
  });

  // Вычисление текущего уровня пользователя
  const currentLevel = user?.level || 1;

  // Вычисление завершенных уровней
  const completedLevels = userProgress
    .filter(progress => progress.completed)
    .map(progress => progress.level.level);

  // Получение прогресса для текущего уровня
  const currentLevelProgress = userProgress.find(
    progress => progress.level.level === currentLevel
  );

  // Получаем информацию о выбранном уровне из базы данных
  const selectedLevelDetails = selectedLevel 
    ? gameLevels.find(level => level.level === selectedLevel) 
    : null;

  // Получаем прогресс для выбранного уровня
  const selectedLevelProgress = selectedLevel 
    ? userProgress.find(progress => progress.level.level === selectedLevel)
    : null;

  const currentLevelData = currentLevel
      ? userProgress.find(progress => progress.level.level === currentLevel)
      : null;

  // Информация для отображения детального вида уровня
  const levelDetails = selectedLevelDetails 
    ? {
        id: selectedLevelDetails.id,
        level: selectedLevelDetails.level,
        name: selectedLevelDetails.name,
        description: selectedLevelDetails.description,
        daysRequired: selectedLevelDetails.days_required,
        points: selectedLevelDetails.points_reward,
        isUnlocked: selectedLevelDetails.level <= currentLevel,
        isCompleted: completedLevels.includes(selectedLevelDetails.level),
        progress: selectedLevelProgress?.progress_days || 0
      }
    : null;

  // Функция для конвертации звезд в монеты
  const handleConvertStars = () => {
    if (!user || (user.earned_points || 0) < STARS_TO_COINS_RATE) {
      toast({
        title: "Недостаточно звезд",
        description: `Требуется минимум ${STARS_TO_COINS_RATE} звезд для конвертации`,
        variant: "destructive"
      });
      return;
    }
    
    convertStarsMutation.mutate(STARS_TO_COINS_RATE);
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={() => onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Карта дисциплины</DialogTitle>
        </DialogHeader>
        
        <div className="py-4">
          <div className="flex flex-col md:flex-row gap-6">
            <div className="w-full md:w-1/2">
              <div className="bg-blue-50 p-4 rounded-lg mb-6">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium text-blue-700">Ваш текущий уровень</h3>
                  <Badge variant="secondary" className="bg-blue-500 text-white flex items-center">
                    <Star className="h-4 w-4 mr-1" />
                    <span>Уровень {currentLevel}</span>
                  </Badge>
                </div>
                <p className="mt-2 text-sm text-blue-600">
                  {LEVEL_NAMES[currentLevel - 1]}
                </p>
                
                <div className="mt-4 bg-white rounded-lg p-3 border border-blue-200">
                  <div className="flex justify-between text-sm text-gray-600 mb-2">
                    <span>Прогресс до следующего уровня:</span>
                    <span>
                      {user?.days_completed || 0}/{currentLevelData?.days_required || LEVEL_DAYS_REQUIRED[currentLevel - 1] || 'макс'} дней
                    </span>
                  </div>
                  <Progress
                    value={Math.min(100, ((user?.days_completed || 0) / 
                      (currentLevelData?.days_required || LEVEL_DAYS_REQUIRED[currentLevel - 1] || 1)) * 100)}
                    className="h-2"
                  />
                </div>
              </div>
              
              <h3 className="font-medium text-gray-700 mb-3">Карта уровней</h3>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {gameLevels.map(level => {
                  const levelNum = level.level;
                  const isUnlocked = levelNum <= currentLevel;
                  const isCurrentLevel = levelNum === currentLevel;
                  const isCompleted = completedLevels.includes(levelNum);
                  
                  return (
                    <button
                      key={level.id}
                      onClick={() => setSelectedLevel(levelNum)}
                      className={`p-3 rounded-lg border ${
                        selectedLevel === levelNum
                          ? 'border-blue-500 bg-blue-50'
                          : isCurrentLevel
                            ? 'border-purple-500 bg-purple-50'
                            : isCompleted
                              ? 'border-green-500 bg-green-50'
                              : isUnlocked
                                ? 'border-gray-300 bg-white hover:bg-gray-50'
                                : 'border-gray-200 bg-gray-100'
                      } ${!isUnlocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
                      disabled={!isUnlocked}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className={`text-sm font-medium ${
                          isCurrentLevel ? 'text-purple-700' : isCompleted ? 'text-green-700' : 'text-gray-700'
                        }`}>
                          Уровень {levelNum}
                        </span>
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                          isUnlocked 
                            ? isCompleted 
                              ? 'bg-green-500 text-white' 
                              : isCurrentLevel 
                                ? 'bg-purple-500 text-white' 
                                : 'bg-blue-100 text-blue-500'
                            : 'bg-gray-200 text-gray-500'
                        }`}>
                          {isCompleted ? (
                            <Check className="h-4 w-4" />
                          ) : isUnlocked ? (
                            <MapPin className="h-4 w-4" />
                          ) : (
                            <Lock className="h-3 w-3" />
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-left line-clamp-1 text-gray-600">
                        {level.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
            
            <div ref={targetRef} className="w-full md:w-1/2 mt-6 md:mt-0">
              {levelDetails ? (
                <div className="bg-white border rounded-lg p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-medium">Уровень {levelDetails.level}</h3>
                    <Badge variant={
                      levelDetails.isCompleted
                        ? "success"
                        : levelDetails.isUnlocked
                          ? "secondary"
                          : "outline"
                    }>
                      {levelDetails.isCompleted ? (
                        <>
                          <Check className="h-4 w-4 mr-1" />
                          <span>Завершен</span>
                        </>
                      ) : levelDetails.isUnlocked ? (
                        <>
                          <MapPin className="h-4 w-4 mr-1" />
                          <span>Доступен</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4 mr-1" />
                          <span>Заблокирован</span>
                        </>
                      )}
                    </Badge>
                  </div>
                  
                  <h4 className="text-xl font-bold mb-2">{levelDetails.name}</h4>
                  <p className="text-gray-600 mb-6">{levelDetails.description}</p>
                  
                  <div className="grid grid-cols-2 gap-4 mb-6">
                    <div className="bg-gray-50 rounded-lg p-4 text-center">
                      <p className="text-sm text-gray-500 mb-1">Необходимо дней</p>
                      <p className="text-2xl font-bold text-gray-700">{levelDetails.daysRequired}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-4 text-center">
                      <p className="text-sm text-gray-500 mb-1">Награда</p>
                      <p className="text-2xl font-bold text-gray-700">{levelDetails.points} <span className="text-yellow-500">⭐</span></p>
                    </div>
                  </div>

                  {/* Stars to Coins Conversion */}
                  <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center">
                        <Star className="h-5 w-5 text-yellow-500 mr-2" />
                        <h4 className="font-medium text-green-700">Конвертация звезд в монеты</h4>
                      </div>
                      <div className="text-sm text-green-600">Курс: {STARS_TO_COINS_RATE} ⭐ = {STARS_TO_COINS_RATE * 2} 🪙</div>
                    </div>
                    
                    <div className="flex items-center justify-between">
                      <div className="text-sm text-green-700">
                        Доступно звезд: {user?.earned_points || 0} ⭐
                      </div>
                      <Button
                        onClick={handleConvertStars}
                        disabled={(user?.earned_points || 0) < STARS_TO_COINS_RATE || convertStarsMutation.isPending}
                        variant={(user?.earned_points || 0) >= STARS_TO_COINS_RATE ? "default" : "outline"}
                        className={(user?.earned_points || 0) >= STARS_TO_COINS_RATE ? "bg-green-500" : ""}
                      >
                        {convertStarsMutation.isPending ? "Конвертирую..." : "Конвертировать"}
                      </Button>
                    </div>
                  </div>
                  
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="font-medium text-blue-700 mb-2 flex items-center">
                      <Award className="h-5 w-5 mr-2" />
                      Требования для достижения уровня
                    </h4>
                    <ul className="text-sm text-blue-700 space-y-2">
                      <li className="flex items-center">
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                        <span>Выполнять задачи ежедневно в течение 5 дней подряд</span>
                      </li>
                      <li className="flex items-center">
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                        <span>Создавать и выполнять минимум 1 задачу каждый день</span>
                      </li>
                      <li className="flex items-center">
                        <div className="w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                        <span>Не допускать пропусков дней (или использовать защиту от сброса)</span>
                      </li>
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 flex flex-col items-center justify-center h-full">
                  <MapPin className="h-12 w-12 text-gray-400 mb-4" />
                  <h3 className="text-gray-500 text-lg mb-2">Выберите уровень</h3>
                  <p className="text-gray-400 text-center">
                    Выберите уровень на карте слева, чтобы увидеть подробную информацию о нем.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
        
        <DialogFooter>
          <Button onClick={onClose}>Закрыть</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}