import { useQuery } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { Activity, ActivityWithDate } from "@/types";
import { format, formatDistanceToNow } from "date-fns";
import LoadingSpinner from "@/components/ui/loading-spinner";
import ActivityTimeline from "./ActivityTimeline";

// Function to format date for activities
const formatActivityDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const isYesterday = new Date(now.setDate(now.getDate() - 1)).toDateString() === date.toDateString();
  
  if (isToday) {
    return `Today, ${format(date, 'h:mm a')}`;
  } else if (isYesterday) {
    return `Yesterday, ${format(date, 'h:mm a')}`;
  } else if (date > new Date(Date.now() - 604800000)) { // within a week
    return `${formatDistanceToNow(date, { addSuffix: true })}, ${format(date, 'h:mm a')}`;
  } else {
    return format(date, 'MMM d, yyyy, h:mm a');
  }
};

// Function to get icon for activity type
const getActivityIcon = (type: string): { icon: string; bgColor: string; textColor: string } => {
  switch (type) {
    case 'task_completed':
      return { icon: 'check_circle', bgColor: 'bg-primary-50', textColor: 'text-primary' };
    case 'achievement_unlocked':
      return { icon: 'emoji_events', bgColor: 'bg-accent-50', textColor: 'text-accent' };
    case 'task_created':
      return { icon: 'add_task', bgColor: 'bg-primary-50', textColor: 'text-primary' };
    case 'level_up':
      return { icon: 'military_tech', bgColor: 'bg-secondary-50', textColor: 'text-secondary' };
    default:
      return { icon: 'history', bgColor: 'bg-gray-100', textColor: 'text-gray-500' };
  }
};

export default function RecentActivity() {
  const { user } = useUser();

  // Получаем глобальные активности всех пользователей
  const { data: activities, isLoading } = useQuery<ActivityWithDate[]>({
    queryKey: ['/api/activities/recent'],
    queryFn: async () => {
      try {
        const response = await fetch('/api/activities/recent?limit=10');
        if (!response.ok) throw new Error('Failed to fetch activities');
        const data: (Activity & { username: string })[] = await response.json();
        
        return data.map((activity) => {
          // Модифицируем описание, добавляя имя пользователя для задач других пользователей
          let description = activity.description;
          if (user && activity.userId !== user.telegram_id) {
            description = `${activity.username}: ${description}`;
          }
          
          return {
            ...activity,
            description,
            formattedDate: formatActivityDate(activity.createdAt)
          };
        });
      } catch (error) {
        console.error('Error fetching recent activities:', error);
        return [];
      }
    },
  });

  if (isLoading) {
    return (
      <div className="mt-6 bg-white rounded-xl shadow-sm p-6 flex justify-center items-center" style={{ minHeight: "300px" }}>
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <ActivityTimeline />
      <div className="bg-white rounded-xl shadow-sm p-6">
        <h2 className="text-lg font-semibold mb-6">Recent Activity</h2>
      
      <div className="space-y-4">
        {activities?.map((activity, index) => {
          const { icon, bgColor, textColor } = getActivityIcon(activity.type);
          const isLast = index === activities.length - 1;
          
          return (
            <div key={activity.id} className={`flex items-start space-x-4 ${!isLast ? 'pb-4 border-b' : ''}`}>
              <div className={`h-8 w-8 ${bgColor} rounded-full flex items-center justify-center flex-shrink-0`}>
                <span className={`material-icons ${textColor} text-sm`}>{icon}</span>
              </div>
              <div className="flex-1">
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center">
                  <p className="text-sm font-medium">{activity.description}</p>
                  <span className="text-xs text-gray-500">{activity.formattedDate}</span>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {activity.pointsEarned > 0 && `+${activity.pointsEarned} points`}
                  {activity.pointsEarned > 0 && activity.coinsEarned > 0 && ' • '}
                  {activity.coinsEarned > 0 && `+${activity.coinsEarned} coins`}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      
      {activities && activities.length > 0 && (
        <div className="mt-6 text-center">
          <button className="text-primary hover:text-primary-600 text-sm font-medium focus:outline-none">
            View all activity
          </button>
        </div>
      )}
    </div>
    </div>
  );
}
