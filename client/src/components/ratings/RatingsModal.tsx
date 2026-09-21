import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Award, Medal, Users, Trophy } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { RatingSeason, UserRating, TeamRating } from '@/types';
import { useUser } from '@/contexts/UserContext';

interface RatingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function RatingsModal({ isOpen, onClose }: RatingsModalProps) {
  const [selectedTab, setSelectedTab] = useState<string>('individual');
  const { user } = useUser();
  
  // Получаем информацию о текущем сезоне
  const { data: currentSeason, isLoading: isLoadingSeason } = useQuery<RatingSeason>({
    queryKey: ['/api/ratings/seasons/current'],
    enabled: isOpen,
  });
  
  // Получаем топ рейтингов для индивидуальных пользователей
  const { data: userRatings = [], isLoading: isLoadingUserRatings } = useQuery<UserRating[]>({
    queryKey: ['/api/ratings/users', currentSeason?.id],
    enabled: isOpen && !!currentSeason,
  });
  
  // Получаем топ рейтингов для команд
  const { data: teamRatings = [], isLoading: isLoadingTeamRatings } = useQuery<TeamRating[]>({
    queryKey: ['/api/ratings/teams', { seasonId: currentSeason?.id, userId: user?.telegram_id }],
    enabled: isOpen && !!currentSeason && selectedTab === 'team',
  });
  
  // Получаем рейтинг текущего пользователя
  const { data: myRating, isLoading: isLoadingMyRating } = useQuery<UserRating>({
    queryKey: ['/api/users', user?.telegram_id, 'ratings', currentSeason?.id],
    enabled: isOpen && !!currentSeason && !!user,
  });

  // Функция для получения цвета ранга
  const getRankColor = (rank: number | null) => {
    if (!rank) return 'text-slate-700';
    if (rank === 1) return 'text-yellow-500';
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-amber-700';
    return 'text-slate-700';
  };
  
  // Функция для получения иконки ранга
  const getRankIcon = (rank: number | null) => {
    if (!rank) return <Award className="h-5 w-5 text-slate-700" />;
    if (rank === 1) return <Trophy className="h-5 w-5 text-yellow-500" />;
    if (rank === 2) return <Medal className="h-5 w-5 text-gray-400" />;
    if (rank === 3) return <Medal className="h-5 w-5 text-amber-700" />;
    return <Award className="h-5 w-5 text-slate-700" />;
  };
  
  // Расчет времени до конца сезона
  const getDaysUntilSeasonEnd = () => {
    if (!currentSeason?.end_date) return 'Неизвестно';
    
    const endDate = new Date(currentSeason.end_date);
    const now = new Date();
    const diffTime = endDate.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    return `${diffDays}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[650px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl">Рейтинговые таблицы</DialogTitle>
          <DialogDescription className="text-sm">
            <div>Текущий сезон: {currentSeason?.name || 'Загрузка...'} </div>
            <div>{currentSeason && <span className="ml-2"> Дней до конца сезона: {getDaysUntilSeasonEnd()}</span>}</div>
          </DialogDescription>
        </DialogHeader>
        
        {/* Информация о моем рейтинге */}
        {myRating && (
          <div className="mb-4">
            <Card className="p-0">
              <CardHeader className="py-2 px-3">
                <CardTitle className="text-sm">Ваш рейтинг в текущем сезоне</CardTitle>
              </CardHeader>
              <CardContent className="py-2 px-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-xs">{myRating.user?.nickname?.slice(0, 2) || 'ЮЗ'}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-medium text-sm">{myRating.user?.nickname || 'Пользователь'}</div>
                      <div className="text-xs text-muted-foreground">Ранг: {myRating.rank || 'Не определен'}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-center">
                      <div className="text-lg font-bold">{myRating.points}</div>
                      <div className="text-xs text-muted-foreground">Очки</div>
                    </div>
                    <div className="text-center">
                      <div className="text-lg font-bold">{myRating.wins}</div>
                      <div className="text-xs text-muted-foreground">Победы</div>
                    </div>
                    <div className="text-center">
                      <div className="text-lg font-bold">{myRating.losses}</div>
                      <div className="text-xs text-muted-foreground">Поражения</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
        
        <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="individual">Индивидуальный</TabsTrigger>
            <TabsTrigger value="team">Командный</TabsTrigger>
          </TabsList>
          
          {/* Индивидуальные рейтинги */}
          <TabsContent value="individual">
            <div className="rounded-md border">
              <Table className="text-sm">
                <TableHeader>
                  <TableRow style={{height: "5rem"}}>
                    <TableHead className="w-12 text-center py-1 px-2">Ранг</TableHead>
                    <TableHead className="py-1 px-2">Игрок</TableHead>
                    <TableHead className="text-center py-1 px-2">Очки</TableHead>
                    <TableHead className="text-center py-1 px-2">Победы</TableHead>
                    <TableHead className="text-center py-1 px-2">Пораж.</TableHead>
                    <TableHead className="text-center py-1 px-2">Винрейт</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {userRatings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-4 text-muted-foreground text-xs">
                        В текущем сезоне еще нет рейтингов. Начните дуэли, чтобы получить рейтинг!
                      </TableCell>
                    </TableRow>
                  ) : (
                    userRatings.map((rating) => {
                      const winRate = rating.wins + rating.losses > 0 
                        ? Math.round((rating.wins / (rating.wins + rating.losses)) * 100) 
                        : 0;
                        
                      return (
                        <TableRow key={rating.id} className="h-10">
                          <TableCell className="text-center py-1 px-2">
                            <div className="flex items-center justify-center">
                              {getRankIcon(rating.rank || null)}
                              <span className={`ml-1 font-semibold ${getRankColor(rating.rank || null)} text-xs`}>
                                {rating.rank || 'N/A'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-1 px-2">
                            <div className="flex items-center">
                              <Avatar className="mr-2 h-6 w-6">
                                <AvatarImage src={rating.user?.avatar_url} />
                                <AvatarFallback className="text-xs">
                                  {rating.user?.nickname?.slice(0, 2) || 'ЮЗ'}
                                </AvatarFallback>
                              </Avatar>
                              <div className="truncate text-xs">
                                {rating.user?.nickname || rating.user?.username || 'Пользователь'}
                                {user && rating.user?.telegram_id === user.telegram_id && (
                                  <Badge variant="outline" className="ml-1 text-[10px] py-0 h-4">Вы</Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center font-medium text-xs py-1 px-2">{rating.points}</TableCell>
                          <TableCell className="text-center text-green-600 text-xs py-1 px-2">{rating.duel_wins}</TableCell>
                          <TableCell className="text-center text-red-600 text-xs py-1 px-2">{rating.duel_losses}</TableCell>
                          <TableCell className="text-center text-xs py-1 px-2">{winRate}%</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
          
          {/* Командные рейтинги */}
          <TabsContent value="team">
            <div className="rounded-md border">
              <Table className="text-sm">
                <TableHeader>
                  <TableRow className="h-8">
                    <TableHead className="w-12 text-center py-1 px-2">Ранг</TableHead>
                    <TableHead className="py-1 px-2">Команда</TableHead>
                    <TableHead className="text-center py-1 px-2">Очки</TableHead>
                    <TableHead className="text-center py-1 px-2">Победы</TableHead>
                    <TableHead className="text-center py-1 px-2">Пораж.</TableHead>
                    <TableHead className="text-center py-1 px-2">Винрейт</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teamRatings.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-4 text-muted-foreground text-xs">
                        В текущем сезоне еще нет командных рейтингов. Создайте команду и победите в дуэли!
                      </TableCell>
                    </TableRow>
                  ) : (
                    teamRatings.map((rating) => {
                      const winRate = rating.wins + rating.losses > 0 
                        ? Math.round((rating.wins / (rating.wins + rating.losses)) * 100) 
                        : 0;
                        
                      return (
                        <TableRow key={rating.id} className="h-10">
                          <TableCell className="text-center py-1 px-2">
                            <div className="flex items-center justify-center">
                              {getRankIcon(rating.rank || null)}
                              <span className={`ml-1 font-semibold ${getRankColor(rating.rank || null)} text-xs`}>
                                {rating.rank || 'N/A'}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="py-1 px-2">
                            <div className="flex items-center">
                              <div className="bg-primary/10 p-1 rounded-full mr-2 h-6 w-6 flex items-center justify-center">
                                <Users className="h-4 w-4 text-primary" />
                              </div>
                              <div className="truncate text-xs">
                                Team #{rating.teamId ? rating.teamId.substring(0, 6) : rating.id}
                                {rating.isMyTeam && (
                                  <Badge variant="outline" className="ml-1 text-[10px] py-0 h-4">Ваша</Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center font-medium text-xs py-1 px-2">{rating.points}</TableCell>
                          <TableCell className="text-center text-green-600 text-xs py-1 px-2">{rating.duel_wins}</TableCell>
                          <TableCell className="text-center text-red-600 text-xs py-1 px-2">{rating.duel_losses}</TableCell>
                          <TableCell className="text-center text-xs py-1 px-2">{winRate}%</TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}