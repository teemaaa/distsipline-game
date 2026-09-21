import {useState, useEffect, useRef} from 'react';
import {MapPin, Star, Lock, Check, Award, Coins, Banknote, CreditCard} from 'lucide-react';
import {useQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {apiRequest} from '@/lib/queryClient';
import {LEVEL_NAMES, LEVEL_TASKS_REQUIRED, LEVEL_POINTS, STARS_TO_COINS_RATE} from '@/utils/constants';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Progress} from '@/components/ui/progress';
import {useToast} from '@/hooks/use-toast';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {useUser} from '@/contexts/UserContext';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogFooter
} from '@/components/ui/dialog';
import {Task} from "@shared/schema.ts";

interface GameLevel {
    id: number;
    level: number;
    name: string;
    days_required: number;
    tasks_per_day: number;  // Количество задач, которые нужно выполнять в день
    points_reward: number;
    coins_cost: number;     // Стоимость покупки уровня в монетах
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

export default function GameMapPage() {
    const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
    const [showUpButton, setShowUpButton] = useState<boolean>(false);
    const {toast} = useToast();
    const queryClient = useQueryClient();
    const {user: currentUser} = useUser();
    const userId = currentUser?.telegram_id || '';

    // Запрос пользователя
    const { user } = useUser();

    useEffect(() => {
        setSelectedLevel(user?.level || 1);
    }, [user?.level])

    // Запрос задач пользователя
    const {data: userTasks = []} = useQuery({
        queryKey: ['/api/users', userId, 'tasks'],
        enabled: !!userId && !!user
    });

    const toggleShowUpButton = () => {
        if (document.querySelector("main").scrollTop > 500) { // Примерная высота, после кнопка Вверх становится видимой
            setShowUpButton(true);
        } else {
            setShowUpButton(false);
        }
    };

    // Запрос уровней игры
    const {data: gameLevels = []} = useQuery<GameLevel[]>({
        queryKey: ['/api/game-levels'],
        enabled: !!userId
    });

    // Запрос прогресса пользователя
    const {data: userProgress = [], refetch: refetchProgress} = useQuery<UserProgress[]>({
        queryKey: ['/api/users', userId, 'game-progress'],
        enabled: !!userId,
        staleTime: 0,
        refetchOnMount: true,
        // refetchInterval: 5000 // Обновляем каждые 5 секунд
    });

    // Мутация для обновления прогресса игрового уровня
    const updateProgressMutation = useMutation({
        mutationFn: (data: { levelId: number, completedTasksCount: number }) =>
            apiRequest(`/api/users/${userId}/game-progress/${data.levelId}`, 'POST',
                {progress_days: data.completedTasksCount}
            ),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: ['/api/users', userId, 'game-progress']});
        }
    });

    // Мутация для завершения уровня
    const completeLevelMutation = useMutation({
        mutationFn: (levelId: number) =>
            apiRequest(`/api/users/${userId}/game-progress/${levelId}/complete`, 'POST'),
        onSuccess: () => {
            toast({
                title: "Поздравляем!",
                description: "Вы успешно завершили уровень и получили монеты в награду!",
            });
            // Обновляем данные пользователя и прогресса
            queryClient.invalidateQueries({queryKey: ['/api/users', userId]});
            queryClient.invalidateQueries({queryKey: ['/api/users', userId, 'game-progress']});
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

    const targetRef = useRef(null);

    useEffect(() => {
        document.querySelector("main").addEventListener('scroll', toggleShowUpButton);
        return () => {
            document.querySelector("main").removeEventListener('scroll', toggleShowUpButton);
        };
    }, []);

    // Вычисляем количество выполненных задач и обновляем прогресс
    useEffect(() => {
        if (userTasks && Array.isArray(userTasks) && user?.level && currentLevelProgress) {
            // Считаем только задачи, выполненные пользователем
            const completedTasks = userTasks.filter(task => task.completedAt !== null);
            const tasksCount = completedTasks.length;
            setCompletedTasksCount(tasksCount);

            const currentLevelId = currentLevelProgress.levelId;
            const currentLevelNum = user.level;
            const requiredTasks = LEVEL_TASKS_REQUIRED[currentLevelNum - 1];

            console.log(`Текущий уровень: ${currentLevelNum}, Выполнено задач: ${tasksCount}/${requiredTasks}`);
            console.log(`Прогресс уровня: ${currentLevelProgress.progress_days}/${requiredTasks}`);

            // Обновляем прогресс только если количество задач не совпадает с текущим прогрессом
            // Это предотвращает лишние запросы к серверу
            if (tasksCount !== currentLevelProgress.progress_days) {
                console.log(`Обновляем прогресс уровня ${currentLevelNum}: ${tasksCount} задач`);
                updateProgressMutation.mutate({
                    levelId: currentLevelId,
                    completedTasksCount: tasksCount
                });
            }

            // Проверяем условия для завершения уровня:
            // 1. Достаточное количество выполненных задач
            // 2. Уровень еще не отмечен как завершенный
            if (tasksCount >= requiredTasks && !currentLevelProgress.completed) {
                console.log(`Завершаем уровень ${currentLevelNum}: ${tasksCount}/${requiredTasks} задач выполнено`);
                completeLevelMutation.mutate(currentLevelId);
            }
        }
    }, [userTasks, user?.level, currentLevelProgress, updateProgressMutation, completeLevelMutation]);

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
            queryClient.invalidateQueries({queryKey: ['/api/users', userId]});
            queryClient.invalidateQueries({queryKey: ['/api/users', userId, 'game-progress']});
        },
        onError: () => {
            toast({
                title: "Ошибка",
                description: "Не удалось конвертировать звезды",
                variant: "destructive"
            });
        }
    });

    // Получаем информацию о выбранном уровне из базы данных
    const selectedLevelDetails = selectedLevel
        ? gameLevels.find(level => level.level === selectedLevel)
        : null;

    // Получаем прогресс для выбранного уровня
    const selectedLevelProgress = selectedLevel
        ? userProgress.find(progress => progress.level.level === selectedLevel)
        : null;

    // Информация для отображения детального вида уровня
    const levelDetails = selectedLevelDetails
        ? {
            id: selectedLevelDetails.id,
            level: selectedLevelDetails.level,
            name: selectedLevelDetails.name,
            daysRequired: selectedLevelDetails.days_required,
            tasksPerDay: selectedLevelDetails.tasks_per_day,
            points: selectedLevelDetails.points_reward,
            coinsCost: selectedLevelDetails.coins_cost,
            isUnlocked: selectedLevelDetails.level <= currentLevel,
            isCompleted: completedLevels.includes(selectedLevelDetails.level),
            progress: selectedLevelProgress?.progress_days || 0
        }
        : null;

    // Функция для конвертации звезд в монеты
    const handleConvertStars = () => {
        if (!user || ((user as any).earned_points || 0) < STARS_TO_COINS_RATE) {
            toast({
                title: "Недостаточно звезд",
                description: `Требуется минимум ${STARS_TO_COINS_RATE} звезд для конвертации`,
                variant: "destructive"
            });
            return;
        }

        convertStarsMutation.mutate(STARS_TO_COINS_RATE);
    };

    const getWeeksWord = (n: number) => {
        if (n >= 10 && n <= 19) return "недель"
        if (n % 10 === 1) return "неделя";
        if (n % 10 >= 2 && n % 10 <= 4) return "недели";
        return "недель"
    }

    const getDaysWord = (n: number) => {
        if (n >= 10 && n <= 19) return "дней"
        if (n % 10 === 1) return "день";
        if (n % 10 >= 2 && n % 10 <= 4) return "дня";
        return "дней"
    }

    const getTasksWord = (n: number) => {
        if (n >= 10 && n <= 19) return "задач"
        if (n % 10 === 1) return "задаче";
        if (n % 10 >= 2 && n % 10 <= 4) return "задачи";
        return "задач"
    }

    return (
        <div className="container max-w-6xl mx-auto py-6">
            {showUpButton && <Button style={{borderRadius: "50%", width: "2.5rem", height: "2.5rem"}}
                                     className={"absolute right-4 bottom-4"}
                                     onClick={() => {
                                         document.querySelector("main").scrollTo({
                                             top: 0,
                                             behavior: 'smooth'
                                         });
                                     }}
            >
              <svg width="30px" height="24px" viewBox="0 0 24 24" version="1.1" xmlns="http://www.w3.org/2000/svg"
                   xmlnsXlink="http://www.w3.org/1999/xlink">
                <title>Iconly/Two-tone/Arrow - Up 2</title>
                <g id="Iconly/Two-tone/Arrow---Up-2" stroke="none" strokeWidth="1" fill="none" fillRule="evenodd"
                   strokeLinecap="round" strokeLinejoin="round">
                  <g id="Arrow---Up-2"
                     transform="translate(12.000000, 12.000000) rotate(-180.000000) translate(-12.000000, -12.000000) translate(5.000000, 8.500000)"
                     stroke="#ffffff" strokeWidth="2">
                    <polyline id="Stroke-1" points="14 0 7 7 0 0"></polyline>
                  </g>
                </g>
              </svg>
            </Button>}
            <div className="flex flex-col gap-6">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-xl">Карта дисциплины</CardTitle>
                        <CardDescription>
                            Следите за своим прогрессом и получайте награды за поддержание ежедневной дисциплины
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="flex flex-col md:flex-row gap-6">
                            <div className="w-full md:w-1/2">
                                <div className="bg-blue-50 p-4 rounded-lg mb-6">
                                    <div className="flex items-center justify-between">
                                        <h3 className="font-medium text-blue-700">Ваш текущий уровень</h3>
                                        <Badge variant="secondary" className="bg-blue-500 text-white flex items-center">
                                            <Star className="h-4 w-4 mr-1"/>
                                            <span>Уровень&nbsp;{currentLevel}</span>
                                        </Badge>
                                    </div>
                                    <p className="mt-2 text-sm text-blue-600">
                                        {LEVEL_NAMES[currentLevel - 1]}
                                    </p>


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
                                                onClick={() => {
                                                    setSelectedLevel(levelNum);
                                                    if (targetRef.current) {
                                                        targetRef.current.scrollIntoView({
                                                            behavior: 'smooth', // Плавная прокрутка
                                                            block: 'start'     // Выравнивание по верху
                                                        });
                                                    }
                                                }}
                                                className={`p-3 rounded-lg border ${
                                                    selectedLevel === levelNum
                                                        ? 'border-blue-500 bg-blue-50'
                                                        : isCurrentLevel
                                                            ? 'border-purple-500 bg-purple-50'
                                                            : isCompleted
                                                                ? 'border-green-500 bg-green-50'
                                                                : isUnlocked
                                                                    ? 'border-gray-300 bg-white hover:bg-gray-50'
                                                                    : 'border-gray-200 bg-gray-100 hover:bg-gray-50'
                                                } cursor-pointer`}
                                            >
                                                <div className="flex items-center justify-between mb-2">
                          <span className={`text-sm font-medium ${
                              isCurrentLevel ? 'text-purple-700' : isCompleted ? 'text-green-700' : 'text-gray-700'
                          }`}>
                            Уровень {levelNum}
                          </span>
                                                    <div
                                                        className={`w-6 h-6 rounded-full flex items-center justify-center ${
                                                            isUnlocked
                                                                ? isCompleted
                                                                    ? 'bg-green-500 text-white'
                                                                    : isCurrentLevel
                                                                        ? 'bg-purple-500 text-white'
                                                                        : 'bg-blue-100 text-blue-500'
                                                                : 'bg-gray-200 text-gray-500'
                                                        }`}>
                                                        {isCompleted ? (
                                                            <Check className="h-4 w-4"/>
                                                        ) : isUnlocked ? (
                                                            <MapPin className="h-4 w-4"/>
                                                        ) : (
                                                            <Lock className="h-3 w-3"/>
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

                            <div className="w-full md:w-1/2 mt-6 md:mt-0" ref={targetRef}>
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
                                                        <Check className="h-4 w-4 mr-1"/>
                                                        <span>Завершен</span>
                                                    </>
                                                ) : levelDetails.isUnlocked ? (
                                                    <>
                                                        <MapPin className="h-4 w-4 mr-1"/>
                                                        <span>Доступен</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Lock className="h-4 w-4 mr-1"/>
                                                        <span>Заблокирован</span>
                                                    </>
                                                )}
                                            </Badge>
                                        </div>

                                        <h4 className="text-xl font-bold mb-6">{levelDetails.name}</h4>

                                        <div className="grid grid-cols-1 gap-4 mb-6">
                                            <div className="bg-gray-50 rounded-lg p-4 text-center">
                                                <p className="text-sm text-gray-500 mb-1">Награда</p>
                                                <p className="text-2xl font-bold text-gray-700">{levelDetails.points * 2} 🪙</p>
                                            </div>
                                        </div>

                                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
                                            <h4 className="font-medium text-blue-700 mb-2 flex items-center">
                                                <Award className="h-5 w-5 mr-2"/>
                                                Требования для достижения уровня
                                            </h4>
                                            <ul className="text-sm text-blue-700 space-y-2">
                                                <li className="flex items-start">
                                                    <div style={{marginTop: "0.5rem"}}
                                                         className="flex-shrink-0 w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                                                    <span>Длительность {Math.floor(levelDetails.daysRequired / 7)} {getWeeksWord(Math.floor(levelDetails.daysRequired / 7))} ({levelDetails.daysRequired}&nbsp;{getDaysWord(levelDetails.daysRequired)})</span>
                                                </li>
                                                <li className="flex items-start">
                                                    <div style={{marginTop: "0.5rem"}}
                                                         className="flex-shrink-0 w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                                                    <span>Выполняйте, ежедневно по {levelDetails.tasksPerDay} {getTasksWord(levelDetails.tasksPerDay)} в день</span>
                                                </li>
                                                <li className="flex items-start">
                                                    <div style={{marginTop: "0.5rem"}}
                                                         className="flex-shrink-0 w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                                                    <span>Пропуск одного дня обнуляет уровень{levelDetails.level > 1 ? '. Остаётесь на этом же уровне, но начинаете с 1го дня' : ''}</span>
                                                </li>
                                                <li className="flex items-start">
                                                    <div style={{marginTop: "0.5rem"}}
                                                         className="flex-shrink-0 w-1.5 h-1.5 bg-blue-500 rounded-full mr-2"></div>
                                                    <span>{levelDetails.level === 10 ? 'При прохождении уровня вы попадаете в закрытый элитный клуб "Бог дисциплины"' : 'При выполнении условий - автоматическое открытие следующего уровня'}</span>
                                                </li>
                                            </ul>
                                        </div>

                                        {/* Информация о завершении уровня */}
                                        {levelDetails.isCompleted && (
                                            <div className="mt-6">
                                                <div
                                                    className="w-full p-3 bg-green-50 border border-green-200 rounded-lg text-center">
                                                    <p className="text-green-700 flex items-center justify-center">
                                                        <Check className="w-5 h-5 mr-2"/>
                                                        Уровень успешно завершен!
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div
                                        className="bg-gray-50 border border-gray-200 rounded-lg p-6 flex flex-col items-center justify-center h-full">
                                        <MapPin className="h-12 w-12 text-gray-400 mb-4"/>
                                        <h3 className="text-gray-500 text-lg mb-2">Выберите уровень</h3>
                                        <p className="text-gray-400 text-center">
                                            Выберите уровень на карте, чтобы увидеть подробную информацию о нем и
                                            требования для всех уровней.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </CardContent>
                </Card>


            </div>
        </div>
    );
}