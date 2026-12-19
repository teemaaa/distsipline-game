import {pgTable, text, serial, integer, boolean, timestamp, json, date, decimal, jsonb} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
  skipLevelReset: boolean("skipLevelReset").notNull().default(false), // Флаг для пропуска сброса прогресса уровня
  telegram_id: text("telegram_id").primaryKey(),
  username: text("username").notNull(),
  level: integer("level").notNull().default(0),
  days_completed: integer("days_completed").notNull().default(0),
  coins: integer("coins").notNull().default(0),
  nickname: text("nickname"),
  language: text("language").notNull().default("ru"),
  earned_points: integer("earned_points").notNull().default(0),
  rubles: integer("rubles").default(0),
  notifications_enabled: boolean("notifications_enabled").notNull().default(false),
  notifications_settings: json("notifications_settings").default('{}'),
  medals: json("medals").$type<number[]>().default([]),
  consecutive_days: integer("consecutive_days").notNull().default(0),
  referral_code: text("referral_code"), // Уникальный код реферала
  referred_by: text("referred_by").references(() => users.telegram_id), // ID пользователя, пригласившего текущего
  notification_time: integer("notification_time").default(30), // Время уведомления о задаче в минутах (по умолчанию 30)
  current_wallpaper_id: integer("current_wallpaper_id"), // ID текущих обоев пользователя
  custom_wallpaper_enabled: boolean("custom_wallpaper_enabled").notNull().default(false), // Разрешено ли пользователю устанавливать собственные обои
  allLevelsUnlocked: boolean("allLevelsUnlocked").notNull().default(false),
  hasFullAccess: boolean("hasFullAccess").default(false),
  isFullGamePaid: boolean("isFullGamePaid").default(false), // Флаг для разблокировки всех уровнейоса уровня
  is_great: boolean("is_great").notNull().default(false), // Флаг "Великий" для пользователей, купивших все эмодзи и значки
  custom_wallpaper_url: text("custom_wallpaper_url"), // URL пользовательских обоев, если они установлены
  avatar_url: text("avatar_url"), // URL-адрес фото профиля пользователя
  is_blocked: boolean("is_blocked").notNull().default(false), // Флаг блокировки пользователя
  first_level_demo_days: integer("first_level_demo_days").default(0), // Оставшиеся дни пробного доступа к 1 уровню
  is_vip: boolean().notNull().default(false),
  visited: boolean().notNull().default(false),
  timezone_offset: integer("timezone_offset").notNull().default(-180),
  pending_streak_rescue: boolean("pending_streak_rescue").notNull().default(false),
  shield_used_in_level: boolean("shield_used_in_level").notNull().default(false)
});

export const admins = pgTable("admins", {
  telegram_id: text("telegram_id").primaryKey(),
  username: text("username").notNull(),
});

export const user_robokassa_payments = pgTable("user_robokassa_payments", {
  inv_id: text("inv_id").primaryKey(),
  previous_inv_id: text("previous_inv_id"),
  user_telegram_id: text("user_telegram_id").notNull(),
  amount: integer("amount").notNull(),
  description: text("description"),
  recurrent: boolean("recurrent").notNull().default(false),
  payment_date: timestamp("payment_date").notNull().defaultNow(),
});

export const promo = pgTable("promo", {
  code: text("code").primaryKey(),
  type: text("type").notNull().default("vip"),
  activate: text("activate").notNull().default(false),
  user_telegram_id: text("user_telegram_id"),
});

// Реляции пользователей для реферальной системы
export const usersRelations = relations(users, ({ one, many }) => ({
  referrer: one(users, {
    relationName: "referrer_relation",
    fields: [users.referred_by],
    references: [users.telegram_id]
  }),
  referrals: many(users, {
    relationName: "referrals_relation",
    fields: [users.telegram_id],
    references: [users.referred_by]
  }),
  tasks: many(tasks, {
    relationName: "user_tasks",
    fields: [users.telegram_id],
    references: [tasks.userId]
  }),
  activities: many(activities, {
    relationName: "user_activities",
    fields: [users.telegram_id], 
    references: [activities.userId]
  }),
  userAchievements: many(user_achievements, {
    relationName: "user_achievements_relation",
    fields: [users.telegram_id],
    references: [user_achievements.userId]
  }),
  wallpapers: many(user_wallpapers, {
    relationName: "user_wallpapers_relation",
    fields: [users.telegram_id],
    references: [user_wallpapers.userId]
  })
}));

export const tasks = pgTable("tasks", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  title: text("title").notNull(),
  description: text("description"),
  status: text("status").notNull().default("pending"), // 'pending', 'completed', 'cancelled'
  priority: text("priority").notNull().default("medium"), // 'low', 'medium', 'high'
  deadline: timestamp("deadline"),
  notify_before: integer("notify_before").default(30), // Количество минут для уведомления перед дедлайном
  notification_sent: boolean("notification_sent").default(false), // Было ли отправлено уведомление
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

// Реляции для задач
export const tasksRelations = relations(tasks, ({ one }) => ({
  user: one(users, {
    relationName: "task_user",
    fields: [tasks.userId],
    references: [users.telegram_id],
  }),
}));

export const auth_logs = pgTable("auth_logs", {
  id: serial("id").primaryKey(),
  telegramUserId: text("telegramUserId").notNull().references(() => users.telegram_id),
  action: text("action").notNull(),
  ipAddress: text("ipAddress"),
  status: text("status").notNull(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const activities = pgTable("activities", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  type: text("type").notNull(), // 'task_completed', 'achievement_unlocked', 'level_up', 'referral_added', etc.
  description: text("description").notNull(),
  pointsEarned: integer("pointsEarned").default(0),
  coinsEarned: integer("coinsEarned").default(0),
  createdAt: timestamp("createdAt").notNull().defaultNow(),
});

// Реляции для активностей
export const activitiesRelations = relations(activities, ({ one }) => ({
  user: one(users, {
    relationName: "activity_user",
    fields: [activities.userId],
    references: [users.telegram_id],
  }),
}));

export const achievements = pgTable("achievements", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").notNull(),
  requiredCount: integer("requiredCount").notNull(),
  requiredLevel: integer("requiredLevel").notNull().default(0), // Минимальный уровень для разблокировки достижения
  category: text("category").notNull().default("general"), // Категория достижения: "general", "tasks", "duels", "social", и т.д.
  type: text("type"),
  rewardCoins: integer("rewardCoins")
});

export const user_achievements = pgTable("user_achievements", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  achievementId: integer("achievementId").notNull().references(() => achievements.id),
  progress: integer("progress").notNull().default(0),
  completed: boolean("completed").notNull().default(false),
  completedAt: timestamp("completedAt"),
  coins_collected: boolean("coinscollected").notNull().default(false),
});

// Реляции для достижений пользователей
export const userAchievementsRelations = relations(user_achievements, ({ one }) => ({
  user: one(users, {
    relationName: "achievement_user",
    fields: [user_achievements.userId],
    references: [users.telegram_id],
  }),
  achievement: one(achievements, {
    relationName: "user_achievement",
    fields: [user_achievements.achievementId],
    references: [achievements.id],
  }),
}));

// Таблица для хранения рефералов
export const referrals = pgTable("referrals", {
  id: serial("id").primaryKey(),
  referrer_id: text("referrer_id").notNull().references(() => users.telegram_id),
  referred_id: text("referred_id").notNull().references(() => users.telegram_id),
  created_at: timestamp("created_at").notNull().defaultNow(),
  rewarded: boolean("rewarded").notNull().default(false), // Флаг базовой награды (50 монет)
  premium_purchase: boolean("premium_purchase").default(false), // Купил ли реферал премиум
  premium_rewarded: boolean("premium_rewarded").default(false), // Выдано ли вознаграждение за премиум покупку (5000 рублей)
});

// Реляции для рефералов
export const referralsRelations = relations(referrals, ({ one }) => ({
  referrer: one(users, {
    relationName: "referral_referrer",
    fields: [referrals.referrer_id],
    references: [users.telegram_id],
  }),
  referred: one(users, {
    relationName: "referral_referred",
    fields: [referrals.referred_id],
    references: [users.telegram_id],
  }),
}));

// Таблица для дуэлей
export const duels = pgTable("duels", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  challenger_id: text("challenger_id").notNull().references(() => users.telegram_id),
  opponent_id: text("opponent_id").references(() => users.telegram_id),
  status: text("status").notNull().default("pending"), // 'pending', 'accepted', 'in_progress', 'completed', 'cancelled'
  stake: integer("stake").notNull().default(0), // Ставка в монетах для входа в дуэль
  prize_pool: integer("prize_pool").notNull().default(0), // Общий призовой фонд дуэли
  type: text("type").notNull().default("individual"), // 'individual', 'team'
  participants: jsonb("participants").$type<string[]>().default([]), // Список ID участников
  team_a: jsonb("team_a").$type<string[]>().default([]), // Участники команды A для командных дуэлей
  team_b: jsonb("team_b").$type<string[]>().default([]), // Участники команды B для командных дуэлей
  required_level: integer("required_level").notNull().default(1), // Минимальный уровень для участия
  condition_type: text("condition_type").notNull().default("tasks"), // 'tasks', 'stars', 'days'
  condition_value: integer("condition_value").notNull().default(3), // Значение условия для победы
  participant_progress: json("participant_progress").$type<Record<string, number>>().default({}), // Прогресс каждого участника
  winner_id: text("winner_id").references(() => users.telegram_id), // ID победителя (для индивидуальных) или null
  winning_team: text("winning_team"), // 'team_a' или 'team_b' для командных дуэлей
  is_public: boolean("is_public").notNull().default(true), // Публичная ли дуэль (видна всем)
  created_at: timestamp("created_at").notNull().defaultNow(),
  starts_at: timestamp("starts_at"), // Когда начинается дуэль (может быть отложенный старт)
  ends_at: timestamp("ends_at"), // Срок завершения дуэли
  accepted_at: timestamp("accepted_at"),
  completed_at: timestamp("completed_at"),
  participant_last_activity: json("participant_last_activity").$type<Record<string, timestamp>>().default({})
});

// Реляции для дуэлей
export const duelsRelations = relations(duels, ({ one }) => ({
  challenger: one(users, {
    relationName: "duel_challenger",
    fields: [duels.challenger_id],
    references: [users.telegram_id],
  }),
  opponent: one(users, {
    relationName: "duel_opponent",
    fields: [duels.opponent_id],
    references: [users.telegram_id],
  }),
  winner: one(users, {
    relationName: "duel_winner",
    fields: [duels.winner_id],
    references: [users.telegram_id],
  }),
}));

// Таблица для игровых уровней
export const game_levels = pgTable("game_levels", {
  id: serial("id").primaryKey(),
  level: integer("level").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  days_required: integer("days_required").notNull(),
  tasks_per_day: integer("tasks_per_day").notNull().default(1), // Сколько задач нужно выполнять в день
  points_reward: integer("points_reward").notNull(),
  coins_cost: integer("coins_cost").notNull().default(0), // Стоимость разблокировки уровня в монетах
  is_active: boolean("is_active").notNull().default(true),
  created_at: timestamp("created_at").notNull().defaultNow(),
});
export const gameLevels = game_levels;

// Таблица для прогресса пользователей по уровням
export const user_game_progress = pgTable("user_game_progress", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  levelId: integer("levelId").notNull().references(() => game_levels.id),
  progress_days: integer("progress_days").notNull().default(0),
  stars_earned: integer("stars_earned").notNull().default(0),
  completed: boolean("completed").notNull().default(false),
  completed_at: timestamp("completed_at"),
  levelStartDate: timestamp("levelStartDate"),
  created_at: timestamp("created_at").notNull().defaultNow(),
  saved_day: timestamp("saved_day"),
  shield_used_in_level: boolean("shield_used_in_level").notNull().default(false),
  pending_streak_rescue: boolean("pending_streak_rescue").notNull().default(false)
});

// Реляции для игровых уровней и прогресса
export const userGameProgressRelations = relations(user_game_progress, ({ one }) => ({
  user: one(users, {
    relationName: "game_progress_user",
    fields: [user_game_progress.userId],
    references: [users.telegram_id],
  }),
  level: one(game_levels, {
    relationName: "game_progress_level",
    fields: [user_game_progress.levelId],
    references: [game_levels.id],
  }),
}));

// Таблица для сезонов рейтингов
export const rating_seasons = pgTable("rating_seasons", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  start_date: timestamp("start_date").notNull(),
  end_date: timestamp("end_date").notNull(),
  is_active: boolean("is_active").notNull().default(true),
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Таблица для индивидуальных рейтингов пользователей
export const user_ratings = pgTable("user_ratings", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  seasonId: integer("seasonId").notNull().references(() => rating_seasons.id),
  points: integer("points").notNull().default(0),
  duel_wins: integer("duel_wins").notNull().default(0),
  duel_losses: integer("duel_losses").notNull().default(0),
  tasks_completed: integer("tasks_completed").notNull().default(0),
  rank: integer("rank"),
  updated_at: timestamp("updated_at").notNull().defaultNow(),
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Таблица для командных рейтингов
export const team_ratings = pgTable("team_ratings", {
  id: serial("id").primaryKey(),
  teamId: text("teamId").notNull(), // ID команды (генерируется из участников)
  seasonId: integer("seasonId").notNull().references(() => rating_seasons.id),
  points: integer("points").notNull().default(0),
  duel_wins: integer("duel_wins").notNull().default(0),
  duel_losses: integer("duel_losses").notNull().default(0),
  members: json("members").$type<string[]>().notNull(), // Список ID участников команды
  rank: integer("rank"),
  updated_at: timestamp("updated_at").notNull().defaultNow(),
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Реляции для рейтингов пользователей
export const userRatingsRelations = relations(user_ratings, ({ one }) => ({
  user: one(users, {
    relationName: "user_ratings",
    fields: [user_ratings.userId],
    references: [users.telegram_id],
  }),
  season: one(rating_seasons, {
    relationName: "season_user_ratings",
    fields: [user_ratings.seasonId],
    references: [rating_seasons.id],
  }),
}));

// Реляции для командных рейтингов
export const teamRatingsRelations = relations(team_ratings, ({ one }) => ({
  season: one(rating_seasons, {
    relationName: "season_team_ratings",
    fields: [team_ratings.seasonId],
    references: [rating_seasons.id],
  }),
}));

// Таблица для обоев
export const wallpapers = pgTable("wallpapers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  image_url: text("image_url").notNull(),
  required_level: integer("required_level").notNull().default(1), // Минимальный уровень для доступа к обоям
  is_premium: boolean("is_premium").notNull().default(false), // Платные обои или нет
  price: integer("price").notNull().default(0), // Цена в монетах, если платные
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Таблица для пользовательских обоев
export const user_wallpapers = pgTable("user_wallpapers", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  wallpaperId: integer("wallpaperId").notNull().references(() => wallpapers.id),
  purchased_at: timestamp("purchased_at").notNull().defaultNow(),
  is_active: boolean("is_active").notNull().default(false), // Установлены ли эти обои
});

// Реляции для обоев
export const userWallpapersRelations = relations(user_wallpapers, ({ one }) => ({
  user: one(users, {
    relationName: "user_wallpapers",
    fields: [user_wallpapers.userId],
    references: [users.telegram_id],
  }),
  wallpaper: one(wallpapers, {
    relationName: "wallpaper_relation",
    fields: [user_wallpapers.wallpaperId],
    references: [wallpapers.id],
  }),
}));

// Таблица для эмодзи
export const emojis = pgTable("emojis", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull(), // Сам эмодзи-символ
  description: text("description"),
  price: integer("price").notNull().default(3), // Цена в монетах
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Таблица для значков
export const badges = pgTable("badges", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull(), // Название иконки или путь к файлу
  description: text("description"),
  price: integer("price").notNull().default(5), // Цена в монетах
  created_at: timestamp("created_at").notNull().defaultNow(),
});

// Таблица для купленных пользователем эмодзи
export const user_emojis = pgTable("user_emojis", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  emojiId: integer("emojiId").notNull().references(() => emojis.id),
  purchased_at: timestamp("purchased_at").notNull().defaultNow(),
  is_active: boolean("is_active").notNull().default(false), // Установлен ли этот эмодзи пользователем
});

// Таблица для купленных пользователем значков
export const user_badges = pgTable("user_badges", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  badgeId: integer("badgeId").notNull().references(() => badges.id),
  purchased_at: timestamp("purchased_at").notNull().defaultNow(),
  is_active: boolean("is_active").notNull().default(false), // Отображается ли значок в профиле
});

// Реляции для эмодзи пользователей
export const userEmojisRelations = relations(user_emojis, ({ one }) => ({
  user: one(users, {
    relationName: "user_emojis",
    fields: [user_emojis.userId],
    references: [users.telegram_id],
  }),
  emoji: one(emojis, {
    relationName: "emoji_relation",
    fields: [user_emojis.emojiId],
    references: [emojis.id],
  }),
}));

// Реляции для значков пользователей
export const userBadgesRelations = relations(user_badges, ({ one }) => ({
  user: one(users, {
    relationName: "user_badges",
    fields: [user_badges.userId],
    references: [users.telegram_id],
  }),
  badge: one(badges, {
    relationName: "badge_relation",
    fields: [user_badges.badgeId],
    references: [badges.id],
  }),
}));

// Таблица для отслеживания пользователей, купивших полную версию игры
export const full_game_purchases = pgTable("full_game_purchases", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  amount: integer("amount").notNull().default(9999), // Сумма покупки в рублях
  transaction_id: text("transaction_id").notNull(), // ID транзакции платежной системы
  purchased_at: timestamp("purchased_at").notNull().defaultNow(),
  start_at: timestamp("start_at").notNull().defaultNow(),
  end_at: timestamp("end_at"),

});

// Таблица блога создателя

export const blog = pgTable("blog", {
  message_id: integer("message_id").primaryKey(),
  text: text("text"),
  video: text("video"),
  image: text("image"),
  video_note: text("video_note"),
  media_group_id: text("media_group_id"),
  date: timestamp("date").notNull().defaultNow(),
  pinned: boolean("pinned").notNull().default(false),
  likes: integer("likes").notNull().default(0),
  dislikes: integer("dislikes").notNull().default(0),
})

// Реляции для покупок полной игры
export const fullGamePurchasesRelations = relations(full_game_purchases, ({ one }) => ({
  user: one(users, {
    relationName: "user_game_purchases",
    fields: [full_game_purchases.userId],
    references: [users.telegram_id],
  }),
}));

// Таблица для транзакций кошелька
export const wallet_transactions = pgTable("wallet_transactions", {
  id: serial("id").primaryKey(),
  userId: text("userId").notNull().references(() => users.telegram_id),
  type: text("type").notNull(), // 'deposit', 'withdraw', 'exchange', 'bonus'
  amount: integer("amount").notNull(),
  status: text("status").notNull().default("completed"), // 'pending', 'completed', 'failed', 'cancelled'
  transaction_id: text("transaction_id"), // ID транзакции во внешней платежной системе
  description: text("description"),
  created_at: timestamp("created_at").notNull().defaultNow(),
  updated_at: timestamp("updated_at"),
});

// Реляции для транзакций кошелька
export const walletTransactionsRelations = relations(wallet_transactions, ({ one }) => ({
  user: one(users, {
    relationName: "user_wallet_transactions",
    fields: [wallet_transactions.userId],
    references: [users.telegram_id],
  }),
}));

// Таблица для хранения заявок на вывод средств
export const withdrawals = pgTable("withdrawals", {
  id: serial("id").primaryKey(),
  userId: text("userid").notNull().references(() => users.telegram_id),
  amount: integer("amount").notNull(),
  card_number: text("card_number").notNull(),
  card_holder: text("card_holder").notNull(),
  status: text("status").notNull().default("pending"), // 'pending', 'completed', 'rejected'
  comment: text("comment"),
  created_at: timestamp("created_at").notNull().defaultNow(),
  completed_at: timestamp("completed_at"),
});

export const mailings = pgTable("mailings", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().default(`Рассылка без названия`),
  type: text("type").notNull().default("by_subscriber_list"),
  start_date: timestamp("start_date"),
  period: integer("period").notNull().default(24),
  trigger: text("trigger"),
  is_active: boolean().notNull().default(false)
});

export const mailing_messages = pgTable("mailing_messages", {
  id: serial("id").primaryKey(),
  mailing_id: integer("mailing_id").notNull().references(() => mailings.id),
  text: text("text").notNull(),
  order: integer("order").notNull().default(1),
  image_link: text("image_link"),
  video_link: text("video_link"),
});

export const user_mailings = pgTable("user_mailings", {
  id: serial("id").primaryKey(),
  user_id: text("user_id").notNull().references(() => users.telegram_id),
  mailing_id: integer("mailing_id").notNull().references(() => mailings.id),
  count_of_sent: integer("count_of_sent").notNull().default(0),
  last_sent_time: timestamp('last_sent_time')
})

// Реляции для заявок на вывод средств
export const withdrawalsRelations = relations(withdrawals, ({ one }) => ({
  user: one(users, {
    relationName: "user_withdrawals",
    fields: [withdrawals.userId],
    references: [users.telegram_id],
  }),
}));

export const insertWalletTransactionSchema = createInsertSchema(wallet_transactions).omit({ 
  id: true, 
  created_at: true, 
  updated_at: true 
});

export const insertWithdrawalSchema = createInsertSchema(withdrawals).omit({
  id: true,
  created_at: true, 
  completed_at: true,
  status: true
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;

export type WalletTransaction = typeof wallet_transactions.$inferSelect;
export type InsertWalletTransaction = z.infer<typeof insertWalletTransactionSchema>;

export type Withdrawal = typeof withdrawals.$inferSelect;
export type InsertWithdrawal = z.infer<typeof insertWithdrawalSchema>;

export type Task = typeof tasks.$inferSelect;
export type InsertTask = z.infer<typeof insertTaskSchema>;

export type Activity = typeof activities.$inferSelect;
export type InsertActivity = z.infer<typeof insertActivitySchema>;

export type Achievement = typeof achievements.$inferSelect;
export type InsertAchievement = z.infer<typeof insertAchievementSchema>;

export type UserAchievement = typeof user_achievements.$inferSelect;
export type InsertUserAchievement = z.infer<typeof insertUserAchievementSchema>;

export type Referral = typeof referrals.$inferSelect;
export type InsertReferral = z.infer<typeof insertReferralSchema>;

export type Duel = typeof duels.$inferSelect;
export type InsertDuel = z.infer<typeof insertDuelSchema>;

export type GameLevel = typeof game_levels.$inferSelect;
export type InsertGameLevel = z.infer<typeof insertGameLevelSchema>;

export type UserGameProgress = typeof user_game_progress.$inferSelect;
export type InsertUserGameProgress = z.infer<typeof insertUserGameProgressSchema>;

export type RatingSeason = typeof rating_seasons.$inferSelect;
export type InsertRatingSeason = z.infer<typeof insertRatingSeasonSchema>;

export type UserRating = typeof user_ratings.$inferSelect;
export type InsertUserRating = z.infer<typeof insertUserRatingSchema>;

export type TeamRating = typeof team_ratings.$inferSelect;
export type InsertTeamRating = z.infer<typeof insertTeamRatingSchema>;

export type Wallpaper = typeof wallpapers.$inferSelect;
export type InsertWallpaper = z.infer<typeof insertWallpaperSchema>;

export type UserWallpaper = typeof user_wallpapers.$inferSelect;
export type InsertUserWallpaper = z.infer<typeof insertUserWallpaperSchema>;

export type Emoji = typeof emojis.$inferSelect;
export type InsertEmoji = z.infer<typeof insertEmojiSchema>;

export type Badge = typeof badges.$inferSelect;
export type InsertBadge = z.infer<typeof insertBadgeSchema>;

export type UserEmoji = typeof user_emojis.$inferSelect;
export type InsertUserEmoji = z.infer<typeof insertUserEmojiSchema>;

export type UserBadge = typeof user_badges.$inferSelect;
export type InsertUserBadge = z.infer<typeof insertUserBadgeSchema>;

export type FullGamePurchase = typeof full_game_purchases.$inferSelect;
export type InsertFullGamePurchase = z.infer<typeof insertFullGamePurchaseSchema>;

// Insert schemas
export const insertUserSchema = createInsertSchema(users);
// Модифицируем схему задач, чтобы правильно обрабатывать строковые даты
export const insertTaskSchema = createInsertSchema(tasks)
  .omit({ id: true, createdAt: true })
  .extend({
    deadline: z.string().nullable().optional().transform((val) => val ? new Date(val) : null),
    completedAt: z.string().nullable().optional().transform((val) => val ? new Date(val) : null),
  });
export const insertActivitySchema = createInsertSchema(activities).omit({ id: true, createdAt: true });
export const insertAchievementSchema = createInsertSchema(achievements).omit({ id: true });
export const insertUserAchievementSchema = createInsertSchema(user_achievements).omit({ id: true });
export const insertReferralSchema = createInsertSchema(referrals).omit({ id: true, created_at: true });
// Базовая схема вставки для дуэлей
const baseDuelSchema = createInsertSchema(duels).omit({ id: true, created_at: true, accepted_at: true, completed_at: true });

// Расширенная схема с обработкой даты ends_at
export const insertDuelSchema = baseDuelSchema.extend({
  ends_at: z.string().nullable().transform(val => val ? new Date(val) : null),
});
export const insertGameLevelSchema = createInsertSchema(game_levels).omit({ id: true, created_at: true });
export const insertUserGameProgressSchema = createInsertSchema(user_game_progress).omit({ id: true, created_at: true, completed_at: true });
export const insertRatingSeasonSchema = createInsertSchema(rating_seasons).omit({ id: true, created_at: true });
export const insertUserRatingSchema = createInsertSchema(user_ratings).omit({ id: true, created_at: true, updated_at: true });
export const insertTeamRatingSchema = createInsertSchema(team_ratings).omit({ id: true, created_at: true, updated_at: true });
export const insertWallpaperSchema = createInsertSchema(wallpapers).omit({ id: true, created_at: true });
export const insertUserWallpaperSchema = createInsertSchema(user_wallpapers).omit({ id: true, purchased_at: true });
export const insertEmojiSchema = createInsertSchema(emojis).omit({ id: true, created_at: true });
export const insertBadgeSchema = createInsertSchema(badges).omit({ id: true, created_at: true });
export const insertUserEmojiSchema = createInsertSchema(user_emojis).omit({ id: true, purchased_at: true });
export const insertUserBadgeSchema = createInsertSchema(user_badges).omit({ id: true, purchased_at: true });
export const insertFullGamePurchaseSchema = createInsertSchema(full_game_purchases).omit({ id: true, purchased_at: true });
