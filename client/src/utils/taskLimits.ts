/**
 * Утилиты для управления ограничениями задач на основе уровня пользователя
 */

/**
 * Рассчитывает максимальное количество задач, которое может создать пользователь
 * на основе уровня по формуле level*level*7
 * @param level Уровень пользователя
 * @returns Максимальное количество задач
 */
export function calculateMaxTasksForLevel(level: number): number {
  return level * level * 7;
}

/**
 * Проверяет, может ли пользователь создать новую задачу
 * @param currentTaskCount Текущее количество задач пользователя
 * @param userLevel Уровень пользователя
 * @returns Объект с информацией о возможности создания задачи
 */
export function canCreateTask(currentTaskCount: number, userLevel: number): { 
  canCreate: boolean; 
  maxTasks: number;
  remainingTasks: number;
} {
  const maxTasks = calculateMaxTasksForLevel(userLevel);
  const remainingTasks = maxTasks - currentTaskCount;
  
  return {
    canCreate: currentTaskCount < maxTasks,
    maxTasks,
    remainingTasks
  };
}

/**
 * Форматирует сообщение об ограничении задач
 * @param userLevel Уровень пользователя
 * @param currentTaskCount Текущее количество задач
 * @returns Строка с информацией об ограничении
 */
export function getTaskLimitMessage(userLevel: number, currentTaskCount: number): string {
  const { canCreate, maxTasks, remainingTasks } = canCreateTask(currentTaskCount, userLevel);
  
  if (canCreate) {
    return `У вас осталось ${remainingTasks} ${getPluralForm(remainingTasks, 'задача', 'задачи', 'задач')} из ${maxTasks} возможных на вашем уровне (${userLevel}).`;
  } else {
    return `Вы достигли максимального количества задач (${maxTasks}) для вашего уровня (${userLevel}). Повысьте уровень или завершите существующие задачи, чтобы создать новые.`;
  }
}

/**
 * Возвращает правильную форму слова в зависимости от числа
 * @param n Число
 * @param form1 Форма для 1, 21, 31 и т.д.
 * @param form2 Форма для 2-4, 22-24 и т.д.
 * @param form5 Форма для 0, 5-20, 25-30 и т.д.
 * @returns Правильная форма слова
 */
export function getPluralForm(n: number, form1: string, form2: string, form5: string): string {
  const lastDigit = n % 10;
  const lastTwoDigits = n % 100;
  
  if (lastDigit === 1 && lastTwoDigits !== 11) {
    return form1;
  } else if ([2, 3, 4].includes(lastDigit) && ![12, 13, 14].includes(lastTwoDigits)) {
    return form2;
  } else {
    return form5;
  }
}

/**
 * Получает компонент уведомления с информацией о лимите задач
 * @param userLevel Уровень пользователя
 * @param currentTaskCount Текущее количество задач
 * @returns Объект с заголовком, сообщением и типом уведомления
 */
export function getTaskLimitNotification(userLevel: number, currentTaskCount: number): {
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error';
} {
  const { canCreate, maxTasks, remainingTasks } = canCreateTask(currentTaskCount, userLevel);
  
  if (!canCreate) {
    return {
      title: 'Лимит задач достигнут',
      message: `Вы достигли максимального количества задач (${maxTasks}) для вашего уровня (${userLevel}). Повысьте уровень или завершите существующие задачи, чтобы создать новые.`,
      type: 'error'
    };
  } else if (remainingTasks <= 3) {
    return {
      title: 'Приближение к лимиту задач',
      message: `У вас осталось всего ${remainingTasks} ${getPluralForm(remainingTasks, 'задача', 'задачи', 'задач')} из ${maxTasks} возможных на вашем уровне (${userLevel}).`,
      type: 'warning'
    };
  } else {
    return {
      title: 'Информация о лимите задач',
      message: `У вас осталось ${remainingTasks} ${getPluralForm(remainingTasks, 'задача', 'задачи', 'задач')} из ${maxTasks} возможных на вашем уровне (${userLevel}).`,
      type: 'info'
    };
  }
}