import React, { useState } from 'react';
import { PokemonIncubator } from '@/components/PokemonIncubator';
import { Button } from '@/components/ui/button';

export const IncubatorPreview = () => {
    const [level, setLevel] = useState(1);
    const [completed, setCompleted] = useState(1);
    const total = 4;

    return (
        <div className="max-w-md mx-auto p-4 space-y-6 pt-10">
            <h1 className="text-xl font-bold text-center">Превью Инкубатора</h1>

            {/* Сам компонент */}
            <PokemonIncubator level={level} completedToday={completed} totalToday={total} />

            {/* Панель управления для теста */}
            <div className="bg-slate-50 border p-4 rounded-xl space-y-4 text-sm">
                <div>
                    <label className="font-semibold block mb-1">Уровень (Стадия): {level}</label>
                    <div className="grid grid-cols-4 gap-2">
                        {[1, 2, 3, 4].map((lvl) => (
                            <Button
                                key={lvl}
                                size="sm"
                                variant={level === lvl ? 'default' : 'outline'}
                                onClick={() => setLevel(lvl)}
                            >
                                Lvl {lvl}
                            </Button>
                        ))}
                    </div>
                </div>

                <div>
                    <label className="font-semibold block mb-1">Выполнено задач: {completed} из {total}</label>
                    <div className="flex gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCompleted(Math.max(0, completed - 1))}
                        >
                            -1 Задача
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCompleted(Math.min(total, completed + 1))}
                        >
                            +1 Задача
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
};