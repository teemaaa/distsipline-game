import React, { useState, useEffect } from "react";
import { useUser } from "@/contexts/UserContext";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { apiRequest } from "@/lib/queryClient";
import LoadingSpinner from "@/components/ui/loading-spinner";
import TaskList from "@/components/tasks/TaskList";
import AddTaskModal from "@/components/tasks/AddTaskModal";
import FilterModal from "@/components/tasks/FilterModal";
import LevelProgressCard from "@/components/tasks/LevelProgressCard";
import FirstLevelPurchaseModal from "@/components/modals/FirstLevelPurchaseModal";
import LevelPurchaseModal from "@/components/modals/LevelPurchaseModal";
import FullGamePurchaseModal from "@/components/modals/FullGamePurchaseModal";
import { Button } from "@/components/ui/button";
import { Plus, Filter, CheckCircle2, Clock, Calendar, Coins, CreditCard } from "lucide-react";
import {Duel, Task} from "@shared/schema";
import {Alert} from "@/components/ui/alert.tsx";
import DuelsList from "@/components/tasks/DuelsList.tsx";

export default function TasksPage() {
  const { user, isLoading: isUserLoading, refetchUser } = useUser();
  const [error, setError] = useState<Error | null>(null);
  const [filterType, setFilterType] = useState<"all" | "completed" | "overdue" | "upcoming">("all");
  
  // Состояния для модальных окон покупки уровней
  const [isFirstLevelPurchaseOpen, setIsFirstLevelPurchaseOpen] = useState(false);
  const [isFullGamePurchaseOpen, setIsFullGamePurchaseOpen] = useState(false);
  const [currentTab, setCurrentTab] = useState<'tasks'|'duels'>('tasks');

  useEffect(() => {
    refetchUser();
  }, []);

  if (error) {
    return (
      <div className="text-center py-8 px-4">
        <h2 className="text-xl font-semibold text-red-800 mb-2">
          Произошла ошибка
        </h2>
        <p className="text-gray-600">{error.message}</p>
      </div>
    );
  }
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);
  
  // Получаем информацию об уровнях игры
  const { data: gameLevels = [] } = useQuery({
    queryKey: ['/api/game-levels'],
    enabled: !!user?.telegram_id
  });

  const { data: tasks = [], isLoading: isTasksLoading } = useQuery<Task[]>({
    queryKey: [`/api/users/${user?.telegram_id}/tasks`],
    enabled: !!user?.telegram_id,
    staleTime: 1000 * 60,
    refetchOnWindowFocus: true,
  });

  const { data: duels = [], isLoading: isDuelsLoading } = useQuery<Duel[]>({
    queryKey: [`/api/users/${user?.telegram_id}/duels/active`],
    enabled: !!user?.telegram_id,
    staleTime: 1000 * 60,
    refetchOnWindowFocus: true,
  });

    const { data: completedDuels = [], isLoading: isCompletedDuelsLoading } = useQuery<Duel[]>({
        queryKey: [`/api/users/${user?.telegram_id}/duels/completed`],
        enabled: !!user?.telegram_id,
        staleTime: 1000 * 60,
        refetchOnWindowFocus: true,
    });

  const isLoading = isUserLoading || isTasksLoading;

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[50vh]">
        <LoadingSpinner size="large" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="text-center py-8 px-4">
        <h2 className="text-xl font-semibold text-gray-800 mb-2">
          Пользователь не найден
        </h2>
        <p className="text-gray-600">
          Не удалось загрузить данные пользователя.
        </p>
      </div>
    );
  }

  const addTaskClickHandler = () => {
    // user?.level === 0 ? setIsFirstLevelPurchaseOpen(true) :
    //     (user?.level === 1 && user?.first_level_demo_days === 0 && (!user?.allLevelsUnlocked || new Date(user?.fullGameEndDate) < new Date()))
    //     || (user?.level > 1 && (!user?.allLevelsUnlocked || new Date(user?.fullGameEndDate) < new Date())) ?
    //         setIsFullGamePurchaseOpen(true) : setIsAddModalOpen(true)
    setIsAddModalOpen(true);
  }
  
  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Компонент прогресса уровня */}
      <LevelProgressCard user={user} refetchUser={async () => {
        await refetchUser();
      }} />
      <div className="flex gap-2 mb-3">
        <Button onClick={() => setCurrentTab('tasks')} variant={currentTab === 'tasks' ? 'secondary' : 'outline'} >
          Задачи
        </Button>
        <Button onClick={() => setCurrentTab("duels")} variant={currentTab === 'duels' ? 'secondary' : 'outline'} >
          Дуэли
        </Button>
      </div>
      <div className="space-y-6">
        {currentTab === 'tasks' ? <TaskList
            tasks={tasks}
            filterType={filterType}
            onAddTask={addTaskClickHandler}
            setFilterType={setFilterType}
            setIsFullGamePurchaseOpen={setIsFullGamePurchaseOpen}
            setIsFirstLevelPurchaseOpen={setIsFirstLevelPurchaseOpen}
        /> : <>
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 mt-4">
                  <DuelsList duels={duels} completedDuels={completedDuels} />
              </div>
          </div>
        </>}
      </div>

      <AddTaskModal
          isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        withReminder={true} // <- Новый пропс
      />

      <FilterModal
        isOpen={isFilterModalOpen}
        onClose={() => setIsFilterModalOpen(false)}
        tasks={tasks}
      />
      
      {/* Модальное окно покупки первого уровня */}
      <FirstLevelPurchaseModal
        isOpen={isFirstLevelPurchaseOpen}
        onClose={() => setIsFirstLevelPurchaseOpen(false)}
      />
      
      {/* Модальное окно покупки полной игры */}
      <FullGamePurchaseModal
        isOpen={isFullGamePurchaseOpen}
        onClose={() => setIsFullGamePurchaseOpen(false)}
      />
    </div>
  );
}
