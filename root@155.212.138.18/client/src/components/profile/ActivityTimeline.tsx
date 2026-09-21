
import { useQuery } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { format, subDays, eachDayOfInterval } from "date-fns";
import { ru } from "date-fns/locale";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Activity } from "@/types";

export default function ActivityTimeline() {
  const { user } = useUser();
  const days = 14; // Show last 14 days

  const { data: activities, isLoading } = useQuery<Activity[]>({
    queryKey: [`/api/users/${user?.telegram_id}/activities`],
    queryFn: async () => {
      if (!user) return [];
      const response = await fetch(`/api/users/${user.telegram_id}/activities?limit=100`);
      if (!response.ok) throw new Error('Failed to fetch activities');
      return response.json();
    },
    enabled: !!user,
  });

  if (isLoading) {
    return <LoadingSpinner />;
  }

  // Generate date range for last N days
  const dateRange = eachDayOfInterval({
    start: subDays(new Date(), days - 1),
    end: new Date(),
  });

  // Group activities by date
  const activityMap = new Map<string, number>();
  dateRange.forEach(date => {
    const dateStr = format(date, 'yyyy-MM-dd');
    activityMap.set(dateStr, 0);
  });

  activities?.forEach(activity => {
    const dateStr = format(new Date(activity.createdAt), 'yyyy-MM-dd');
    if (activityMap.has(dateStr)) {
      activityMap.set(dateStr, (activityMap.get(dateStr) || 0) + 1);
    }
  });

  // Find max activities in a day for scaling
  const maxActivities = Math.max(...Array.from(activityMap.values()));

  return (
    <div className="mt-6 p-4 bg-white rounded-lg shadow-sm">
      <h3 className="text-sm font-medium mb-4">Активность за последние {days} дней</h3>
      <div className="flex items-end space-x-1 h-24">
        {Array.from(activityMap.entries()).map(([date, count]) => {
          const height = maxActivities > 0 ? (count / maxActivities) * 100 : 0;
          const formattedDate = format(new Date(date), 'd MMM', { locale: ru });
          
          return (
            <div key={date} className="flex-1 flex flex-col items-center">
              <div 
                className="w-full bg-primary/20 hover:bg-primary/30 transition-all cursor-help rounded-sm"
                style={{ height: `${height}%` }}
                title={`${formattedDate}: ${count} действий`}
              />
              <span className="text-xs text-gray-500 mt-1 rotate-45 origin-left">
                {formattedDate}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
