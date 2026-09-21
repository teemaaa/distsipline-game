import { useState } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Task } from '@shared/schema';

interface FilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
}

export default function FilterModal({ isOpen, onClose, tasks }: FilterModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [activeTab, setActiveTab] = useState('search');

  // Get dates with active tasks
  const activeDates = tasks
    .filter(task => task.status === 'pending')
    .map(task => task.deadline ? new Date(task.deadline) : null)
    .filter((date): date is Date => date !== null)
    .reduce((acc, date) => {
      const dateStr = date.toISOString().split('T')[0];
      if (!acc.includes(dateStr)) {
        acc.push(dateStr);
      }
      return acc;
    }, [] as string[]);

  // Get tasks for selected date
  const tasksForSelectedDate = selectedDate ? tasks.filter(task => {
    if (!task.deadline) return false;
    const taskDate = new Date(task.deadline);
    return taskDate.toISOString().split('T')[0] === selectedDate.toISOString().split('T')[0];
  }) : [];

  // Filter tasks by search query
  const filteredTasks = searchQuery.trim() !== '' 
    ? tasks.filter(task => 
        task.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  const modifiers = {
    hasActiveTasks: (date: Date) => {
      const dateStr = date.toISOString().split('T')[0];
      return activeDates.includes(dateStr);
    }
  };

  const modifiersStyles = {
    hasActiveTasks: {
      color: 'white',
      backgroundColor: '#3b82f6'
    }
  };

  const getPriorityLabel = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'Высокий';
      case 'medium':
        return 'Средний';
      case 'low':
        return 'Низкий';
      default:
        return 'Средний';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Фильтр задач</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <Tabs defaultValue="search" value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="search">Поиск</TabsTrigger>
              <TabsTrigger value="calendar">Календарь</TabsTrigger>
            </TabsList>
            
            <TabsContent value="search" className="mt-4">
              <div className="space-y-4">
                <div>
                  <Input
                    placeholder="Поиск по названию задачи..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full"
                  />
                </div>
                
                {searchQuery.trim() !== '' && (
                  <div className="mt-4">
                    <h3 className="font-medium mb-2">Результаты поиска ({filteredTasks.length})</h3>
                    {filteredTasks.length > 0 ? (
                      <ScrollArea className="h-60 w-full rounded-md border p-2">
                        {filteredTasks.map(task => (
                          <div key={task.id} className="py-2 border-b last:border-0 flex justify-between items-center">
                            <div>
                              <p className="font-medium text-sm">{task.title}</p>
                              <p className="text-xs text-gray-500">
                                {task.status === 'completed' ? 'Выполнено' : 'В процессе'} 
                                {task.deadline && ` · Срок: ${new Date(task.deadline).toLocaleDateString()}`}
                              </p>
                            </div>
                            <Badge variant={task.status === 'completed' ? 'secondary' : 'default'}>
                              {getPriorityLabel(task.priority)}
                            </Badge>
                          </div>
                        ))}
                      </ScrollArea>
                    ) : (
                      <div className="text-center py-4 text-gray-500">
                        Ничего не найдено
                      </div>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>
            
            <TabsContent value="calendar" className="mt-4">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={setSelectedDate}
                className="mx-auto"
                modifiers={{ 
                  hasActiveTasks: (date) => {
                    const dateStr = date.toISOString().split('T')[0];
                    return activeDates.includes(dateStr);
                  }
                }}
                modifiersClassNames={{
                  hasActiveTasks: 'bg-blue-500 text-white hover:bg-blue-600'
                }}
              />
              
              {selectedDate && (
                <div className="mt-4">
                  <h3 className="font-medium mb-2">
                    Задачи на {selectedDate.toLocaleDateString()} ({tasksForSelectedDate.length})
                  </h3>
                  {tasksForSelectedDate.length > 0 ? (
                    <ScrollArea className="h-40 w-full rounded-md border p-2">
                      {tasksForSelectedDate.map(task => (
                        <div key={task.id} className="py-2 border-b last:border-0 flex justify-between items-center">
                          <div>
                            <p className="font-medium text-sm">{task.title}</p>
                            <p className="text-xs text-gray-500">
                              {task.status === 'completed' ? 'Выполнено' : 'В процессе'}
                              {task.deadline && ` · ${new Date(task.deadline).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`}
                            </p>
                          </div>
                          <Badge variant={task.status === 'completed' ? 'secondary' : 'default'}>
                            {getPriorityLabel(task.priority)}
                          </Badge>
                        </div>
                      ))}
                    </ScrollArea>
                  ) : (
                    <div className="text-center py-4 text-gray-500">
                      На этот день нет задач
                    </div>
                  )}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  );
}