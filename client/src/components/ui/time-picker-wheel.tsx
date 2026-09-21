import React, { useState, useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface TimePickerWheelProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}

/**
 * Компонент барабана для выбора времени
 */
export function TimePickerWheel({
  value,
  onChange,
  min = 0,
  max = 5,
  step = 1,
    stepValues = [0, 1, 5, 15, 30, 60],
  className
}: TimePickerWheelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startValue, setStartValue] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);

  // Создаем массив значений для барабана
  const values: number[] = [];
  for (let i = min; i <= max; i += step) {
    values.push(i);
  }

  // Находим индекс текущего значения
  const currentIndex = values.indexOf(value) !== -1 ? values.indexOf(value) : 0;

  // Количество видимых элементов до и после текущего
  const visibleItems = 3;

  // Получаем видимый диапазон значений
  const getVisibleValues = (): (number | null)[] => {
    const result: (number | null)[] = [];
    
    // Добавляем элементы до текущего
    for (let i = currentIndex - visibleItems; i < currentIndex; i++) {
      if (i >= 0) {
        result.push(values[i]);
      } else {
        // Циклический перебор для начала списка
        result.push(null);
      }
    }
    
    // Добавляем текущий элемент
    result.push(values[currentIndex]);
    
    // Добавляем элементы после текущего
    for (let i = currentIndex + 1; i <= currentIndex + visibleItems; i++) {
      if (i < values.length) {
        result.push(values[i]);
      } else {
        // Циклический перебор для конца списка
        result.push(null);
      }
    }
    
    return result;
  };

  const visibleValues = getVisibleValues();

  // Обработчики перетаскивания для мобильных устройств
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(true);
    setStartY(e.touches[0].clientY);
    setStartValue(value);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.preventDefault();
    
    const deltaY = e.touches[0].clientY - startY;
    const deltaValue = Math.round(deltaY / 30); // 30px на элемент
    
    let newValue = startValue - deltaValue;
    newValue = Math.max(min, Math.min(max, newValue));
    
    // Округляем до ближайшего шага
    newValue = Math.round(newValue / step) * step;
    
    if (newValue !== value) {
      onChange(newValue);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
  };

  // Обработчики перетаскивания для десктопа
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setIsDragging(true);
    setStartY(e.clientY);
    setStartValue(value);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    e.preventDefault();
    
    const deltaY = e.clientY - startY;
    const deltaValue = Math.round(deltaY / 30); // 30px на элемент
    
    let newValue = startValue - deltaValue;
    newValue = Math.max(min, Math.min(max, newValue));
    
    // Округляем до ближайшего шага
    newValue = Math.round(newValue / step) * step;
    
    if (newValue !== value) {
      onChange(newValue);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  // Обработчик колеса мыши
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    
    const delta = e.deltaY > 0 ? -step : step;
    let newValue = value + delta;
    
    newValue = Math.max(min, Math.min(max, newValue));
    onChange(newValue);
  };

  // Очистка обработчиков при размонтировании
  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  // Функция для получения русского склонения слова "минута"
  // Функция для получения русского склонения слова "минута"
const getMinutesLabel = (num: number) => {
  if (num === 0) return 'во время события';
  if (num === 1) return 'минута';
  if (num >= 2 && num <= 4) return 'минуты';
  if ((num >= 5 && num <= 20) || num % 10 === 0 || (num % 10 >= 5 && num % 10 <= 9)) return 'минут';
  return 'минуты';
};

  return (
    <div className={cn("relative w-full overflow-hidden h-[180px] select-none", className)}>
      <div 
        ref={containerRef}
        style={{top: "-80px"}}
        className="absolute left-0 w-full h-full flex flex-col items-center"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onWheel={handleWheel}
      >
        {visibleValues.map((val, index) => {
          const isCurrent = index === visibleItems;
          const distance = Math.abs(index - visibleItems);
          
          // Пропускаем null значения
          if (val === null) return <div key={`empty-${index}`} style={{height: "40px", flexShrink: "0"}}></div>;
          
          return (
            <div
              key={`value-${val}`}
              style={{height: "40px", flexShrink: "0"}}
              className={cn(
                "flex items-center justify-center transition-all duration-150 cursor-grab",
                "font-medium text-lg",
                isCurrent ? "text-xl font-bold opacity-100 scale-110" : 
                  distance === 1 ? "opacity-70 scale-100" : 
                  distance === 2 ? "opacity-40 scale-90" : "opacity-20 scale-80"
              )}
              onClick={() => {
                if (!isCurrent) {
                  onChange(val);
                }
              }}
            >
              {val === 0 ? getMinutesLabel(val) : `${stepValues[val]} ${getMinutesLabel(stepValues[val])}`}
            </div>
          );
        })}
      </div>
      
      {/* Индикатор выбранного значения */}
      <div style={{top: "40px"}} className="absolute left-0 w-full h-[40px] pointer-events-none flex items-center justify-center">
        <div style={{height: "100%"}} className="absolute w-full bg-primary/10 border-y border-primary/20 rounded-md"></div>
      </div>
    </div>
  );
}

export default TimePickerWheel;