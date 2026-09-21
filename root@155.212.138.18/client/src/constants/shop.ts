// Типы предметов в магазине
export enum ShopItemType {
  EMOJI = 'emoji',
  BADGE = 'badge',
  SPECIAL = 'special',
  PROTECTION = 'protection'
}

// Тип для эмодзи
export interface ShopEmoji {
  id: number;
  name: string;
  symbol: string;
  description?: string;
  price: number;
}

// Тип для значков
export interface ShopBadge {
  id: number;
  name: string;
  icon: string;
  description?: string;
  price: number;
}

// Тип для специальных предметов (полная версия игры)
export interface SpecialItem {
  id: string;
  name: string;
  description: string;
  price: number;
  rublePrice?: number;
  isSpecial: boolean;
}

// Тип для защиты от сброса прогресса
export interface ProtectionItem {
  id: string;
  name: string;
  description: string;
  price: number;
  icon: string;
}

// Список доступных эмодзи
export const SHOP_EMOJIS: ShopEmoji[] = [
  { id: 1, name: "Звезда", symbol: "⭐", price: 3 },
  { id: 2, name: "Огонь", symbol: "🔥", price: 3 },
  { id: 3, name: "Ракета", symbol: "🚀", price: 5 },
  { id: 4, name: "Трофей", symbol: "🏆", price: 10 },
  { id: 5, name: "Алмаз", symbol: "💎", price: 15 },
  { id: 6, name: "Корона", symbol: "👑", price: 20 },
  { id: 7, name: "Мозг", symbol: "🧠", price: 5 },
  { id: 8, name: "Книга", symbol: "📚", price: 3 },
  { id: 9, name: "Молния", symbol: "⚡", price: 5 },
  { id: 10, name: "Мускул", symbol: "💪", price: 3 },
  { id: 11, name: "Часы", symbol: "⏰", price: 3 },
  { id: 12, name: "Сердце", symbol: "❤️", price: 3 },
];

// Список доступных значков
export const SHOP_BADGES: ShopBadge[] = [
  { id: 1, name: "Продуктивный", icon: "award", description: "Значок для самых продуктивных", price: 15 },
  { id: 2, name: "Дисциплина", icon: "shield", description: "Значок дисциплинированности", price: 20 },
  { id: 3, name: "Мастер", icon: "star", description: "Значок для мастеров своего дела", price: 30 },
  { id: 4, name: "Чемпион", icon: "trophy", description: "Значок для чемпионов", price: 40 },
  { id: 5, name: "Гений", icon: "brain", description: "Для настоящих интеллектуалов", price: 25 },
  { id: 6, name: "Лидер", icon: "crown", description: "Значок для лидеров", price: 35 },
  { id: 7, name: "Premium", icon: "crown", description: "Эксклюзивный золотой значок премиум-пользователя (выдается при покупке полной версии игры)", price: 0 },
  { id: 8, name: "Великий", icon: "award-star", description: "Эксклюзивный значок, который отмечает самых великих игроков. Отображается в профиле и дуэлях.", price: 2000 },
];

// Список специальных предметов
export const SPECIAL_ITEMS: SpecialItem[] = [
  {
    id: "full_game",
    name: "Полная версия игры",
    description: "Разблокирует все возможности игры: доступ ко всем уровням без ограничений, +500 монет в подарок, ускоренное открытие достижений и эксклюзивный значок Premium",
    price: 0,
    rublePrice: 9999,
    isSpecial: true
  },
];

// Список товаров защиты
export const PROTECTION_ITEMS: ProtectionItem[] = [
  {
    id: "level_reset_protection",
    name: "Защита от сброса уровня",
    description: "Позволяет один раз пропустить день без сброса прогресса на текущем уровне",
    price: 250,
    icon: "shield-check"
  },
  {
    id: "level_reset_protection", 
    name: "Защита от сброса уровня",
    description: "Защищает от сброса прогресса уровня один раз при пропуске дня",
    price: 250,
    icon: "shield-check"
  },
];

// Все предметы магазина
export const ALL_SHOP_ITEMS = [
  ...SPECIAL_ITEMS.map(item => ({ ...item, type: ShopItemType.SPECIAL })),
  ...SHOP_EMOJIS.map(emoji => ({ ...emoji, type: ShopItemType.EMOJI })),
  ...SHOP_BADGES.map(badge => ({ ...badge, type: ShopItemType.BADGE })),
  ...PROTECTION_ITEMS.map(item => ({ ...item, type: ShopItemType.PROTECTION })),
];