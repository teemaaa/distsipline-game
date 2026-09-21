import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useUser } from '@/contexts/UserContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { DUEL_TYPE } from '@/utils/constants';
import LoadingSpinner from '@/components/ui/loading-spinner';

export default function AllDuelsPage() {
  const [activeTab, setActiveTab] = useState('all');
  const [filterLevel, setFilterLevel] = useState<number | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);

  const { user } = useUser();

  // Load all necessary data
  const { data: publicDuels = [], isLoading: isLoadingPublic } = useQuery({
    queryKey: ['/api/duels/public'],
    enabled: activeTab === 'all',
  });

  const { data: myDuels = [], isLoading: isLoadingMy } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels'] : ['/api/nodata'],
    enabled: !!user && activeTab === 'my',
  });

  const { data: activeDuels = [], isLoading: isLoadingActive } = useQuery({
    queryKey: user ? ['/api/users', user.telegram_id, 'duels', 'active'] : ['/api/nodata'],
    enabled: !!user && activeTab === 'active',
  });

  const { data: gameLevels = [] } = useQuery({
    queryKey: ['/api/game-levels'],
  });

  // Filter duels based on selected filters
  const getFilteredDuels = () => {
    let duels = [];

    switch (activeTab) {
      case 'active':
        duels = Array.isArray(activeDuels) ? activeDuels.filter(duel => duel.status !== 'deleted') : [];
        break;
      default:
        duels = Array.isArray(publicDuels) ? publicDuels.filter(duel => duel.status !== 'deleted') : [];
    }

    // Применяем дополнительные фильтры
    return duels.filter((duel: any) => {
      if (filterLevel && duel.required_level !== filterLevel) return false;
      if (filterType && duel.type !== filterType) return false;
      return true;
    });
  };

  const filteredDuels = getFilteredDuels();

  const isLoading = isLoadingPublic || isLoadingMy || isLoadingActive;

  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-2xl font-bold mb-6">Все дуэли</h1>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="all">Все дуэли</TabsTrigger>
          <TabsTrigger value="active">Мои активные</TabsTrigger>
        </TabsList>

        {/* Filters */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Фильтры</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="level-filter" className="text-xs">Уровень</Label>
                <Select
                  value={filterLevel === null ? '' : String(filterLevel)}
                  onValueChange={(value) => setFilterLevel(value ? parseInt(value) : null)}
                >
                  <SelectTrigger id="level-filter">
                    <SelectValue placeholder="Все уровни" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Все уровни</SelectItem>
                    {gameLevels.map((level: any) => (
                      <SelectItem key={level.id} value={String(level.level)}>
                        {level.level} - {level.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="type-filter" className="text-xs">Тип дуэли</Label>
                <Select
                  value={filterType || ''}
                  onValueChange={(value) => setFilterType(value || null)}
                >
                  <SelectTrigger id="type-filter">
                    <SelectValue placeholder="Все типы" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">Все типы</SelectItem>
                    <SelectItem value={DUEL_TYPE.INDIVIDUAL}>Индивидуальная</SelectItem>
                    <SelectItem value={DUEL_TYPE.TEAM}>Командная</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Duels list */}
        {isLoading ? (
          <div className="flex justify-center py-8">
            <LoadingSpinner size="large" />
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredDuels.map((duel: any) => (
              <Card key={duel.id}>
                <CardHeader>
                  <CardTitle>{duel.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-gray-600 mb-2">{duel.description}</p>
                  <div className="flex flex-wrap gap-2">
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                      Уровень: {duel.required_level}
                    </span>
                    <span className="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded">
                      {duel.type === DUEL_TYPE.INDIVIDUAL ? 'Индивидуальная' : 'Командная'}
                    </span>
                    <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded">
                      Ставка: {duel.stake} монет
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Tabs>
    </div>
  );
}