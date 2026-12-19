import React from 'react';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface IncubatorProps {
  level: number;
  completedToday: number;
  totalToday: number;
}

export const PokemonIncubator: React.FC<IncubatorProps> = ({
  level,
  completedToday,
  totalToday,
}) => {
  const stability = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

  const getStageInfo = () => {
    if (level === 0) {
      return {
        title: "Проект «Генезис»: Синтез ДНК",
        status: "Инкубация эмбриона",
        badge: "Эмбрион",
        color: "text-purple-400",
        icon: "🧬",
      };
    }
    if (level <= 3) {
      return {
        title: "Субъект #150: Мью",
        status: "Формирование нейросети",
        badge: "Ранняя форма",
        color: "text-pink-400",
        icon: "🔮",
      };
    }
    return {
      title: "Проект «Мьюту»: Прорыв",
      status: "Боевая готовность",
      badge: "Ультимативный",
      color: "text-indigo-400",
      icon: "⚡",
    };
  };

  const info = getStageInfo();

  return (
    <Card className="mb-4 overflow-hidden border border-purple-900/40 bg-gradient-to-b from-slate-900 via-purple-950/20 to-slate-950 p-4 text-white shadow-lg">
      <div className="flex items-center gap-4">
        {/* Капсула инкубатора */}
        <div className="relative flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-950/20 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
          <div className="absolute inset-0 overflow-hidden rounded-xl">
            <div className="h-full w-full bg-[radial-gradient(ellipse_at_bottom,_var(--tw-gradient-stops))] from-cyan-500/20 via-transparent to-transparent animate-pulse" />
          </div>
          
          <div className="z-10 text-3xl filter drop-shadow-[0_0_8px_rgba(168,85,247,0.8)]">
            {info.icon}
          </div>

          <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[9px] font-mono text-cyan-300">
            {stability}%
          </span>
        </div>

        {/* Индикаторы и прогресс */}
        <div className="flex-1 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${info.color}`}>
              {info.badge}
            </span>
            <span className="text-[11px] text-slate-400">
              {completedToday}/{totalToday} задач
            </span>
          </div>

          <div className="text-sm font-bold text-slate-100">{info.title}</div>

          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-[10px] text-slate-400">
              <span>Стабильность биополя</span>
              <span>{stability}%</span>
            </div>
            <Progress value={stability} className="h-1.5 bg-slate-800" />
          </div>
        </div>
      </div>
    </Card>
  );
};