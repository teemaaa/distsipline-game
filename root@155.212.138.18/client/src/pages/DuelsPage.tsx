import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Swords, Plus, Medal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import AddDuelModal from '@/components/duels/AddDuelModal';
import DuelsModal from '@/components/duels/DuelsModal';
import RatingsModal from '@/components/ratings/RatingsModal';
import { useUser } from '@/contexts/UserContext';
import {Alert} from "@/components/ui/alert.tsx";

export default function DuelsPage() {
  const [isAddDuelModalOpen, setIsAddDuelModalOpen] = useState(false);
  const [isDuelsModalOpen, setIsDuelsModalOpen] = useState(false);
  const [isRatingsModalOpen, setIsRatingsModalOpen] = useState(false);

  // Получаем пользователя из контекста
  const { user } = useUser();

  // Загружаем дуэли пользователя
  const { data: myDuels = [], refetch: refetchMyDuels } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels'] : ['/api/nodata'],
    enabled: !!user,
    refetchInterval: 30000, // Обновляем каждые 30 секунд
  });

  // Загружаем активные дуэли пользователя
  const { data: activeDuels = [], refetch: refetchActiveDuels } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels', 'active'] : ['/api/nodata'],
    enabled: !!user,
    refetchInterval: 30000, // Обновляем каждые 30 секунд
  });

  // Получение текущих статистик по дуэлям
  const totalDuels = Array.isArray(myDuels) ? myDuels.length : 0;
  const activeDuelsCount = Array.isArray(activeDuels) ? activeDuels.length : 0;
  const completedDuels = Array.isArray(myDuels) ? myDuels.filter((duel: any) => duel.status === 'completed').length : 0;
  const wonDuels = Array.isArray(myDuels) ? myDuels.filter((duel: any) => 
    duel.status === 'completed' && 
    user && (
      duel.winner_id === user.telegram_id || 
      (duel.winning_team === 'team_a' && Array.isArray(duel.team_a) && duel.team_a.includes(user.telegram_id)) ||
      (duel.winning_team === 'team_b' && Array.isArray(duel.team_b) && duel.team_b.includes(user.telegram_id))
    )
  ).length : 0;

  // Вычисляем рейтинг побед
  const winRate = totalDuels > 0 ? Math.round((wonDuels / completedDuels) * 100) : 0;

    // преимущества организатора и участника
    const creatorBenefits = [
        '20% от всего призового фонда дуэли даже в случае проигрыша',
        'Контроль над правилами и настройками дуэли',
    ];

    const participantBenefits = [
        'Участие без затрат на организацию',
        'Выбор команды в командных дуэлях'
    ];

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold flex items-center mb-2">
            <Swords className="mr-2 h-8 w-8" />
            Дуэли
          </h1>
          <p className="text-muted-foreground">
            Вступите в дуэль из списка дуэлей других игроков, или создайте собственную
          </p>
        </div>
          {user.level > 0 ? (<>
              <div className="mt-4 md:mt-0 flex flex-wrap gap-2">
                  <Button onClick={() => setIsDuelsModalOpen(true)}>
                      <Swords className="mr-2 h-4 w-4"/>
                      Список дуэлей
                  </Button>
                  <Button onClick={() => setIsRatingsModalOpen(true)} variant="secondary">
                      <Medal className="mr-2 h-4 w-4"/>
                      Рейтинги
                  </Button>
              </div>
              <Button className="mt-3" style={{width:"100%"}} onClick={() => setIsAddDuelModalOpen(true)}>
                  <Plus className="mr-2 h-4 w-4"/>
                  Создать дуэль
              </Button></>
              ) : <Alert className="mt-3" variant="destructive">
              Дуэли станут вам доступны после покупки полной версии игры
          </Alert>
          }
      </div>

      {/* Секция с преимуществами дуэлей */}
        <div className="mb-8">
            <h2 className="text-2xl font-semibold mb-4">О системе дуэлей</h2>
            <div className="mt-4">
                <Card className="mb-4">
                    <CardContent className="pt-4">
                        <div className="grid md:grid-cols-2 gap-4 text-sm">
                            <div>
                                <h3 className="font-medium mb-1">Преимущества создания дуэлей:</h3>
                                <ul className="list-disc list-inside text-muted-foreground text-xs space-y-1">
                                    {creatorBenefits.map((benefit, index) => (
                                        <li key={`creator-${index}`}>{benefit}</li>
                                    ))}
                                </ul>
                            </div>
                            <div>
                                <h3 className="font-medium mb-1">Преимущества принятия дуэлей:</h3>
                                <ul className="list-disc list-inside text-muted-foreground text-xs space-y-1">
                                    {participantBenefits.map((benefit, index) => (
                                        <li key={`participant-${index}`}>{benefit}</li>
                                    ))}
                                </ul>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
                <FeatureCard
                    title="Индивидуальные дуэли"
                    description="Соревнуйтесь с другими игроками. Победитель - тот, кто раньше других выполнит серию задач индивидуального челленжа. Победитель забирает весь призовой фонд."
                />
                <FeatureCard
                    title="Командные дуэли"
                    description="Объединяйтесь в команды и соревнуйтесь в групповых челленджах. Победившая команда делит призовой фонд между участниками."
                />
                <FeatureCard
                    title="Рейтинги и сезоны"
                    description="Участвуйте в сезонных рейтингах, повышайте свой ранг и зарабатывайте уникальные достижения за победы в дуэлях."
                />
            </div>
        </div>


        {/* Модальные окна */}
        <AddDuelModal
            isOpen={isAddDuelModalOpen}
            onClose={() => setIsAddDuelModalOpen(false)}
        />
        <DuelsModal
            isOpen={isDuelsModalOpen}
            onClose={() => setIsDuelsModalOpen(false)}
        />
        <RatingsModal
            isOpen={isRatingsModalOpen}
            onClose={() => setIsRatingsModalOpen(false)}
        />
    </div>
  );
}

interface StatCardProps {
    title: string;
    value: number | string;
    description: string;
}

function StatCard({title, value, description}: StatCardProps) {
    return (
        <Card>
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="text-2xl font-bold">{value}</div>
                <p className="text-xs text-muted-foreground mt-1">{description}</p>
            </CardContent>
        </Card>
    );
}

interface FeatureCardProps {
    title: string;
    description: string;
}

function FeatureCard({title, description}: FeatureCardProps) {
    return (
        <Card>
            <CardHeader style={{paddingBottom: "10px"}}>
                <CardTitle className="text-lg">{title}</CardTitle>
            </CardHeader>
            <CardContent>
                <CardDescription>{description}</CardDescription>
            </CardContent>
        </Card>
    );
}