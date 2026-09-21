import { useQuery } from "@tanstack/react-query";
import { useUser } from "@/contexts/UserContext";
import { format, formatDistanceToNow } from "date-fns";
import LoadingSpinner from "@/components/ui/loading-spinner";
import { Clock, Calendar, Search, Filter } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface TaskWithUser {
  id: number;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  deadline: string | null;
  completedAt: string | null;
  userId: string;
  createdAt: string;
  username: string;
  nickname: string | null;
}

interface TaskWithFormattedDate extends TaskWithUser {
  formattedDate: string;
  formattedCompletedAt: string | null;
}

const formatTaskDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const isYesterday = new Date(now.setDate(now.getDate() - 1)).toDateString() === date.toDateString();

  if (isToday) {
    return `Сегодня, ${format(date, 'HH:mm')}`;
  } else if (isYesterday) {
    return `Вчера, ${format(date, 'HH:mm')}`;
  } else if (date > new Date(Date.now() - 604800000)) {
    return `${formatDistanceToNow(date, { addSuffix: true })}, ${format(date, 'HH:mm')}`;
  } else {
    return format(date, 'dd.MM.yyyy, HH:mm');
  }
};

const getPriorityColor = (priority: string): string => {
  switch (priority) {
    case 'high':
      return 'text-red-500';
    case 'medium':
      return 'text-yellow-500';
    case 'low':
      return 'text-green-500';
    default:
      return 'text-gray-500';
  }
};

const getPriorityLabel = (priority: string): string => {
  switch (priority) {
    case 'high':
      return 'Высокий';
    case 'medium':
      return 'Средний';
    case 'low':
      return 'Низкий';
    default:
      return 'Стандартный';
  }
};

export default function RecentUserTasks() {
  const { user } = useUser();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data: tasks, isLoading } = useQuery<TaskWithFormattedDate[]>({
    queryKey: ['/api/tasks/recent'],
    queryFn: async () => {
      try {
        const response = await fetch('/api/tasks/recent?limit=20');
        if (!response.ok) throw new Error('Failed to fetch recent tasks');
        const data: TaskWithUser[] = await response.json();

        return data.map((task) => {
          return {
            ...task,
            formattedDate: formatTaskDate(task.createdAt),
            formattedCompletedAt: task.completedAt ? formatTaskDate(task.completedAt) : null
          };
        });
      } catch (error) {
        console.error('Error fetching recent tasks:', error);
        return [];
      }
    },
  });

  const filteredTasks = tasks?.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         task.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || task.status === statusFilter;
    const isCurrentUserTask = task.userId === user?.telegram_id;

    return matchesSearch && matchesStatus && isCurrentUserTask;
  });

  if (isLoading) {
    return (
      <div className="mt-6 bg-white rounded-xl shadow-sm p-6 flex justify-center items-center" style={{ minHeight: "200px" }}>
        <LoadingSpinner />
      </div>
    );
  }

  if (!tasks || tasks.length === 0) {
    return (
      <div className="mt-6 bg-white rounded-xl shadow-sm p-6 text-center" style={{ minHeight: "100px" }}>
        <p className="text-gray-500">Пока нет задач от других пользователей</p>
      </div>
    );
  }

  return (
    <div className="mt-6 bg-white rounded-xl shadow-sm p-6">
      <h2 className="text-lg font-semibold mb-4">Мои задачи</h2>

      <div className="space-y-4">
        {/* Фильтры */}
        <div className="flex flex-col sm:flex-row gap-2 sm:gap-4">
          <div className="flex-1">
            <Input
              placeholder="Поиск по названию или описанию..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full"
              prefix={<Search className="h-4 w-4 text-gray-400" />}
            />
          </div>
          <div className="flex gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="Статус" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все статусы</SelectItem>
                <SelectItem value="completed">Выполненные</SelectItem>
                <SelectItem value="pending">В процессе</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Список задач с прокруткой */}
        <ScrollArea className="h-[400px] w-full rounded-md">
          <div className="space-y-4 pr-4">
            {filteredTasks && filteredTasks.length > 0 ? (
              filteredTasks.map((task) => (
                <div key={task.id} className="border-b pb-4 last:border-b-0 last:pb-0">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium">{task.title}</h3>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          task.status === 'completed' ? 'bg-green-100 text-green-800' : 'bg-blue-100 text-blue-800'
                        }`}>
                          {task.status === 'completed' ? 'Выполнено' : 'В процессе'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">
                        {task.nickname || task.username}
                      </p>
                    </div>
                    <div className="text-xs text-gray-500 whitespace-nowrap ml-2">
                      {task.status === 'completed' ? task.formattedCompletedAt : task.formattedDate}
                    </div>
                  </div>

                  {task.description && (
                    <p className="text-sm text-gray-600 mt-1 mb-2">{task.description}</p>
                  )}

                  <div className="flex items-center gap-4 text-xs text-gray-500 mt-1">
                    <div className="flex items-center">
                      <Calendar className="h-3 w-3 mr-1" />
                      <span>Создано: {task.formattedDate}</span>
                    </div>
                    {task.completedAt && (
                      <div className="flex items-center">
                        <Clock className="h-3 w-3 mr-1" />
                        <span>Выполнено: {task.formattedCompletedAt}</span>
                      </div>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-4 text-gray-500">
                Нет задач, соответствующих фильтрам
              </div>
            )}
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}