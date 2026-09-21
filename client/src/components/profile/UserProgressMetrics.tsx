import { User } from "@shared/schema";
import { Progress } from "@/components/ui/progress";

interface UserProgressMetricsProps {
  user: User;
  levelProgress: number;
  currentLevel?: number;
  daysCompleted?: number;
  requiredDays?: number;
  showDetails?: boolean;
}

export default function UserProgressMetrics({ 
  user, 
  levelProgress, 
  currentLevel, 
  daysCompleted = 0, 
  requiredDays,
  showDetails = true
}: UserProgressMetricsProps) {
  const displayLevel = currentLevel || user.level;
  const displayRequiredDays = requiredDays || (displayLevel * 7);
  
  return (
    <div className="space-y-4">
      {showDetails && (
        <div className="flex justify-between items-center text-sm mb-1">
          <div className="flex items-center">
            <span className="font-medium text-gray-700">Уровень {displayLevel}</span>
          </div>
          <div className="text-gray-600">
            {daysCompleted} / {displayRequiredDays} дней
          </div>
        </div>
      )}
      <Progress value={levelProgress} className="h-2.5" />
    </div>
  );
}