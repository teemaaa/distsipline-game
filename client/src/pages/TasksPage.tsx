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
import { PokemonIncubator } from '@/components/incubator/PokemonIncubator';

export default function TasksPage() {
  const { user, isLoading: isUserLoading, refetchUser } = useUser();
  const [error, setError] = useState<Error | null>(null);
  const [filterType, setFilterType] = useState<"all" | "completed" | "overdue" | "upcoming">("all");
  const [isFirstLevelPurchaseOpen, setIsFirstLevelPurchaseOpen] = useState(false);
  const [isFullGamePurchaseOpen, setIsFullGamePurchaseOpen] = useState(false);
  const [currentTab, setCurrentTab] = useState<"tasks" | "duels">("tasks");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isFilterModalOpen, setIsFilterModalOpen] = useState(false);

  // Все useQuery объявляются строго до эффектов и ветвлений
  const { data: tasks = [], isLoading: isTasksLoading } = useQuery<Task[]>({
    queryKey: [`/api/users/${user?.telegram_id}/tasks`],
    enabled: !!user?.telegram_id,
  });

  const { data: duels = [] } = useQuery<Duel[]>({
    queryKey: ["/api/duels"],
    enabled: !!user?.telegram_id,
  });

  const { data: completedDuels = [] } = useQuery<Duel[]>({
    queryKey: ["/api/duels/completed"],
    enabled: !!user?.telegram_id,
  });

  useEffect(() => {
    refetchUser();
  }, []);

  useEffect(() => {
    if (!user) return;
    const demoDays = Number(user.first_level_demo_days ?? 0);
    const isTrialExpired = +user.level === 1 && demoDays <= 0 && !user.allLevelsUnlocked;
    if (+user.level === 0 || isTrialExpired) {
      setIsFirstLevelPurchaseOpen(true);
    }
  }, [user]);

  const addTaskClickHandler = () => {
    if (!user) return;
    if (+user.level === 0) {
      setIsFirstLevelPurchaseOpen(true);
      return;
    }
    const demoDays = Number(user.first_level_demo_days ?? 0);
    const isTrialExpired = +user.level === 1 && demoDays <= 0 && !user.allLevelsUnlocked;
    if (isTrialExpired) {
      setIsFirstLevelPurchaseOpen(true);
      return;
    }
    setIsAddModalOpen(true);
  };

  

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Компонент прогресса уровня */}
            {Boolean(user && Number(user.level) >= 1) && (
        <LevelProgressCard
          user={user}
          refetchUser={async () => {
            await refetchUser();
          }}
        />
      )}

      {/* Инкубатор покемона */}
      {user && (
        <PokemonIncubator
          level={Number(user.level ?? 0)}
          completedToday={tasks.filter((t) => t.status === "completed" || (t as any).completed).length}
          totalToday={tasks.length}
        />
      )}
      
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
