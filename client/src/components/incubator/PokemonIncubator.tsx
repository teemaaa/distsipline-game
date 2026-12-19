import React from 'react';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

interface IncubatorProps {
    level: number;
    completedToday: number;
    totalToday: number;
}

const BUBBLES = [
    { left: '26%', size: '5px', duration: '3.1s', delay: '0s' },
    { left: '48%', size: '8px', duration: '2.5s', delay: '0.7s' },
    { left: '64%', size: '4px', duration: '3.6s', delay: '1.2s' },
    { left: '36%', size: '7px', duration: '2.9s', delay: '1.8s' },
    { left: '72%', size: '6px', duration: '2.7s', delay: '0.3s' },
];

export const PokemonIncubator: React.FC<IncubatorProps> = ({
    level,
    completedToday,
    totalToday,
}) => {
    const stability = totalToday > 0 ? Math.round((completedToday / totalToday) * 100) : 0;

    // 1. Выбор ассета под текущий уровень
    const getStageAsset = () => {
        if (level <= 1) return '/assets/pet/mew_stage_1.png';
        if (level === 2) return '/assets/pet/mew_stage_2.png';
        if (level === 3) return '/assets/pet/mew_stage_3.png';
        return '/assets/pet/mew_stage_4.png';
    };

    const isCapsuleVisible = level <= 2;
    const isMurky = level <= 1;

    // 2. Расчет мутности: на 1 уровне при 0% задач вода почти непрозрачная, к 100% становится чистой
    const murkOpacity = isMurky ? Math.max(0, 0.9 - (stability / 100) * 0.9) : 0;
    const murkBlur = isMurky ? Math.max(0, 8 - (stability / 100) * 8) : 0;

    const getStageInfo = () => {
        if (level <= 1) {
            return {
                title: "Проект «Генезис»: Синтез ДНК",
                badge: "Инкубация эмбриона",
                color: "text-purple-600 font-semibold",
            };
        }
        if (level === 2) {
            return {
                title: "Субъект #150: Мью",
                badge: "Пробуждение спутника",
                color: "text-cyan-600 font-semibold",
            };
        }
        if (level === 3) {
            return {
                title: "Ментальный воин: Мьюту",
                badge: "Свободная форма",
                color: "text-indigo-600 font-semibold",
            };
        }
        return {
            title: "Абсолютный Престиж: Armored Mewtwo",
            badge: "Боевой экзоскелет",
            color: "text-amber-600 font-semibold",
        };
    };

    const info = getStageInfo();

    return (
        <Card className="mb-4 overflow-hidden border border-slate-200/80 bg-white p-4 text-slate-800 shadow-sm rounded-2xl">
            <div className="flex items-center gap-5">
                {/* КОЛБА / СЛОЕНЫЙ ПИРОГ */}
                <div className="relative flex h-28 w-24 flex-shrink-0 items-center justify-center">
                    {/* Фоновый свет */}
                    <div
                        className="absolute inset-x-2 top-4 bottom-4 rounded-full pointer-events-none"
                        style={{
                            background: level >= 3
                                ? 'radial-gradient(circle, rgba(168, 85, 247, 0.25) 0%, transparent 70%)'
                                : 'radial-gradient(circle, rgba(6, 182, 212, 0.35) 0%, transparent 70%)',
                        }}
                    />

                    {/* Неоновый круг на 3-4 уровнях (вместо постамента) */}
                    {!isCapsuleVisible && (
                        <div className="absolute bottom-1 w-16 h-3 rounded-full bg-purple-500/30 blur-[3px] pointer-events-none" />
                    )}

                    {/* ПЕРСОНАЖ с анимацией левитации */}
                    <img
                        src={getStageAsset()}
                        alt="Pet Stage"
                        className="relative z-10 max-h-20 w-auto object-contain select-none pointer-events-none animate-pet-float"
                    />

                    {/* СЛОЙ МУТНОЙ ВОДЫ (только для 1 уровня) */}
                    {isMurky && (
                        <div
                            className="absolute inset-x-3 top-4 bottom-4 rounded-2xl pointer-events-none z-15 transition-all duration-700"
                            style={{
                                background: 'radial-gradient(ellipse at center, rgba(18, 48, 40, 0.92) 0%, rgba(10, 30, 24, 0.97) 100%)',
                                backdropFilter: `blur(${murkBlur}px)`,
                                opacity: murkOpacity,
                            }}
                        />
                    )}

                    {/* ПУЗЫРЬКИ */}
                    {isCapsuleVisible && (
                        <div className="absolute inset-0 overflow-hidden pointer-events-none z-16">
                            {BUBBLES.map((b, i) => (
                                <span
                                    key={i}
                                    className="capsule-bubble"
                                    style={{
                                        left: b.left,
                                        width: b.size,
                                        height: b.size,
                                        animationDuration: b.duration,
                                        animationDelay: b.delay,
                                    }}
                                />
                            ))}
                        </div>
                    )}

                    {/* КАРКАС КОЛБЫ (поверх всего) */}
                    {isCapsuleVisible && (
                        <img
                            src="/assets/pet/capsule.png"
                            alt="Capsule"
                            className="absolute inset-0 w-full h-full object-contain pointer-events-none z-20"
                        />
                    )}
                </div>

                {/* ПРАВАЯ ЧАСТЬ С ИНФОРМАЦИЕЙ */}
                <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span className={`text-xs uppercase tracking-wider ${info.color}`}>
                            {info.badge}
                        </span>
                        <span className="text-[12px] font-medium text-slate-500">
                            {completedToday}/{totalToday} задач
                        </span>
                    </div>

                    <div className="text-sm font-bold text-slate-800">{info.title}</div>

                    <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-[11px] text-slate-500 font-medium">
                            <span>{level === 1 ? 'Очистка раствора' : 'Стабильность биополя'}</span>
                            <span>{stability}%</span>
                        </div>
                        <Progress value={stability} className="h-2 bg-slate-100" />
                    </div>
                </div>
            </div>
        </Card>
    );
};