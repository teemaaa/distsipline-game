import { useQuery } from "@tanstack/react-query";
import { User } from "@shared/schema";
import { Loader2, Swords } from "lucide-react";

interface DuelStatisticsProps {
  user: User;
}

interface DuelStats {
  hasPremium?: boolean;
  totalDuels: number;
  activeDuels: number;
  winCount: number;
  lossCount: number;
  winRate: number;
}

export default function DuelStatistics({ user }: DuelStatisticsProps) {
  const { data: duelStats, isLoading } = useQuery<DuelStats>({
    queryKey: [`/api/users/${user.telegram_id}/duels/statistics`],
    enabled: !!user.telegram_id,
    refetchInterval: 30000
  });

  if (isLoading) {
    return (
      <div className="flex justify-center my-4">
        <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!duelStats) {
    return null;
  }

  return (
    <div className="mt-6">
      <h3 className="font-medium text-lg mb-3 flex items-center gap-2">
        <Swords className="h-5 w-5 text-gray-500" />
        Ваша статистика дуэлей
        {user.allLevelsUnlocked && (
          <Badge variant="secondary" className="bg-gradient-to-r from-yellow-500 to-yellow-600 text-white">
            Premium
          </Badge>
        )}
      </h3>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">Участие в дуэлях</div>
            <div className="font-medium">{duelStats.totalDuels}</div>
          </div>
        </div>
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">Активные дуэли</div>
            <div className="font-medium">{duelStats.activeDuels}</div>
          </div>
        </div>
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">Ваши победы</div>
            <div className="font-medium">{duelStats.winCount}</div>
          </div>
        </div>
        <div className="bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">Ваши поражения</div>
            <div className="font-medium">{duelStats.lossCount}</div>
          </div>
        </div>
        <div className="col-span-2 bg-gray-50 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div className="text-sm text-gray-500">Ваш процент побед</div>
            <div className="font-medium">{duelStats.winRate}%</div>
          </div>
          <div className="mt-2 w-full bg-gray-200 rounded-full h-2.5">
            <div
              className="bg-green-500 h-2.5 rounded-full"
              style={{ width: `${duelStats.winRate}%` }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
}