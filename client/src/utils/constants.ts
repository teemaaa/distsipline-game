// Game level constants
export const LEVEL_NAMES = [
  "Первый уровень",
  "Исследователь",
  "Систематик",
  "Организатор",
  "Эффективный планировщик",
  "Мастер времени",
  "Супер-организатор",
  "Стратег продуктивности",
  "Лидер продуктивности",
  "Гуру продуктивности"
];


// Требуемое количество выполненных задач для каждого уровня
// Формула: level * level * 7 (leveltasks7 = levellevel7)
export const LEVEL_TASKS_REQUIRED = [7, 28, 63, 112, 175, 252, 343, 448, 567, 700];

// Требуемое количество дней для каждого уровня
// Уровень 1: 7 дней, Уровень 2: 14 дней, и т.д. (+7 дней на каждый уровень)
export const LEVEL_DAYS_REQUIRED = [7, 14, 21, 28, 35, 42, 49, 56, 63, 70];

// Награда в монетах за каждый уровень (по 100 монет)
export const LEVEL_POINTS = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100];

export const DUEL_TYPE = {
  INDIVIDUAL: "individual",
  TEAM: "team"
} as const;

export const DUEL_TYPE_LABELS = {
  [DUEL_TYPE.INDIVIDUAL]: "Индивидуальная",
  [DUEL_TYPE.TEAM]: "Командная"
};

export const DUEL_STATUS = {
  OPEN: "open",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  CANCELLED: "cancelled"
} as const;

export const DUEL_STATUS_LABELS = {
  [DUEL_STATUS.OPEN]: "Открыта",
  [DUEL_STATUS.IN_PROGRESS]: "В процессе",
  [DUEL_STATUS.COMPLETED]: "Завершена",
  [DUEL_STATUS.CANCELLED]: "Отменена"
};

export const MAX_INDIVIDUAL_DUEL_PARTICIPANTS = 5;
export const MAX_TEAM_DUEL_PARTICIPANTS = 20;

export const STARS_TO_COINS_RATE = 50;