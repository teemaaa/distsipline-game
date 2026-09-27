import {
  users, admins, tasks, activities, achievements, user_achievements, referrals, duels,
  game_levels, user_game_progress, rating_seasons, user_ratings, team_ratings,
  wallpapers, user_wallpapers, emojis, badges, promo, user_emojis, user_badges, full_game_purchases,
  wallet_transactions, withdrawals, mailings, user_mailings,
  type User, type InsertUser, type Task, type InsertTask,
  type Activity, type InsertActivity, type Achievement, type InsertAchievement,
  type UserAchievement, type InsertUserAchievement, type Referral, type InsertReferral,
  type Duel, type InsertDuel, type GameLevel, type InsertGameLevel,
  type UserGameProgress, type InsertUserGameProgress, type RatingSeason, type InsertRatingSeason,
  type UserRating, type InsertUserRating, type TeamRating, type InsertTeamRating,
  type Wallpaper, type InsertWallpaper, type UserWallpaper, type InsertUserWallpaper,
  type Emoji, type InsertEmoji, type Badge, type InsertBadge,
  type UserEmoji, type InsertUserEmoji, type UserBadge, type InsertUserBadge,
  type FullGamePurchase, type InsertFullGamePurchase,
  type WalletTransaction, type InsertWalletTransaction,
  type Withdrawal, type InsertWithdrawal, blog
} from "@shared/schema";

import { db, pool } from "./db";

import {eq, desc, and, sql, isNull, not, or, gte, lte} from "drizzle-orm";
import { generateReferralCode } from "@shared/utils";
import {getStartForClientDay} from "./utils/timezone.ts";

type Admin = { telegram_id: string; username: string };

export interface IStorage {
  // User methods
  getUserByTelegramId(telegramId: string): Promise<User | undefined>;
  getAdminByTelegramId(telegramId: string): Promise<Admin | undefined>;
  createUser(user: InsertUser): Promise<User>;
  createAdmin(admin: Admin): Promise<Admin>;
  updateUser(telegramId: string, updates: Partial<Omit<User, "telegram_id">>): Promise<User | undefined>;
  updateUserLevel(telegramId: string, newLevel: number): Promise<User | undefined>;
  getUserByReferralCode(referralCode: string): Promise<User | undefined>;
  getUsersWithNotificationsEnabled(): Promise<User[]>;
  getUserDuelStats(userId: string): Promise<{
    totalDuels: number;
    activeDuels: number;
    winCount: number;
    lossCount: number;
    winRate: number;
  }>;
  
  // Task methods
  getTasks(userId: string): Promise<Task[]>;
  getTaskById(id: number): Promise<Task | undefined>;
  createTask(task: InsertTask): Promise<Task>;
  updateTask(id: number, updates: Partial<Omit<Task, "id">>): Promise<Task | undefined>;
  deleteTask(id: number): Promise<boolean>;
  getTasksNeedingNotification(): Promise<Task[]>;
  getTodayTasks(): Promise<Task[]>;
  getRecentTasks(limit?: number): Promise<(Task & { username: string, nickname: string | null })[]>;
  
  // Activity methods
  getActivities(userId: string, limit?: number): Promise<Activity[]>;
  createActivity(activity: InsertActivity): Promise<Activity>;
  
  // Achievement methods
  getAchievements(): Promise<Achievement[]>;
  getUserAchievements(userId: string): Promise<(UserAchievement & { achievement: Achievement })[]>;
  getAvailableAchievements(userLevel: number): Promise<Achievement[]>;
  getUserAchievementsWithAvailable(userId: string): Promise<(UserAchievement & { achievement: Achievement })[]>;
  updateUserAchievement(userId: string, achievementId: number, progress: number): Promise<UserAchievement | undefined>;
  updateLevelRelatedAchievements(userId: string, newLevel: number): Promise<void>;
  updateTasksRelatedAchievements(userId: string): Promise<void>;
  updateTaskCreationAchievements(userId: string): Promise<void>;
  updateDuelParticipationAchievements(userId: string): Promise<void>;
  updateDuelWinAchievements(userId: string): Promise<void>;
  updateTeamDuelAchievements(userId: string): Promise<void>;
  updateGameSectionExplorationAchievement(userId: string): Promise<void>;
  
  // Referral methods
  getReferrals(userId: string): Promise<(Referral & { user: User })[]>;
  addReferral(referrerId: string, referredId: string): Promise<Referral>;
  generateReferralCode(userId: string): Promise<string>;
  // checkPremiumReferralReward(referredId: string): Promise<boolean>;
  updateReferralPremiumStatus(referralId: number, premium_purchase: boolean, premium_rewarded?: boolean): Promise<Referral | undefined>;
  
  // Duel methods
  getDuels(userId: string): Promise<Duel[]>;
  getAllPublicDuels(): Promise<Duel[]>;
  getAllActiveDuels(): Promise<Duel[]>;
  getDuelById(id: number): Promise<Duel | undefined>;
  createDuel(duel: InsertDuel): Promise<Duel>;
  updateDuel(id: number, updates: Partial<Omit<Duel, "id">>): Promise<Duel | undefined>;
  deleteDuel(id: number): Promise<boolean>;
  getActiveDuels(userId: string): Promise<Duel[]>;
  getPendingDuels(userId: string): Promise<Duel[]>;
  getCompletedDuels(userId: string): Promise<Duel[]>;
  joinDuel(duelId: number, userId: string, team?: 'team_a' | 'team_b'): Promise<Duel | undefined>;
  leaveDuel(duelId: number, userId: string): Promise<Duel | undefined>;
  updateDuelProgress(duelId: number, userId: string, progress: number): Promise<Duel | undefined>;
  completeDuel(duelId: number, winnerId?: string, winningTeam?: string): Promise<Duel | undefined>;
  getUserDuelStats(userId: string): Promise<{
    totalDuels: number;
    activeDuels: number;
    winCount: number;
    lossCount: number;
    winRate: number;
  }>;
  getDuelParticipantDetails(duelId: number): Promise<Record<string, User>>;
  
  // Wallet and Withdrawal methods
  getUserWithdrawals(userId: string): Promise<Withdrawal[]>;
  getWithdrawalById(id: number): Promise<Withdrawal | undefined>;
  createWithdrawal(data: Omit<Withdrawal, 'id' | 'created_at' | 'completed_at'>): Promise<Withdrawal>;
  updateWithdrawal(id: number, data: Partial<Withdrawal>): Promise<Withdrawal | undefined>;
  updateWalletTransactionByType(userId: string, type: string, amount: number, status: string, description?: string): Promise<void>;
  createWalletTransaction(data: InsertWalletTransaction): Promise<WalletTransaction>;
  getUserWalletTransactions(userId: string): Promise<WalletTransaction[]>;
  
  // Game Level methods
  getGameLevels(): Promise<GameLevel[]>;
  getGameLevelById(id: number): Promise<GameLevel | undefined>;
  getGameLevelByLevel(level: number): Promise<GameLevel | undefined>;
  createGameLevel(gameLevel: InsertGameLevel): Promise<GameLevel>;
  updateGameLevel(id: number, updates: Partial<Omit<GameLevel, "id">>): Promise<GameLevel | undefined>;
  
  // User Game Progress methods
  getUserGameProgress(userId: string): Promise<(UserGameProgress & { level: GameLevel })[]>;
  getUserLevelProgress(userId: string, levelId: number): Promise<UserGameProgress | undefined>;
  updateUserGameProgress(userId: string, levelId: number, progress: number, saved_day?: Date): Promise<UserGameProgress | undefined>;
  resetUserGameProgress(userId: string, levelId: number): Promise<UserGameProgress | undefined>;
  completeUserGameLevel(userId: string, levelId: number): Promise<UserGameProgress | undefined>;
  convertStarsToCoins(userId: string, starsAmount: number): Promise<boolean>;
  
  // Rating Season methods
  getSeasons(): Promise<RatingSeason[]>;
  getCurrentSeason(): Promise<RatingSeason | undefined>;
  getSeasonById(id: number): Promise<RatingSeason | undefined>;
  createSeason(season: InsertRatingSeason): Promise<RatingSeason>;
  updateSeason(id: number, updates: Partial<Omit<RatingSeason, "id">>): Promise<RatingSeason | undefined>;
  
  // User Rating methods
  getUserRatings(userId: string, seasonId?: number): Promise<UserRating[]>;
  getUserRatingInSeason(userId: string, seasonId: number): Promise<UserRating | undefined>;
  updateUserRating(userId: string, seasonId: number, updates: Partial<Omit<UserRating, "id" | "userId" | "seasonId">>): Promise<UserRating | undefined>;
  incrementUserDuelWin(userId: string, seasonId: number, pointsToAdd: number): Promise<UserRating | undefined>;
  incrementUserDuelLoss(userId: string, seasonId: number): Promise<UserRating | undefined>;
  getTopUserRatings(seasonId: number, limit?: number): Promise<(UserRating & { user: User })[]>;
  recalculateUserRanks(seasonId: number): Promise<void>;
  
  // Team Rating methods
  getTeamRatings(teamId: string, seasonId?: number): Promise<TeamRating[]>;
  getTeamRatingInSeason(teamId: string, seasonId: number): Promise<TeamRating | undefined>;
  getOrCreateTeamRating(teamMembers: string[], seasonId: number): Promise<TeamRating>;
  updateTeamRating(teamId: string, seasonId: number, updates: Partial<Omit<TeamRating, "id" | "teamId" | "seasonId">>): Promise<TeamRating | undefined>;
  incrementTeamDuelWin(teamId: string, seasonId: number, pointsToAdd: number): Promise<TeamRating | undefined>;
  incrementTeamDuelLoss(teamId: string, seasonId: number): Promise<TeamRating | undefined>;
  getTopTeamRatings(seasonId: number, limit?: number): Promise<TeamRating[]>;
  recalculateTeamRanks(seasonId: number): Promise<void>;
  
  // Wallpaper methods
  getWallpapers(): Promise<Wallpaper[]>;
  getWallpapersByLevel(level: number): Promise<Wallpaper[]>;
  getWallpaperById(id: number): Promise<Wallpaper | undefined>;
  createWallpaper(wallpaper: InsertWallpaper): Promise<Wallpaper>;
  getUserWallpapers(userId: string): Promise<(UserWallpaper & { wallpaper: Wallpaper })[]>;
  purchaseWallpaper(userId: string, wallpaperId: number): Promise<UserWallpaper | undefined>;
  setActiveWallpaper(userId: string, wallpaperId: number): Promise<UserWallpaper | undefined>;
  enableCustomWallpaper(userId: string): Promise<User | undefined>;
  setCustomWallpaper(userId: string, imageUrl: string): Promise<User | undefined>;
  
  // Shop methods - Emoji
  getEmojis(): Promise<Emoji[]>;
  getEmojiById(id: number): Promise<Emoji | undefined>;
  getUserEmojis(userId: string): Promise<(UserEmoji & { emoji: Emoji })[]>;
  getUserEmoji(userId: string, emojiId: number): Promise<UserEmoji | undefined>;
  doesUserOwnEmoji(userId: string, emojiId: number): Promise<boolean>;
  addUserEmoji(userEmoji: InsertUserEmoji): Promise<UserEmoji>;
  updateUserEmoji(userId: string, emojiId: number, updates: Partial<Omit<UserEmoji, "id" | "userId" | "emojiId">>): Promise<UserEmoji | undefined>;
  resetActiveEmojis(userId: string): Promise<void>;
  
  // Shop methods - Badge
  getBadges(): Promise<Badge[]>;
  getBadgeById(id: number): Promise<Badge | undefined>;
  getUserBadges(userId: string): Promise<(UserBadge & { badge: Badge })[]>;
  getUserBadge(userId: string, badgeId: number): Promise<UserBadge | undefined>;
  doesUserOwnBadge(userId: string, badgeId: number): Promise<boolean>;
  addUserBadge(userBadge: InsertUserBadge): Promise<UserBadge>;
  updateUserBadge(userId: string, badgeId: number, updates: Partial<Omit<UserBadge, "id" | "userId" | "badgeId">>): Promise<UserBadge | undefined>;
  resetActiveBadges(userId: string): Promise<void>;
  
  // Shop methods - Full Game
  hasUserPurchasedFullGame(userId: string): Promise<boolean>;
  addFullGamePurchase(purchase: InsertFullGamePurchase): Promise<FullGamePurchase>;
  
  // Wallet methods
  getUserWalletTransactions(userId: string, limit?: number): Promise<WalletTransaction[]>;
  createWalletTransaction(transaction: InsertWalletTransaction): Promise<WalletTransaction>;
  depositToWallet(userId: string, amount: number, description?: string, transactionId?: string): Promise<WalletTransaction>;
  withdrawFromWallet(userId: string, amount: number, description?: string, transactionId?: string): Promise<WalletTransaction>;
  exchangeCoinsToRubles(userId: string, coins: number): Promise<WalletTransaction>;
  
  // Withdrawals methods
  createWithdrawalRequest(withdrawal: InsertWithdrawal): Promise<Withdrawal>;
  getUserWithdrawals(userId: string): Promise<Withdrawal[]>;
  getWithdrawalById(id: number): Promise<Withdrawal | undefined>;
  updateWithdrawalStatus(id: number, status: string, comment?: string): Promise<Withdrawal | undefined>;
}

export class DatabaseStorage implements IStorage {
  // User methods
  async getUserByTelegramId(telegramId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.telegram_id, telegramId));
    if (!user) return undefined;
    if (user.allLevelsUnlocked) {
      const fullGamePurchases = await db.select().from(full_game_purchases).where(eq(full_game_purchases.userId, telegramId));
      if (fullGamePurchases && fullGamePurchases.length > 0) {
        const fullGameEndDate =
          [...fullGamePurchases].sort((a, b) => (new Date(a.end_at as string) > new Date(b.end_at as string) ? -1 : 1))[0]
            .end_at;
        user['fullGameEndDate'] = fullGameEndDate;
      }
    }
    return user;
  }

  async getAdminByTelegramId(telegramId: string): Promise<Admin | undefined> {
    const [admin] = await db.select().from(admins).where(eq(admins.telegram_id, telegramId));
    return admin;
  }

  async createUser(user: InsertUser): Promise<User> {
    try {
      console.log(`[STORAGE] Создание нового пользователя: ${user.telegram_id}`);
      
      // Генерируем реферальный код для нового пользователя
      if (!user.referral_code) {
        user.referral_code = generateReferralCode(user.telegram_id);
      }
      
      // Вставляем нового пользователя
      console.log(`[STORAGE] Вставка пользователя в БД: ${JSON.stringify(user)}`);
      const [newUser] = await db.insert(users).values(user).returning();
      console.log(`[STORAGE] Пользователь создан успешно: ${user.telegram_id}`);
      
      // Добавляем стандартные обои для нового пользователя
      try {
        // Получаем базовые обои (id=1)
        const baseWallpaper = await this.getWallpaperById(1);
        if (baseWallpaper) {
          // Добавляем запись в таблицу user_wallpapers
          await db.insert(user_wallpapers).values({
            userId: user.telegram_id,
            wallpaperId: baseWallpaper.id,
            purchased_at: new Date(),
            is_active: true
          });
          console.log(`[STORAGE] Стандартные обои добавлены пользователю: ${user.telegram_id}`);
        } else {
          console.warn(`[STORAGE] Базовые обои с ID=1 не найдены. Пропускаем добавление обоев пользователю: ${user.telegram_id}`);
        }
      } catch (error) {
        console.error(`[STORAGE] Ошибка при добавлении стандартных обоев для пользователя ${user.telegram_id}:`, error);
        // Ошибка добавления обоев не должна блокировать создание пользователя
      }
      
      return newUser;
    } catch (error) {
      console.error(`[STORAGE] Критическая ошибка при создании пользователя ${user.telegram_id}:`, error);
      throw error; // Пробрасываем ошибку выше для обработки
    }
  }

  async createAdmin(admin: Admin): Promise<Admin> {
    try {
      console.log(`[STORAGE] Создание нового администратора: ${admin.telegram_id}`);

      // Вставляем нового админа
      console.log(`[STORAGE] Вставка админа в БД: ${JSON.stringify(admin)}`);
      const [newAdmin] = await db.insert(admins).values(admin).returning();
      console.log(`[STORAGE] Админ создан успешно: ${admin.telegram_id}`);
      return newAdmin;
    } catch (error) {
      console.error(`[STORAGE] Критическая ошибка при создании админа ${admin.telegram_id}:`, error);
      throw error; // Пробрасываем ошибку выше для обработки
    }
  }

  async updateUser(telegramId: string, updates: Partial<Omit<User, "telegram_id">>): Promise<User | undefined> {
    // Если обновление содержит изменение количества монет, проверяем достижения
    if (updates.coins !== undefined) {
      // Получаем текущего пользователя для сравнения
      const currentUser = await this.getUserByTelegramId(telegramId);
      
      if (currentUser) {
        // Если новое значение монет больше предыдущего, обновляем достижения
        // Или если это первое обновление монет
        if (!currentUser.coins || updates.coins > currentUser.coins) {
          // Обновляем достижения асинхронно, не блокируя основной поток
          this.updateEconomicAchievements(telegramId, 'coins', updates.coins)
            .catch(err => {
              console.error('Ошибка при обновлении достижений по монетам:', err);
            });
        }
      }
    }
    
    // Если обновление содержит изменение количества рублей, также проверяем достижения
    if (updates.rubles !== undefined && updates.rubles !== null) {
      // Получаем текущего пользователя для сравнения
      const currentUser = await this.getUserByTelegramId(telegramId);
      
      if (currentUser) {
        // Если новое значение рублей больше предыдущего, обновляем достижения
        // Или если это первое обновление рублей
        if (!currentUser.rubles || updates.rubles > currentUser.rubles) {
          // Обновляем достижения асинхронно, не блокируя основной поток
          this.updateEconomicAchievements(telegramId, 'rubles', updates.rubles)
            .catch(err => {
              console.error('Ошибка при обновлении достижений по рублям:', err);
            });
        }
      }
    }
    
    // Выполняем обновление пользователя
    const [updatedUser] = await db
      .update(users)
      .set(updates)
      .where(eq(users.telegram_id, telegramId))
      .returning();
    
    return updatedUser;
  }
  
  async updateUserLevel(telegramId: string, newLevel: number): Promise<User | undefined> {
    // Получаем текущего пользователя
    const user = await this.getUserByTelegramId(telegramId);
    
    if (!user) {
      return undefined;
    }
    
    // Обновляем уровень пользователя
    const [updatedUser] = await db
      .update(users)
      .set({ level: newLevel })
      .where(eq(users.telegram_id, telegramId))
      .returning();
    
    // Создаем запись об активности
    await this.createActivity({
      userId: telegramId,
      type: 'level_up',
      description: `Повышен уровень до ${newLevel}`,
      pointsEarned: 0
    });
    
    return updatedUser;
  }
  
  async getUserByReferralCode(referralCode: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.referral_code, referralCode));
    return user;
  }
  
  async getUsersWithNotificationsEnabled(): Promise<User[]> {
    // Получаем всех пользователей с включенными уведомлениями и ненулевым telegram_id
    return db
      .select()
      .from(users)
      .where(
        and(
          eq(users.notifications_enabled, true),
          not(isNull(users.telegram_id))
        )
      );
  }

  // Task methods
  async getTasks(userId: string): Promise<Task[]> {
    return db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(desc(tasks.createdAt));
  }

  async getTaskById(id: number): Promise<Task | undefined> {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, id));
    return task;
  }

  async createTask(task: InsertTask): Promise<Task> {
    const [newTask] = await db.insert(tasks).values(task).returning();
    
    // Обновляем достижения, связанные с созданием задач
    this.updateTaskCreationAchievements(task.userId)
      .then(() => {
        console.log(`Обновлены достижения, связанные с созданием задач для пользователя ${task.userId}`);
      })
      .catch(err => {
        console.error('Ошибка при обновлении достижений:', err);
      });
    
    return newTask;
  }

  async updateTask(id: number, updates: Partial<Omit<Task, "id">>): Promise<Task | undefined> {
    const [updatedTask] = await db
      .update(tasks)
      .set(updates)
      .where(eq(tasks.id, id))
      .returning();
    
    // Если задача выполнена, обновляем достижения и проверяем реферальное вознаграждение
    if (updates.status === 'completed' && updatedTask) {
      const userId = updatedTask.userId;
      
      // Обновляем достижения, связанные с задачами
      this.updateTasksRelatedAchievements(userId)
        .then(() => {
          console.log(`Обновлены достижения, связанные с задачами для пользователя ${userId}`);
        })
        .catch(err => {
          console.error('Ошибка при обновлении достижений:', err);
        });
      
      // Проверяем, есть ли реферальная связь
      const user = await this.getUserByTelegramId(userId);
      
      // Если у пользователя есть реферер и он на 1 уровне, проверяем вознаграждение
      if (user && user.referred_by && user.level === 1) {
        // Проверяем, можно ли выдать вознаграждение
        this.checkReferralReward(userId)
          .then(rewarded => {
            if (rewarded) {
              console.log(`Выдано вознаграждение рефереру ${user.referred_by} за пользователя ${userId}`);
            }
          })
          .catch(err => {
            console.error('Ошибка при проверке реферального вознаграждения:', err);
          });
      }
    }
    
    return updatedTask;
  }

  async deleteTask(id: number): Promise<boolean> {
    const result = await db.delete(tasks).where(eq(tasks.id, id)).returning({ id: tasks.id });
    return result.length > 0;
  }
  
  async getTasksNeedingNotification(): Promise<Task[]> {
    const now = new Date();
    
    // Получаем задачи, у которых:
    // 1. Есть дедлайн
    // 2. Дедлайн еще не прошел или прошел совсем недавно (для уведомлений "ВО ВРЕМЯ СОБЫТИЯ")
    // 3. Уведомление еще не отправлено
    // 4. Задача не завершена (статус != 'completed')
    // 5. Время до дедлайна меньше или равно notify_before минут
    // 6. У пользователя включены уведомления (notifications_enabled = true)
    
    // Дополнительное логирование для отладки
    console.log(`[DEBUG] Проверка задач для уведомлений, текущее время: ${now.toISOString()}`);
    
    // Получаем список всех активных задач для дополнительной отладки
    const allActiveTasks = await db
      .select({
        id: tasks.id,
        title: tasks.title,
        deadline: tasks.deadline,
        notify_before: tasks.notify_before,
        notification_sent: tasks.notification_sent,
        status: tasks.status,
        userId: tasks.userId
      })
      .from(tasks)
      .where(and(
        not(isNull(tasks.deadline)),
        // Разрешаем задачи, дедлайн которых еще не прошел или прошел не более 2 минут назад (для уведомлений "ВО ВРЕМЯ СОБЫТИЯ")
        sql`${tasks.deadline} > NOW() - INTERVAL '2 minutes'`,
        not(eq(tasks.status, 'completed'))
      ));
    
    console.log(`[DEBUG] Всего активных задач с дедлайном: ${allActiveTasks.length}`);
    allActiveTasks.forEach(task => {
      if (task.deadline && task.notify_before !== null && task.notify_before !== undefined) {
        const deadline = new Date(task.deadline as Date);
        const notifyBefore = task.notify_before;
        const minutesUntil = Math.round((deadline.getTime() - now.getTime()) / 60000);
        
        // Особый случай для уведомлений "ВО ВРЕМЯ СОБЫТИЯ" (notify_before = 0)
        const shouldNotify = notifyBefore === 0
          ? (minutesUntil <= 1 && minutesUntil >= -1 && !task.notification_sent)
          : (now >= new Date(deadline.getTime() - notifyBefore * 60 * 1000) && !task.notification_sent);
        
        if (notifyBefore === 0) {
          console.log(`[DEBUG] Активная задача "ВО ВРЕМЯ СОБЫТИЯ": ${task.id}, "${task.title}", Дедлайн: ${deadline.toISOString()}, ` +
                     `Минут до/после события: ${minutesUntil}, ` + 
                     `Уведомление отправлено: ${task.notification_sent}, Статус: ${task.status}, ` +
                     `Требует уведомления: ${shouldNotify}`);
        } else {
          const notifyAt = new Date(deadline.getTime() - notifyBefore * 60 * 1000);
          console.log(`[DEBUG] Активная задача: ${task.id}, "${task.title}", Дедлайн: ${deadline.toISOString()}, ` +
                     `Уведомить за: ${notifyBefore} минут (в ${notifyAt.toISOString()}), ` + 
                     `Уведомление отправлено: ${task.notification_sent}, Статус: ${task.status}, ` +
                     `Требует уведомления: ${shouldNotify}`);
        }
      }
    });
    
    // Улучшенный запрос для более точного определения времени уведомления
    const result = await db
      .select({
        task: tasks,
        user: users
      })
      .from(tasks)
      .innerJoin(users, eq(tasks.userId, users.telegram_id))
      .where(and(
        not(isNull(tasks.deadline)),
        // Разрешаем задачи, дедлайн которых еще не прошел или прошел совсем недавно (для уведомлений "ВО ВРЕМЯ СОБЫТИЯ")
        sql`${tasks.deadline} > NOW() - INTERVAL '2 minutes'`,
        eq(tasks.notification_sent, false),
        not(eq(tasks.status, 'completed')),
        // Включаем проверку настроек уведомлений пользователя
        eq(users.notifications_enabled, true),
        // Обрабатываем два случая:
        or(
          // 1. Для уведомлений "ВО ВРЕМЯ СОБЫТИЯ" (notify_before = 0):
          // проверяем, что находимся в интервале от -1 до +1 минуты от времени события
          and(
            eq(tasks.notify_before, 0),
            sql`${tasks.deadline} BETWEEN NOW() - INTERVAL '1 minute' AND NOW() + INTERVAL '1 minute'`
          ),
          // 2. Для обычных уведомлений (notify_before > 0):
          // проверяем, что текущее время позже чем (время_дедлайна - notify_before минут)
          and(
            sql`${tasks.notify_before} > 0`,
            sql`NOW() >= ${tasks.deadline} - INTERVAL '1 minute' * ${tasks.notify_before}`
          )
        )
      ));
      
    // Подробный лог результатов запроса
    console.log(`[DEBUG] Найдено ${result.length} задач для уведомлений`);
    if (result.length > 0) {
      result.forEach(r => {
        const deadline = new Date(r.task.deadline as Date);
        const notifyBefore = r.task.notify_before;
        const minutesUntil = Math.round((deadline.getTime() - new Date().getTime()) / 60000);
        
        if (notifyBefore === 0) {
          console.log(`[DEBUG] Задача для уведомления "ВО ВРЕМЯ СОБЫТИЯ": ${r.task.id}, "${r.task.title}", ` +
                     `Дедлайн: ${deadline.toISOString()}, Минут до/после события: ${minutesUntil}`);
        } else {
          const notifyAt = new Date(deadline.getTime() - notifyBefore * 60 * 1000);
          console.log(`[DEBUG] Задача для уведомления: ${r.task.id}, "${r.task.title}", ` +
                     `Дедлайн: ${deadline.toISOString()}, Уведомить за: ${notifyBefore} минут (в ${notifyAt.toISOString()})`);
        }
      });
    }
    
    return result.map(r => ({...r.task, user: r.user}));
  }
  
  async getTodayTasks(): Promise<Task[]> {
    const user = await storage.getUserByTelegramId(telegramId);

    // Получаем текущую дату (начало дня)
    const today = getStartForClientDay(user);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    // Получаем задачи, у которых:
    // 1. Есть дедлайн
    // 2. Дедлайн сегодня (между началом дня и концом дня)
    // 3. Задача не завершена (статус != 'completed')
    // 4. Учитываем только задачи пользователей, у которых включены уведомления
    const result = await db
      .select({
        task: tasks,
        user: users
      })
      .from(tasks)
      .innerJoin(users, eq(tasks.userId, users.telegram_id))
      .where(and(
        not(isNull(tasks.deadline)),
        gte(tasks.deadline, today),
        lte(tasks.deadline, tomorrow),
        not(eq(tasks.status, 'completed')),
        eq(users.notifications_enabled, true)
      ));
      
    console.log(`[DEBUG] Найдено ${result.length} задач на сегодня для пользователей с включенными уведомлениями`);
    
    // Возвращаем задачи вместе с информацией о пользователе
    return result.map(r => ({...r.task, user: r.user}));
  }
  
  async getRecentTasks(limit: number = 20): Promise<(Task & { username: string, nickname: string | null })[]> {
    const results = await db
      .select({
        task: tasks,
        username: users.username,
        nickname: users.nickname
      })
      .from(tasks)
      .innerJoin(users, eq(tasks.userId, users.telegram_id))
      .orderBy(desc(tasks.createdAt))
      .limit(limit);
      
    return results.map(r => ({
      ...r.task,
      username: r.username,
      nickname: r.nickname
    }));
  }

  // Activity methods
  async getActivities(userId: string, limit: number = 10): Promise<Activity[]> {
    return db
      .select()
      .from(activities)
      .where(eq(activities.userId, userId))
      .orderBy(desc(activities.createdAt))
      .limit(limit);
  }
  
  async getAllActivities(limit: number = 20): Promise<(Activity & { username: string })[]> {
    const results = await db
      .select({
        activity: activities,
        username: users.username
      })
      .from(activities)
      .innerJoin(users, eq(activities.userId, users.telegram_id))
      .where(eq(activities.type, 'task_completed'))
      .orderBy(desc(activities.createdAt))
      .limit(limit);
      
    return results.map(r => ({
      ...r.activity,
      username: r.username
    }));
  }

  async createActivity(activity: InsertActivity): Promise<Activity> {
    // Добавляем активность
    const [newActivity] = await db.insert(activities).values({...activity, createdAt: new Date()}).returning();
    
    // Если активность содержит заработанные монеты, обновляем баланс пользователя
    if (activity.coinsEarned && activity.coinsEarned !== 0) {
      try {
        // Получаем текущего пользователя
        const user = await this.getUserByTelegramId(activity.userId);
        if (user) {
          // Обновляем баланс монет
          const newCoinsBalance = (user.coins || 0) + activity.coinsEarned;
          console.log(`Обновление баланса монет для ${activity.userId}:`, {
            текущий_баланс: user.coins || 0,
            добавлено_монет: activity.coinsEarned,
            новый_баланс: newCoinsBalance
          });
          
          // Обновляем пользователя с новым балансом
          await this.updateUser(activity.userId, {
            coins: newCoinsBalance
          });
        }
      } catch (error) {
        console.error('Ошибка при обновлении баланса монет:', error);
      }
    }

    // Подключаем пользователю рассылки по событию
    let trigger = null;
    if (activity.type.indexOf('full_game') === 0) {
      const fullGameUserPurchaseActivities = await db.select().from(full_game_purchases)
        .where(eq(full_game_purchases.userId, activity.userId));
      if (fullGameUserPurchaseActivities.length < 2) {
        trigger = 'full_game_purchase';

      }
    } else if (activity.type === 'registration') {
      trigger = 'registration';
    } else if (activity.type === 'payment' && activity.description.indexOf('первого уровня')) {
      trigger = 'first_level_purchase';
    }
    if (trigger) {

      // Проверяем, есть ли у пользователя рассылки, не актуальные для текущего триггера
      let antiTriggerMailings = [];
      if (trigger === 'first_level_purchase') {
        const result = await db.select().from(mailings)
          .where(eq(mailings.trigger, 'registration'))
        if (result) {
          antiTriggerMailings = [...result];
        }
      }
      if (trigger === 'full_game_purchase') {
        const result = await db.select().from(mailings)
          .where(or(eq(mailings.trigger, 'registration'), eq(mailings.trigger, 'first_level_purchase')))
        if (result) {
          antiTriggerMailings = [...result];
        }
      }

      // Удаляем у пользователя подписки, не актуальные для текущего триггера
      if (antiTriggerMailings.length !== 0) {
        for (let i = 0; i < antiTriggerMailings.length; i++) {
          await db.delete(user_mailings)
            .where(and(
              eq(user_mailings.mailing_id, antiTriggerMailings[i].id),
              eq(user_mailings.user_id, activity.userId)
            ))
        }
      }

      const triggerMailings = await db.select().from(mailings)
        .where(eq(mailings.trigger, trigger));
      if (triggerMailings) {
        for (let i = 0; i < triggerMailings.length; i++) {
          await db.insert(user_mailings)
            .values({
              mailing_id: triggerMailings[i].id,
              user_id: activity.userId,
            })
        }
      }
    }

    // Если активность связана с приобретением полной версии,
    // даём пользователю бейдж Премиум
    if (activity.type.indexOf('full_game') === 0) {
      try {
        const hasPremiumBadge = await storage.doesUserOwnBadge(activity.userId, 7);

        // Создаем премиум-значок, если его нет в системе
        if (!hasPremiumBadge) {
          await db
              .insert(badges)
              .values({
                id: 7,
                name: "Premium",
                icon: "crown",
                description: "Эксклюзивный значок премиум-версии игры",
                price: 0, // Бесплатный, так как выдается за покупку полной версии
              })
              .onConflictDoNothing();

          // Выдаем значок пользователю
          await storage.addUserBadge({
            userId: activity.userId,
            badgeId: 7,
            purchased_at: new Date(),
            is_active: true, // Автоматически активируем
          });
        }
      } catch (error) {
        console.error('Ошибка при добавлении бейджа:', error);
      }
    }
    
    return newActivity;
  }

  // Achievement methods
  async getAchievements(): Promise<Achievement[]> {
    return db.select().from(achievements);
  }

  // Получаем достижения, доступные для конкретного уровня пользователя
  async getAvailableAchievements(userLevel: number): Promise<Achievement[]> {
    return db
      .select()
      .from(achievements)
      .where(sql`${achievements.requiredLevel} <= ${userLevel}`)
      .orderBy(achievements.requiredLevel, achievements.category);
  }

  async getUserAchievements(userId: string): Promise<(UserAchievement & { achievement: Achievement })[]> {
    const userAchievementsWithDetails = await db
      .select({
        id: user_achievements.id,
        userId: user_achievements.userId,
        achievementId: user_achievements.achievementId,
        progress: user_achievements.progress,
        completed: user_achievements.completed,
        completedAt: user_achievements.completedAt,
        achievement: achievements
      })
      .from(user_achievements)
      .innerJoin(achievements, eq(user_achievements.achievementId, achievements.id))
      .where(eq(user_achievements.userId, userId));

    return userAchievementsWithDetails;
  }
  
  // Получаем все достижения для пользователя, включая те, которые доступны, но еще не начаты
  async getUserAchievementsWithAvailable(userId: string): Promise<(UserAchievement & { achievement: Achievement })[]> {
    // Сначала получаем информацию о пользователе для определения уровня
    const user = await this.getUserByTelegramId(userId);
    if (!user) return [];
    
    // Получаем все достижения, доступные для уровня пользователя
    const availableAchievements = await this.getAvailableAchievements(user.level);
    
    // Получаем текущие достижения пользователя
    const userAchievements = await this.getUserAchievements(userId);
    
    // Преобразуем в Map для быстрого поиска
    const userAchievementsMap = new Map(
      userAchievements.map(ua => [ua.achievementId, ua])
    );
    
    // Создаем результирующий массив, добавляя пользовательские достижения
    // или создавая новые записи для доступных, но еще не начатых достижений
    const result = availableAchievements.map(achievement => {
      const existingUserAchievement = userAchievementsMap.get(achievement.id);
      
      if (existingUserAchievement) {
        return existingUserAchievement;
      } else {
        // Создаем виртуальную запись для достижения, которого еще нет у пользователя
        return {
          id: 0, // ID будет присвоен при сохранении
          userId: userId,
          achievementId: achievement.id,
          progress: 0,
          completed: false,
          completedAt: null,
          coinsCollected: false, // Используем название колонки как в базе данных
          achievement: achievement
        };
      }
    });
    
    return result;
  }

  async updateUserAchievement(userId: string, achievementId: number, progress: number): Promise<UserAchievement | undefined> {
    // Check if user achievement exists
    const existing = await db
      .select()
      .from(user_achievements)
      .where(and(
        eq(user_achievements.userId, userId),
        eq(user_achievements.achievementId, achievementId)
      ));

    // Get achievement to check required count
    const [achievement] = await db
      .select()
      .from(achievements)
      .where(eq(achievements.id, achievementId));

    if (!achievement) return undefined;

    // Логируем для отладки, особенно для "Первый уровень"
    console.log(`[DEBUG] Обновление достижения ${achievement.name} для пользователя ${userId}: ${progress}/${achievement.requiredCount}`);

    const completed = progress >= achievement.requiredCount;
    const completedAt = completed ? new Date() : null;
    
    let userAchievement: UserAchievement | undefined;
    let justCompleted = false;

    if (existing.length > 0) {
      // Проверяем, только что ли достижение было выполнено
      justCompleted = completed && !existing[0].completed;
      
      // Логируем для отладки
      if (justCompleted) {
        console.log(`[DEBUG] Достижение ${achievement.name} только что выполнено! Progress: ${progress}, Required: ${achievement.requiredCount}`);
      }
      
      // Update existing record
      const [updated] = await db
        .update(user_achievements)
        .set({ 
          progress, 
          completed, 
          completedAt: justCompleted ? completedAt : existing[0].completedAt,
          // Автоматически отмечаем, что монеты собраны, если достижение только что выполнено
          coinscollected: justCompleted ? true : existing[0].coinscollected
        })
        .where(and(
          eq(user_achievements.userId, userId),
          eq(user_achievements.achievementId, achievementId)
        ))
        .returning();
      userAchievement = updated;
    } else {
      // Если достижение создается сразу как выполненное
      justCompleted = completed;
      
      // Логируем для отладки
      if (justCompleted) {
        console.log(`[DEBUG] Новое достижение ${achievement.name} создано как выполненное! Progress: ${progress}, Required: ${achievement.requiredCount}`);
      }
      
      // Create new record
      const [created] = await db
        .insert(user_achievements)
        .values({
          userId,
          achievementId,
          progress,
          completed,
          completedAt: completed ? completedAt : null,
          // Автоматически отмечаем, что монеты собраны, если достижение выполнено
          coinsCollected: completed
        })
        .returning();
      userAchievement = created;
    }
    
    // Если достижение только что выполнено, начисляем монеты
    if (justCompleted) {
      // Определяем награду за достижение
      let COINS_REWARD = achievement.rewardCoins || 20; // Используем указанную награду или 20 монет по умолчанию
      
      // Специальная проверка для достижения "Первый уровень"
      if (achievement.name === 'Первый уровень') {
        COINS_REWARD = 100; // Гарантируем награду в 100 монет
      }
      
      try {
        // Получаем текущего пользователя
        const user = await this.getUserByTelegramId(userId);
        if (user) {
          // Вычисляем новый баланс монет
          const newCoins = (user.coins || 0) + COINS_REWARD;
          
          // Обновляем баланс пользователя
          await this.updateUser(userId, {
            coins: newCoins
          });
          
          // Добавляем активность
          await db.insert(activities).values({
            userId: userId,
            type: 'achievement_coins_reward',
            description: `Получено ${COINS_REWARD} монет за достижение "${achievement.name}"`,
            coinsEarned: COINS_REWARD,
            createdAt: new Date()
          });
          
          console.log(`[DEBUG] Монеты автоматически начислены пользователю ${userId} за достижение ${achievement.name}. Новый баланс: ${newCoins}`);
        }
      } catch (error) {
        console.error('[ERROR] Ошибка при автоматическом начислении монет за достижение:', error);
      }
    }
    
    return userAchievement;
  }
  
  /**
   * Обновляет достижения пользователя, связанные с уровнем
   * Проверяет новые доступные достижения и обновляет существующие
   */
  async updateLevelRelatedAchievements(userId: string, newLevel: number): Promise<void> {
    // Получаем все достижения, доступные для нового уровня пользователя
    const availableAchievements = await this.getAvailableAchievements(newLevel);
    
    // Получаем текущие достижения пользователя
    const userAchievements = await this.getUserAchievements(userId);
    
    // Создаем Map для быстрого поиска
    const userAchievementsMap = new Map(
      userAchievements.map(ua => [ua.achievementId, ua])
    );
    
    // Проходим по всем доступным достижениям
    for (const achievement of availableAchievements) {
      // Проверяем, есть ли уже такое достижение у пользователя
      const existingAchievement = userAchievementsMap.get(achievement.id);
      
      if (existingAchievement) {
        // Если уже есть, обновляем доступность (если необходимо)
        if (achievement.requiredLevel <= newLevel && !existingAchievement.completed) {
          // Обновляем статус, если это достижение за уровень
          if (achievement.category === 'levels') {
            // Для достижений категории "levels" проверяем, достиг ли пользователь нужного уровня
            if (newLevel >= achievement.requiredCount) {
              await db
                .update(user_achievements)
                .set({
                  completed: true,
                  completedAt: new Date()
                })
                .where(eq(user_achievements.id, existingAchievement.id));
              
              // Создаем активность о получении достижения
              await this.createActivity({
                userId,
                type: 'achievement_unlocked',
                description: `Получено достижение "${achievement.name}"`,
                pointsEarned: 10, // Награда за достижение
                coinsEarned: achievement.rewardCoins || 20 // Монеты за достижение
              });
            }
          }
        }
      } else {
        // Если нет, создаем новое достижение для пользователя
        let completed = false;
        let progress = 0;
        
        // Если это достижение за уровень и пользователь уже достиг требуемого уровня
        if (achievement.category === 'levels' && newLevel >= achievement.requiredCount) {
          completed = true;
          progress = achievement.requiredCount;
        }
        
        await db
          .insert(user_achievements)
          .values({
            userId,
            achievementId: achievement.id,
            progress,
            completed,
            completedAt: completed ? new Date() : null
          });
          
        // Если достижение сразу выполнено, создаем активность
        if (completed) {
          await this.createActivity({
            userId,
            type: 'achievement_unlocked',
            description: `Получено достижение "${achievement.name}"`,
            pointsEarned: 10,
            coinsEarned: achievement.rewardCoins || 20 // Монеты за достижение
          });
        }
      }
    }
  }
  
  // Referral methods
  async getReferrals(userId: string): Promise<(Referral & { user: User })[]> {
    const res = await pool.query(`
      SELECT 
        r.id,
        r.referrer_id,
        r.referred_id,
        r.created_at,
        r.rewarded,
        r.premium_purchase,
        r.premium_rewarded,
        u.telegram_id,
        u.username,
        u.nickname,
        u.level,
        u."allLevelsUnlocked",
        u.coins,
        u.is_vip
      FROM referrals r
      INNER JOIN users u ON u.telegram_id = r.referred_id
      WHERE r.referrer_id = $1
      ORDER BY r.created_at DESC
    `, [String(userId)]);

    return res.rows.map(row => ({
      id: row.id,
      referrer_id: row.referrer_id,
      referred_id: row.referred_id,
      created_at: row.created_at,
      rewarded: row.rewarded,
      premium_purchase: row.premium_purchase,
      premium_rewarded: row.premium_rewarded,
      user: {
        telegram_id: row.telegram_id,
        username: row.username,
        nickname: row.nickname,
        level: row.level,
        allLevelsUnlocked: row["allLevelsUnlocked"],
        coins: row.coins,
        is_vip: row.is_vip
      } as unknown as User
    }));
  }
  
  async addReferral(referrerId: string, referredId: string): Promise<Referral> {
    console.log(`[REFERRALS] Добавление реферала ${referredId} для пользователя ${referrerId}`);
    
    // Проверяем, существует ли уже такая связь
    const existing = await db
      .select()
      .from(referrals)
      .where(and(
        eq(referrals.referrer_id, referrerId),
        eq(referrals.referred_id, referredId)
      ));
      
    if (existing.length > 0) {
      console.log(`[REFERRALS] Реферальная связь уже существует между ${referrerId} и ${referredId}`);
      return existing[0];
    }
    
    // Создаем новую запись в таблице рефералов
    const [newReferral] = await db
      .insert(referrals)
      .values({
        referrer_id: referrerId,
        referred_id: referredId,
        rewarded: false,
        premium_purchase: false,
        premium_rewarded: false
      })
      .returning();
      
    // Обновляем поле referred_by у приглашенного пользователя
    await db
      .update(users)
      .set({ referred_by: referrerId })
      .where(eq(users.telegram_id, referredId));
    
    console.log(`[REFERRALS] Успешно добавлен реферал ${referredId} для пользователя ${referrerId}`);
    
    // Обновляем достижения реферера, связанные с рефералами
    try {
      await this.updateReferralAchievements(referrerId);
      console.log(`[REFERRALS] Запущена проверка достижений за рефералов для пользователя ${referrerId}`);
    } catch (error) {
      console.error(`[REFERRALS] Ошибка при обновлении достижений за рефералов:`, error);
    }
    
    return newReferral;
  }
  
  // Метод для обновления статуса премиум-покупки и премиум-награды в реферальной связи
  async updateReferralPremiumStatus(referralId: number, premium_purchase: boolean, premium_rewarded?: boolean): Promise<Referral | undefined> {
    console.log(`[REFERRALS] Обновление премиум-статуса для реферальной связи ${referralId}: purchase=${premium_purchase}, rewarded=${premium_rewarded}`);
    
    const updateData: Partial<Referral> = {
      premium_purchase
    };
    
    // Если указан флаг премиум-награды, добавляем его в обновление
    if (premium_rewarded !== undefined) {
      updateData.premium_rewarded = premium_rewarded;
    }
    
    const [updatedReferral] = await db
      .update(referrals)
      .set(updateData)
      .where(eq(referrals.id, referralId))
      .returning();
      
    console.log(`[REFERRALS] Премиум-статус обновлен для реферальной связи ${referralId}`);
    return updatedReferral;
  }
  
  // Метод для проверки и выдачи премиум-награды за реферала
  // async checkPremiumReferralReward(referredId: string): Promise<boolean> {
  //   console.log(`[REFERRALS] Проверка и выдача премиум-награды за реферала ${referredId}`);
  //
  //   // Находим реферальную связь
  //   const [referral] = await db
  //     .select()
  //     .from(referrals)
  //     .where(eq(referrals.referred_id, referredId));
  //
  //   if (!referral) {
  //     console.log(`[REFERRALS] Реферальная связь не найдена для пользователя ${referredId}`);
  //     return false;
  //   }
  //
  //   // Проверяем, что премиум-награда еще не выдана
  //   if (referral.premium_rewarded) {
  //     console.log(`[REFERRALS] Премиум-награда уже выдана за реферала ${referredId}`);
  //     return false;
  //   }
  //
  //   // Получаем пользователя-реферала для проверки премиум-статуса
  //   const referredUser = await this.getUserByTelegramId(referredId);
  //   if (!referredUser || !referredUser.allLevelsUnlocked) {
  //     console.log(`[REFERRALS] У пользователя ${referredId} нет премиум-статуса`);
  //     return false;
  //   }
  //
  //   // Получаем пользователя-реферера для начисления награды
  //   const referrerId = referral.referrer_id;
  //   const referrerUser = await this.getUserByTelegramId(referrerId);
  //   if (!referrerUser) {
  //     console.log(`[REFERRALS] Реферер ${referrerId} не найден`);
  //     return false;
  //   }
  //
  //   // Транзакция для атомарного обновления нескольких таблиц
  //   return await db.transaction(async (tx) => {
  //     try {
  //       // Обновляем флаг premium_purchase
  //       await tx
  //         .update(referrals)
  //         .set({ premium_purchase: true })
  //         .where(eq(referrals.id, referral.id));
  //
  //       // Начисляем 5000 рублей рефереру
  //       const currentRubles = referrerUser.rubles || 0;
  //       await tx
  //         .update(users)
  //         .set({ rubles: currentRubles + 5000 })
  //         .where(eq(users.telegram_id, referrerId));
  //
  //       // Обновляем статус премиум-награды в реферальной связи
  //       await tx
  //         .update(referrals)
  //         .set({ premium_rewarded: true })
  //         .where(eq(referrals.id, referral.id));
  //
  //       // Создаем транзакцию в кошельке
  //       await tx
  //         .insert(wallet_transactions)
  //         .values({
  //           userId: referrerId,
  //           type: 'referral_reward',
  //           amount: 3333,
  //           status: 'completed',
  //           description: `Награда 3333₽ за премиум-реферала ${referredUser.username || referredId}`
  //         });
  //
  //       // Создаем активность для пользователя
  //       await tx
  //         .insert(activities)
  //         .values({
  //           userId: referrerId,
  //           type: 'referral_premium_reward',
  //           description: `Получена награда 3333₽ за премиум-пользователя ${referredUser.username || referredId}`,
  //           pointsEarned: 50,
  //           coinsEarned: 0
  //         });
  //
  //       console.log(`[REFERRALS] Успешно выдана премиум-награда рефереру ${referrerId} за пользователя ${referredId}`);
  //       return true;
  //     } catch (error) {
  //       console.error(`[REFERRALS] Ошибка при выдаче премиум-награды:`, error);
  //       return false;
  //     }
  //   });
  // }
  
  async checkReferralReward(referredId: string): Promise<boolean> {
    try {
      // Получаем информацию о реферале
      const referralInfo = await db
        .select()
        .from(referrals)
        .where(eq(referrals.referred_id, referredId))
        .limit(1);
        
      if (referralInfo.length === 0 || referralInfo[0].rewarded) {
        return false; // Нет записи о реферале или базовая награда уже выдана
      }
      
      // Проверяем уровень пользователя и количество выполненных задач
      const user = await this.getUserByTelegramId(referredId);
      if (!user || user.level !== 1) {
        return false; // Пользователь не на первом уровне
      }
      
      // Получаем количество выполненных задач
      const completedTasks = await db
        .select()
        .from(tasks)
        .where(and(
          eq(tasks.userId, referredId),
          eq(tasks.status, 'completed')
        ));
        
      // Если пользователь выполнил 3 или более задач, выдаем награду рефереру
      if (completedTasks.length >= 3) {
        const referrerId = referralInfo[0].referrer_id;
        
        // Получаем данные реферера
        const referrer = await this.getUserByTelegramId(referrerId);
        if (!referrer) {
          return false;
        }
        
        // Начисляем 50 монет рефереру
        await db
          .update(users)
          .set({ coins: (referrer.coins || 0) + 50 })
          .where(eq(users.telegram_id, referrerId));
          
        // Создаем запись об активности
        await db
          .insert(activities)
          .values({
            userId: referrerId,
            type: 'referral_reward',
            description: `Получено вознаграждение 50 монет за реферала (${referredId}), выполнившего 3 задачи`,
            coinsEarned: 50
          });
          
        // Отмечаем реферала как вознагражденного
        await db
          .update(referrals)
          .set({ rewarded: true })
          .where(and(
            eq(referrals.referrer_id, referrerId),
            eq(referrals.referred_id, referredId)
          ));
          
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error checking referral reward:', error);
      return false;
    }
  }
  

  
  async generateReferralCode(userId: string): Promise<string> {
    // Генерируем новый реферальный код
    const referralCode = generateReferralCode(userId);
    
    // Обновляем код у пользователя
    await db
      .update(users)
      .set({ referral_code: referralCode })
      .where(eq(users.telegram_id, userId));
      
    return referralCode;
  }
  
  // Duel methods
  async getDuels(userId: string): Promise<Duel[]> {
    // Получаем все дуэли, созданные пользователем (пользователь является challenger_id)
    const createdDuels = await db
      .select()
      .from(duels)
      .where(
        and(
          eq(duels.challenger_id, userId),
          not(eq(duels.status, 'deleted'))  // Исключаем удаленные дуэли
        )
      )
      .orderBy(desc(duels.created_at));
    
    // Получаем все дуэли, где пользователь является участником
    // через challenger_id, opponent_id или в списке participants
    const candidateDuels = await db
      .select()
      .from(duels)
      .where(not(eq(duels.status, 'deleted')))
      .orderBy(desc(duels.created_at));

    const participatedDuels = candidateDuels.filter(duel => {
      const isChallenger = duel.challenger_id === userId;
      const isOpponent = duel.opponent_id === userId;
      const isParticipant = Array.isArray(duel.participants) && duel.participants.includes(userId);
      return isChallenger || isOpponent || isParticipant;
    });
    
    // Получаем все командные дуэли
    const teamDuels = await db
      .select()
      .from(duels)
      .where(eq(duels.type, 'team'))
      .orderBy(desc(duels.created_at));
    
    // Фильтруем командные дуэли, где пользователь участвует в команде
    const userTeamDuels = teamDuels.filter(duel => {
      const teamA = duel.team_a as string[] || [];
      const teamB = duel.team_b as string[] || [];
      return teamA.includes(userId) || teamB.includes(userId);
    });
    
    // Объединяем все дуэли
    const allUserDuels = [...createdDuels, ...participatedDuels, ...userTeamDuels];
    
    // Удаляем дубликаты по ID
    const uniqueDuels = allUserDuels.filter((duel, index, self) =>
      index === self.findIndex((d) => d.id === duel.id)
    );
    
    return uniqueDuels;
  }
  
  async getAllPublicDuels(): Promise<Duel[]> {
    // Получаем все публичные дуэли со статусом "открыто" и не удаленные
    const publicDuels = await db
      .select()
      .from(duels)
      .where(
        and(
          eq(duels.is_public, true),
          eq(duels.status, 'open'),
          not(eq(duels.status, 'deleted'))  // Исключаем удаленные дуэли
        )
      )
      .orderBy(desc(duels.created_at));
      
    return publicDuels;
  }
  
  async getAllActiveDuels(): Promise<Duel[]> {
    // Получаем все неудаленные дуэли со статусом "open" или "in_progress"
    const activeDuels = await db
      .select()
      .from(duels)
      .where(
        and(
          not(eq(duels.status, 'deleted')),
          not(eq(duels.status, 'completed')),
          not(eq(duels.status, 'cancelled'))
        )
      )
      .orderBy(desc(duels.created_at));
      
    return activeDuels;
  }
  
  async getDuelById(id: number): Promise<Duel | undefined> {
    const [duel] = await db
      .select()
      .from(duels)
      .where(eq(duels.id, id));
      
    if (!duel) return undefined;
    
    return duel;
  }
  
  async createDuel(duel: InsertDuel): Promise<Duel> {
    // Получаем информацию о создателе
    const creator = await this.getUserByTelegramId(duel.challenger_id);
    if (!creator) {
      throw new Error('Создатель дуэли не найден');
    }
    
    // Проверяем и устанавливаем значения по умолчанию для обязательных полей
    if (!duel.title) {
      duel.title = 'Новая дуэль';
    }
    
    if (!duel.description) {
      duel.description = 'Описание отсутствует';
    }
    
    if (!duel.condition_type) {
      duel.condition_type = 'tasks';
    }
    
    if (!duel.condition_value || duel.condition_value <= 0) {
      // Устанавливаем разумные значения по умолчанию в зависимости от типа условия
      switch (duel.condition_type) {
        case 'tasks':
          duel.condition_value = 5;
          break;
        case 'stars':
          duel.condition_value = 10;
          break;
        case 'days':
          duel.condition_value = 3;
          break;
        default:
          duel.condition_value = 5;
      }
    }
    
    // Устанавливаем даты, если они не заданы
    const now = new Date();
    
    if (!duel.starts_at) {
      duel.starts_at = now;
    }
    
    if (!duel.ends_at) {
      // По умолчанию дуэль длится 7 дней
      const endDate = new Date(now);
      endDate.setDate(endDate.getDate() + 7);
      duel.ends_at = endDate;
    }
    
    // Убедимся, что stake всегда является числом
    duel.stake = Number(duel.stake) || 0;
    
    // Проверяем, достаточно ли монет для ставки (только если ставка больше 0)
    if (duel.stake > 0) {
      if ((creator.coins || 0) < duel.stake) {
        throw new Error('Недостаточно монет для создания дуэли со ставкой');
      }
      
      // Списываем монеты создателя для ставки (не будем здесь спысывать монеты, это делает специяльная активность)
      // await db
      //   .update(users)
      //   .set({ coins: (creator.coins || 0) - duel.stake })
      //   .where(eq(users.telegram_id, duel.challenger_id));
        
      // Добавляем информацию о ставке в дуэль
      duel.prize_pool = duel.stake;
    } else {
      // Устанавливаем нулевую ставку и призовой фонд для дуэли без ставки
      duel.stake = 0;
      duel.prize_pool = 0;
    }
    
    // Убеждаемся, что createDuel не принимает opponent_id (это старая схема)
    // В новой схеме мы используем participants, team_a и team_b
    const opponent_id = (duel as any).opponent_id;
    if (opponent_id) {
      delete (duel as any).opponent_id;
    }
    
    // Убеждаемся, что участники, команды и прогресс указаны правильно
    if (!duel.participants || !Array.isArray(duel.participants)) {
      duel.participants = [duel.challenger_id];
    } else if (!duel.participants.includes(duel.challenger_id)) {
      duel.participants = [duel.challenger_id, ...duel.participants];
    }
    
    // Для командных дуэлей
    if (duel.type === 'team') {
      if (!duel.team_a || !Array.isArray(duel.team_a)) {
        duel.team_a = [duel.challenger_id];
      } else if (!duel.team_a.includes(duel.challenger_id)) {
        duel.team_a = [duel.challenger_id, ...duel.team_a];
      }
      
      if (!duel.team_b || !Array.isArray(duel.team_b)) {
        duel.team_b = [];
      }
    }
    
    // Инициализируем прогресс участников
    const participant_progress: Record<string, number> = {};
    duel.participants.forEach(userId => {
      participant_progress[userId] = 0;
    });
    duel.participant_progress = participant_progress;
    
    // Устанавливаем статус 'open' по умолчанию для новой дуэли
    duel.status = 'open';
    
    // Устанавливаем или проверяем значение required_level
    if (!duel.required_level || duel.required_level < 1) {
      duel.required_level = 1;
    }
    
    // Создаем дуэль
    const [newDuel] = await db.insert(duels).values(duel).returning();
    
    // Создаем активность для инициатора дуэли
    await this.createActivity({
      userId: duel.challenger_id,
      type: 'duel_created',
      description: `Создана дуэль "${duel.title}"`
    });
    
    // Если была ставка, добавляем запись об активности
    if (duel.stake && duel.stake > 0) {
      await this.createActivity({
        userId: duel.challenger_id,
        type: 'duel_bet',
        description: `Внесена ставка ${duel.stake} монет для создания дуэли "${duel.title}"`,
        coinsEarned: -duel.stake
      });
    }
    
    return newDuel;
  }
  
  async updateDuel(id: number, updates: Partial<Omit<Duel, "id">>): Promise<Duel | undefined> {
    const [updatedDuel] = await db
      .update(duels)
      .set(updates)
      .where(eq(duels.id, id))
      .returning();
      
    if (updatedDuel) {
      // Если дуэль была принята
      if (updates.status === 'accepted' && updates.accepted_at) {
        await this.createActivity({
          userId: updatedDuel.opponent_id,
          type: 'duel_accepted',
          description: `Принята дуэль от пользователя ${updatedDuel.challenger_id}`
        });
        
        await this.createActivity({
          userId: updatedDuel.challenger_id,
          type: 'duel_accepted',
          description: `Ваша дуэль против ${updatedDuel.opponent_id} была принята`
        });
      }
      
      // Если дуэль была отклонена
      if (updates.status === 'rejected') {
        await this.createActivity({
          userId: updatedDuel.opponent_id,
          type: 'duel_rejected',
          description: `Отклонена дуэль от пользователя ${updatedDuel.challenger_id}`
        });
        
        await this.createActivity({
          userId: updatedDuel.challenger_id,
          type: 'duel_rejected',
          description: `Ваша дуэль против ${updatedDuel.opponent_id} была отклонена`
        });
        
        // Если была ставка, возвращаем монеты инициатору
        if (updatedDuel.stake > 0) {
          const challenger = await this.getUserByTelegramId(updatedDuel.challenger_id);
          if (challenger) {
            await db
              .update(users)
              .set({ coins: (challenger.coins || 0) + updatedDuel.stake })
              .where(eq(users.telegram_id, updatedDuel.challenger_id));
          }
        }
      }
      
      // Если дуэль была завершена
      // if (updates.status === 'completed' && updates.winner_id && updates.completed_at) {
      //   // const losers_ids = updates.participants.filter(u => u !== updates.winner_id)
      //   //
      //   // await this.createActivity({
      //   //   userId: updatedDuel.winner_id,
      //   //   type: 'duel_won',
      //   //   description: `Выиграна дуэль`
      //   // });
      //   //
      //   // for (let i = 0; i < losers_ids.length; i++) {
      //   //   await this.createActivity({
      //   //     userId: losers_ids[i],
      //   //     type: 'duel_lost',
      //   //     description: `Проиграна дуэль`
      //   //   });
      //   // }
      //
      //   //  //Если была ставка, начисляем выигрыш победителю
      //   // //Убираем, это делает функция completeDuel
      //   // if (updatedDuel.prize_pool > 0) {
      //   //   // Победитель получает 80% от призового фонда, создатель - 20%
      //   //   const winnerReward = Math.floor(updatedDuel.prize_pool * 0.8);
      //   //   const creatorReward = updatedDuel.prize_pool - winnerReward;
      //   //
      //   //   // Обновляем монеты победителя
      //   //   const winner = await this.getUserByTelegramId(updatedDuel.winner_id);
      //   //
      //   //   if (winner) {
      //   //     await this.createActivity({
      //   //       userId: updatedDuel.winner_id,
      //   //       type: 'duel_reward',
      //   //       description: `Получено ${winnerReward} монет за победу в дуэли "${updatedDuel.title}"`,
      //   //       coinsEarned: winnerReward
      //   //     });
      //   //   }
      //   //
      //   //   // Если создатель не является победителем, начисляем ему комиссию
      //   //   if (updatedDuel.challenger_id !== updatedDuel.winner_id) {
      //   //     const creator = await this.getUserByTelegramId(updatedDuel.challenger_id);
      //   //
      //   //     if (creator) {
      //   //       await this.createActivity({
      //   //         userId: updatedDuel.challenger_id,
      //   //         type: 'duel_creator_reward',
      //   //         description: `Получено ${creatorReward} монет как создателю дуэли "${updatedDuel.title}"`,
      //   //         coinsEarned: creatorReward
      //   //       });
      //   //     }
      //   //   }
      //   // }
      // }
    }
      
    return updatedDuel;
  }

  async deleteDuel(id: number): Promise<boolean> {
    // Вместо физического удаления, помечаем дуэль как удаленную
    const [updatedDuel] = await db
        .update(duels)
        .set({ status: 'deleted' })
        .where(eq(duels.id, id))
        .returning();

    return !!updatedDuel;
  }
  
  async getActiveDuels(userId: string): Promise<Duel[]> {
    // Получаем дуэли, в которых пользователь участвует (как в процессе, так и открытые)
    const activeDuels = await db
      .select()
      .from(duels)
      .where(
        // Выбираем дуэли где статус in_progress или open и не deleted
        and(
          or(
            // Пользователь является создателем или оппонентом
            eq(duels.challenger_id, userId),
            eq(duels.opponent_id, userId)
          ),
          or(
            // И дуэль в процессе или открыта
            eq(duels.status, 'in_progress'),
            eq(duels.status, 'open')
          ),
          // Исключаем удаленные дуэли
          not(eq(duels.status, 'deleted'))
        )
      )
      .orderBy(desc(duels.starts_at));
    
    // Теперь проверяем дуэли с participants, team_a и team_b
    // Находим все дуэли, где пользователь находится в массиве participants, team_a или team_b
    const allUserDuels = await db
      .select()
      .from(duels)
      .where(
        // Исключаем удаленные дуэли
        not(eq(duels.status, 'deleted'))
      )
      .orderBy(desc(duels.starts_at));
    
    // Фильтруем результаты для командных дуэлей и добавляем те дуэли,
    // где пользователь есть в participants, team_a или team_b, но не является создателем или оппонентом
    const participantDuels = allUserDuels.filter(duel => {
      // Пользователь уже учтен как создатель или оппонент
      if (duel.challenger_id === userId || duel.opponent_id === userId) {
        return false;
      }

      // Проверяем, что дуэль активна
      if (duel.status !== 'in_progress' && duel.status !== 'open') {
        return false;
      }
      
      // Проверяем наличие в participants
      const participants = duel.participants as string[] || [];
      if (participants.includes(userId)) {
        return true;
      }
      
      // Для командных проверяем наличие в team_a или team_b
      if (duel.type === 'team') {
        const teamA = duel.team_a as string[] || [];
        const teamB = duel.team_b as string[] || [];
        return teamA.includes(userId) || teamB.includes(userId);
      }
      
      return false;
    });
    
    // Объединяем оба набора дуэлей
    return [...activeDuels, ...participantDuels];
  }
  
  async getPendingDuels(userId: string): Promise<Duel[]> {
    // Получаем ожидающие (открытые) дуэли, в которых пользователь может участвовать
    // но в которых он еще не участвует
    const pendingDuels = await db
      .select()
      .from(duels)
      .where(and(
        eq(duels.status, 'open'),
        not(eq(duels.status, 'deleted')),  // Исключаем удаленные дуэли
        not(eq(duels.challenger_id, userId)), // Не показываем дуэли, созданные пользователем
        not(eq(duels.opponent_id, userId))    // Или где пользователь уже является оппонентом
      ))
      .orderBy(desc(duels.created_at));
      
    // Фильтруем результаты для командных дуэлей, где пользователь еще не участвует
    return pendingDuels.filter(duel => {
      // Проверяем, что пользователь не уже участник для любого типа дуэли
      if (duel.participants && duel.participants.includes(userId)) {
        return false;
      }
      
      if (duel.type === 'team') {
        const teamA = duel.team_a || [];
        const teamB = duel.team_b || [];
        // Проверяем, что пользователь не входит ни в одну из команд
        return !teamA.includes(userId) && !teamB.includes(userId);
      }
      return true;
    });
  }
  
  async getCompletedDuels(userId: string): Promise<Duel[]> {
    // Получаем список завершенных дуэлей, в которых пользователь участвовал
    const completedDuels = await db
      .select()
      .from(duels)
      .where(and(
        eq(duels.status, 'completed'),
        not(eq(duels.status, 'deleted')), // Исключаем удаленные дуэли
        not(isNull(duels.completed_at))
      ))
      .orderBy(desc(duels.completed_at));

    const participantDuels = completedDuels.filter(duel => {

      // Проверяем наличие в participants
      const participants = duel.participants as string[] || [];
      if (participants.includes(userId)) {
        return true;
      }

      // Для командных проверяем наличие в team_a или team_b
      if (duel.type === 'team') {
        const teamA = duel.team_a as string[] || [];
        const teamB = duel.team_b as string[] || [];
        return teamA.includes(userId) || teamB.includes(userId);
      }

      return false;
    });
      
    return participantDuels;
  }
  
  async joinDuel(duelId: number, userId: string, team?: 'team_a' | 'team_b'): Promise<Duel | undefined> {
    // Получаем информацию о дуэли
    const duel = await this.getDuelById(duelId);
    if (!duel) return undefined;
    
    // Проверяем, что дуэль открыта для участия
    if (duel.status !== 'open') {
      return undefined;
    }
    
    // Получаем информацию о пользователе
    const user = await this.getUserByTelegramId(userId);
    if (!user) return undefined;
    
    // Проверяем уровень пользователя
    if (user.level < duel.required_level) {
      return undefined; // Недостаточный уровень для участия
    }
    
    // Проверяем, есть ли пользователь уже в списке участников
    if (duel.participants.includes(userId)) {
      return duel; // Пользователь уже участвует
    }
    
    // Проверяем достаточно ли у пользователя монет для ставки
    if (duel.stake > 0 && (user.coins || 0) < duel.stake) {
      return undefined; // Недостаточно монет для ставки
    }
    
    // Подготавливаем обновления для дуэли
    let updates: Partial<Omit<Duel, "id">> = {
      participants: [...duel.participants, userId],
      prize_pool: duel.prize_pool + duel.stake
    };
    
    // Если это командная дуэль, добавляем пользователя в соответствующую команду
    if (duel.type === 'team') {
      if (team === 'team_a') {
        updates.team_a = [...duel.team_a, userId];
      } else if (team === 'team_b') {
        updates.team_b = [...duel.team_b, userId];
      } else {
        // Если команда не указана, добавляем в меньшую команду или в команду B если равны
        if (duel.team_a.length <= duel.team_b.length) {
          updates.team_a = [...duel.team_a, userId];
        } else {
          updates.team_b = [...duel.team_b, userId];
        }
      }
    }
    
    // Обновляем прогресс участников
    const participantProgress = {...duel.participant_progress, [userId]: 0};
    updates.participant_progress = participantProgress;
    
    // Если у дуэли есть ставка, снимаем монеты с пользователя
    if (duel.stake > 0) {
      // Здесь не обновляем монеты, это делает специальная активность
      // await db
      //   .update(users)
      //   .set({ coins: (user.coins || 0) - duel.stake })
      //   .where(eq(users.telegram_id, userId));
        
      // Создаем запись об активности
      await this.createActivity({
        userId,
        type: 'duel_bet',
        description: `Внесена ставка ${duel.stake} монет для участия в дуэли "${duel.title}"`,
        coinsEarned: -duel.stake
      });
    }
    
    // Обновляем дуэль
    const updatedDuel = await this.updateDuel(duelId, updates);
    
    // Создаем запись об активности
    await this.createActivity({
      userId,
      type: 'duel_joined',
      description: `Присоединение к дуэли "${duel.title}"`,
    });
    
    // Уведомляем создателя дуэли
    await this.createActivity({
      userId: duel.challenger_id,
      type: 'duel_participant_joined',
      description: `Пользователь ${user.username} присоединился к вашей дуэли "${duel.title}"`,
    });
    
    // Обновляем достижения, связанные с участием в дуэлях
    this.updateDuelParticipationAchievements(userId)
      .catch(err => {
        console.error('Ошибка при обновлении достижений за участие в дуэлях:', err);
      });
    
    return updatedDuel;
  }
  
  async leaveDuel(duelId: number, userId: string): Promise<Duel | undefined> {
    // Получаем информацию о дуэли
    const duel = await this.getDuelById(duelId);
    if (!duel) return undefined;
    
    // Создатель не может покинуть свою дуэль (только удалить)
    if (duel.challenger_id === userId) {
      return undefined;
    }
    
    // Проверяем, что дуэль в статусе 'open' или 'in_progress'
    if (duel.status !== 'open' && duel.status !== 'in_progress') {
      return undefined;
    }
    
    // Проверяем, является ли пользователь участником
    if (!duel.participants.includes(userId)) {
      return undefined;
    }
    
    // Получаем информацию о пользователе
    const user = await this.getUserByTelegramId(userId);
    if (!user) return undefined;
    
    // Подготавливаем обновления для дуэли
    const updates: Partial<Omit<Duel, "id">> = {
      participants: duel.participants.filter(id => id !== userId),
      prize_pool: duel.stake > 0 ? duel.prize_pool - duel.stake : duel.prize_pool
    };
    
    // Если это командная дуэль, удаляем пользователя из команды
    if (duel.type === 'team') {
      if (duel.team_a.includes(userId)) {
        updates.team_a = duel.team_a.filter(id => id !== userId);
      } else if (duel.team_b.includes(userId)) {
        updates.team_b = duel.team_b.filter(id => id !== userId);
      }
    }
    
    // Удаляем прогресс пользователя
    const { [userId]: _, ...restProgress } = duel.participant_progress;
    updates.participant_progress = restProgress;
    
    // Если у дуэли есть ставка, снимаем монеты с пользователя (штраф за выход)
    if (duel.stake > 0) {
      await this.createActivity({
        userId,
        type: 'duel_penalty',
        description: `Штраф ${duel.stake} монет за выход из дуэли "${duel.title}"`,
        coinsEarned: -duel.stake
      });
    }
    
    // Обновляем дуэль
    const updatedDuel = await this.updateDuel(duelId, updates);
    
    // Создаем запись об активности
    await this.createActivity({
      userId,
      type: 'duel_left',
      description: `Выход из дуэли "${duel.title}"`,
    });
    
    // Уведомляем создателя дуэли
    await this.createActivity({
      userId: duel.challenger_id,
      type: 'duel_participant_left',
      description: `Пользователь ${user.username} покинул вашу дуэль "${duel.title}"`,
    });
    
    return updatedDuel;
  }
  
  async updateDuelProgress(duelId: number, userId: string, progress: number, updatedDate?: string): Promise<Duel | undefined> {
    // Получаем информацию о дуэли
    const duel = await this.getDuelById(duelId);
    if (!duel) return undefined;
    
    // Проверяем, что дуэль активна (открыта или в процессе)
    if (duel.status !== 'in_progress' && duel.status !== 'open') {
      return undefined;
    }
    
    // Проверяем, является ли пользователь участником
    if (!duel.participants.includes(userId)) {
      return undefined;
    }
    
    // Обновляем прогресс участника
    const participantProgress = {...duel.participant_progress, [userId]: progress};

    const participantLastActivity = {...duel.participant_last_activity, [userId] : updatedDate || new Date().toISOString()}

    
    // Проверяем, достиг ли участник условия победы
    if (progress >= duel.condition_value) {
      // Если дуэль индивидуальная, определяем победителя
      if (duel.type === 'individual') {
        await this.completeDuel(duelId, userId);
      } else {
        // Для командных дуэлей проверяем средний прогресс команд
        const teamAProgress = duel.team_a.reduce((sum, memberId) => 
          sum + (participantProgress[memberId] || 0), 0);
          
        const teamBProgress = duel.team_b.reduce((sum, memberId) => 
          sum + (participantProgress[memberId] || 0), 0);
        
        const teamAMembers = duel.team_a.length || 1;
        const teamBMembers = duel.team_b.length || 1;
        
        const teamAAverage = teamAProgress / teamAMembers;
        const teamBAverage = teamBProgress / teamBMembers;
        
        // Проверяем, достигает ли средний прогресс команды условия победы
        if (teamAAverage >= duel.condition_value && teamAAverage > teamBAverage) {
          await this.completeDuel(duelId, undefined, 'team_a');
        } else if (teamBAverage >= duel.condition_value && teamBAverage > teamAAverage) {
          await this.completeDuel(duelId, undefined, 'team_b');
        }
      }
    }
    
    // Обновляем прогресс дуэли
    return this.updateDuel(duelId, { participant_progress: participantProgress, participant_last_activity: participantLastActivity })
  }
  
  async completeDuel(duelId: number, winnerId?: string, winningTeam?: string): Promise<Duel | undefined> {
    // Получаем информацию о дуэли
    const duel = await this.getDuelById(duelId);
    if (!duel) return undefined;
    
    // Проверяем, что дуэль не завершена
    if (duel.status === 'completed') {
      return duel;
    }
    
    // Получаем всех участников дуэли
    const allParticipants = [...new Set([...duel.participants])];
    
    // Определяем победителя для индивидуальной дуэли
    let finalWinnerId = winnerId;
    let finalWinningTeam = winningTeam;
    
    if (!winnerId && !winningTeam) {
      // Если победитель не указан, определяем по прогрессу и времени завершения задач
      if (duel.type === 'individual') {
        // Участники, выполнившие условие дуэли
        const qualifiedParticipants: { userId: string, progress: number, lastTaskTime: Date | null }[] = [];
        
        // Проверяем прогресс каждого участника
        for (const participantId of duel.participants) {
          // Получаем прогресс из participant_progress, или 0 если не указан
          const progress = duel.participant_progress[participantId] || 0;
          
          // Если участник достиг условия победы, добавляем его в список претендентов
          if (progress >= duel.condition_value) {
            // Получаем время выполнения последней задачи
            const startDate = duel.starts_at || duel.created_at;
            
            try {
              // Получаем последнюю выполненную задачу участника после начала дуэли
              const lastCompletedTasks = await db
                .select()
                .from(tasks)
                .where(
                  and(
                    eq(tasks.userId, participantId),
                    eq(tasks.status, 'completed'),
                    // Задача выполнена после начала дуэли
                    sql`${tasks.completedAt} >= ${startDate}`
                  )
                )
                .orderBy(desc(tasks.completedAt))
                .limit(1);
              
              // Сохраняем участника и время его последней задачи
              qualifiedParticipants.push({
                userId: participantId,
                progress: progress,
                lastTaskTime: lastCompletedTasks.length > 0 ? new Date(lastCompletedTasks[0].completedAt) : null
              });
            } catch (error) {
              console.error(`Ошибка при получении времени последней задачи для ${participantId}:`, error);
              qualifiedParticipants.push({
                userId: participantId,
                progress: progress,
                lastTaskTime: null
              });
            }
          }
        }
        
        // Если есть претенденты на победу
        if (qualifiedParticipants.length > 0) {
          // Сортируем по времени выполнения последней задачи (сначала те, кто выполнил раньше)
          qualifiedParticipants.sort((a, b) => {
            // Если у кого-то нет времени задачи, он в конце списка
            if (!a.lastTaskTime) return 1;
            if (!b.lastTaskTime) return -1;
            
            // Сортировка по времени (кто раньше выполнил - тот выше)
            return a.lastTaskTime.getTime() - b.lastTaskTime.getTime();
          });
          
          // Первый в отсортированном списке - победитель
          finalWinnerId = qualifiedParticipants[0].userId;
          
          console.log(`Определен победитель для индивидуальной дуэли: ${finalWinnerId} с прогрессом ${qualifiedParticipants[0].progress}, время последней задачи: ${qualifiedParticipants[0].lastTaskTime}`);
        } else {
          console.log(`Нет участников, достигших условия победы (${duel.condition_value} ${duel.condition_type})`);
        }
      } else {
        // Для командных дуэлей определяем команду-победителя
        const teamAProgress = duel.team_a.reduce((sum, memberId) => 
          sum + (duel.participant_progress[memberId] || 0), 0);
          
        const teamBProgress = duel.team_b.reduce((sum, memberId) => 
          sum + (duel.participant_progress[memberId] || 0), 0);
        
        const teamAMembers = duel.team_a.length || 1;
        const teamBMembers = duel.team_b.length || 1;
        
        const teamAAverage = teamAProgress / teamAMembers;
        const teamBAverage = teamBProgress / teamBMembers;
        
        // Собираем информацию о времени выполнения последней задачи для каждой команды
        const startDate = duel.starts_at || duel.created_at;
        
        // Сначала проверяем, достигли ли команды условия победы
        let teamAQualified = teamAAverage >= duel.condition_value;
        let teamBQualified = teamBAverage >= duel.condition_value;
        
        if (teamAQualified && teamBQualified) {
          // Если обе команды достигли условия, определяем победителя по времени выполнения
          try {
            // Получаем последние выполненные задачи по каждой команде
            let teamALastTaskTime: Date | null = null;
            let teamBLastTaskTime: Date | null = null;
            
            // Находим последнюю выполненную задачу для команды A
            for (const memberId of duel.team_a) {
              const memberLastTasks = await db
                .select()
                .from(tasks)
                .where(
                  and(
                    eq(tasks.userId, memberId),
                    eq(tasks.status, 'completed'),
                    sql`${tasks.completedAt} >= ${startDate}`
                  )
                )
                .orderBy(desc(tasks.completedAt))
                .limit(1);
                
              if (memberLastTasks.length > 0) {
                const taskTime = new Date(memberLastTasks[0].completedAt);
                if (!teamALastTaskTime || taskTime > teamALastTaskTime) {
                  teamALastTaskTime = taskTime;
                }
              }
            }
            
            // Находим последнюю выполненную задачу для команды B
            for (const memberId of duel.team_b) {
              const memberLastTasks = await db
                .select()
                .from(tasks)
                .where(
                  and(
                    eq(tasks.userId, memberId),
                    eq(tasks.status, 'completed'),
                    sql`${tasks.completedAt} >= ${startDate}`
                  )
                )
                .orderBy(desc(tasks.completedAt))
                .limit(1);
                
              if (memberLastTasks.length > 0) {
                const taskTime = new Date(memberLastTasks[0].completedAt);
                if (!teamBLastTaskTime || taskTime > teamBLastTaskTime) {
                  teamBLastTaskTime = taskTime;
                }
              }
            }
            
            // Определяем победителя по времени последнего выполнения
            // Если у одной из команд нет даты, считаем их последними
            if (!teamALastTaskTime && !teamBLastTaskTime) {
              finalWinningTeam = null; // Ничья, у обеих команд нет задач
            } else if (!teamALastTaskTime) {
              finalWinningTeam = 'team_b';
            } else if (!teamBLastTaskTime) {
              finalWinningTeam = 'team_a';
            } else {
              // Команда, которая выполнила раньше, побеждает
              finalWinningTeam = teamALastTaskTime <= teamBLastTaskTime ? 'team_a' : 'team_b';
            }
            
            console.log(`Обе команды достигли условия победы. Определен победитель по времени: ${finalWinningTeam}`);
            console.log(`Команда A последняя задача: ${teamALastTaskTime}, Команда B последняя задача: ${teamBLastTaskTime}`);
            
          } catch (error) {
            console.error('Ошибка при определении победителя по времени:', error);
            // Если произошла ошибка, определяем победителя по среднему прогрессу
            if (teamAAverage > teamBAverage) {
              finalWinningTeam = 'team_a';
            } else if (teamBAverage > teamAAverage) {
              finalWinningTeam = 'team_b';
            } else {
              finalWinningTeam = null; // Ничья
            }
          }
        } else if (teamAQualified) {
          finalWinningTeam = 'team_a';
        } else if (teamBQualified) {
          finalWinningTeam = 'team_b';
        } else {
          finalWinningTeam = null;
        }
        
        console.log(`Определена команда-победитель: ${finalWinningTeam}, teamA: среднее ${teamAAverage.toFixed(2)} (всего ${teamAProgress}), teamB: среднее ${teamBAverage.toFixed(2)} (всего ${teamBProgress}), условие победы: ${duel.condition_value}`);
      }
    }
    
    // Обновляем дуэль
    const updates: Partial<Omit<Duel, "id">> = {
      status: 'completed',
      completed_at: new Date(),
      winner_id: finalWinnerId,
      winning_team: finalWinningTeam,
      participants: allParticipants,
    };
    
    const updatedDuel = await this.updateDuel(duelId, updates);
    if (!updatedDuel) return undefined;
    
    // Получаем текущий сезон рейтингов
    const currentSeason = await this.getCurrentSeason();
    
    // Если нет текущего сезона, создаем новый
    let activeSeason: RatingSeason;
    if (!currentSeason) {
      const now = new Date();
      const startDate = new Date();
      const endDate = new Date();
      const currentMonth = now.getMonth();
      const currentYear = now.getFullYear();
      let seasonName = "";
      if (currentMonth === 11 || currentMonth <= 1) {
        startDate.setMonth(11);
        if (currentMonth === 11) {
          endDate.setFullYear(currentYear + 1);
        }
        endDate.setMonth(2);
        startDate.setDate(1);
        endDate.setDate(0);
        seasonName = `Зима ${currentMonth === 11 ? `${currentYear}-${currentYear + 1}` : `${currentYear - 1}-${currentYear}`}`;
      } else if (currentMonth >= 2 && currentMonth <= 4) {
        startDate.setMonth(2);
        endDate.setMonth(5);
        startDate.setDate(1);
        endDate.setDate(0);
        seasonName = `Весна ${currentYear}`;
      } else if (currentMonth >= 5 && currentMonth <= 7) {
        startDate.setMonth(5);
        endDate.setMonth(8);
        startDate.setDate(1);
        endDate.setDate(0);
        seasonName = `Лето ${currentYear}`;
      } else {
        startDate.setMonth(8);
        endDate.setMonth(11);
        startDate.setDate(1);
        endDate.setDate(0);
        seasonName = `Осень ${currentYear}`;
      }

      startDate.setHours(0,0,0);
      endDate.setHours(0,0,0);
      
      activeSeason = await this.createSeason({
        name: seasonName,
        start_date: startDate,
        end_date: endDate,
        is_active: true
      });
    } else {
      activeSeason = currentSeason;
    }
    
    // Распределяем призовой фонд и обновляем рейтинги
    if (duel.type === 'individual' && finalWinnerId) {
      // Для индивидуальных дуэлей
      const winner = await this.getUserByTelegramId(finalWinnerId);
      const opponents = duel.participants.filter(p => p === finalWinnerId)
      
      if (winner) {
        // Обновляем рейтинг победителя (начисляем 50 рейтинговых очков)
        await this.incrementUserDuelWin(finalWinnerId, activeSeason.id, 50);
        
        // Обновляем достижения победителя
        await this.updateDuelWinAchievements(finalWinnerId);
        
        if (duel.prize_pool > 0) {
          // Победитель получает 80% от призового фонда
          const winnerPrize = Math.floor(duel.prize_pool * 0.8);
            
          await this.createActivity({
            userId: finalWinnerId,
            type: 'duel_win_reward',
            description: `Получено ${winnerPrize} монет за победу в дуэли "${duel.title}"`,
            coinsEarned: winnerPrize
          });
          
          // Создатель получает 20% от призового фонда
          const creatorPrize = duel.prize_pool - winnerPrize;
          
          if (duel.challenger_id !== finalWinnerId) {
            await this.createActivity({
              userId: duel.challenger_id,
              type: 'duel_creator_reward',
              description: `Получено ${creatorPrize} монет как создателю дуэли "${duel.title}"`,
              coinsEarned: creatorPrize
            });
          }
        }
      }
      
      // Обновляем рейтинг проигравших
      if (opponents) {
        for (let i = 0; i < opponents.length; i++) {
          await this.incrementUserDuelLoss(opponents[i], activeSeason.id);
        }
      }
    } else if (duel.type === 'team' && finalWinningTeam) {
      // Для командных дуэлей
      const winningTeamMembers = finalWinningTeam === 'team_a' ? duel.team_a : duel.team_b;
      const losingTeamMembers = finalWinningTeam === 'team_a' ? duel.team_b : duel.team_a;
      
      if (winningTeamMembers.length > 0) {
        // Создаем или получаем командный рейтинг
        const teamRating = await this.getOrCreateTeamRating(winningTeamMembers, activeSeason.id);
        
        // Обновляем командный рейтинг (начисляем 100 рейтинговых очков)
        await this.incrementTeamDuelWin(teamRating.teamId, activeSeason.id, 100);
        
        // Обновляем индивидуальные рейтинги всех участников команды
        for (const memberId of winningTeamMembers) {
          // Обновляем рейтинг победителя (начисляем 30 рейтинговых очков)
          await this.incrementUserDuelWin(memberId, activeSeason.id, 30);
          
          // Обновляем достижения победителя
          await this.updateDuelWinAchievements(memberId);
          
          // Обновляем командные достижения
          await this.updateTeamDuelAchievements(memberId);
        }
        
        if (duel.prize_pool > 0) {
          // 80% призового фонда делится между участниками команды
          const totalTeamPrize = Math.floor(duel.prize_pool * 0.8);
          const prizePerMember = Math.floor(totalTeamPrize / winningTeamMembers.length);
          
          for (const memberId of winningTeamMembers) {
            const member = await this.getUserByTelegramId(memberId);
            
            if (member) {
              await this.createActivity({
                userId: memberId,
                type: 'duel_win_reward',
                description: `Получено ${prizePerMember} монет за победу в командной дуэли "${duel.title}"`,
                coinsEarned: prizePerMember
              });
            }
          }
          
          // Создатель получает 20% от призового фонда
          const creatorPrize = duel.prize_pool - totalTeamPrize;
          const creator = await this.getUserByTelegramId(duel.challenger_id);
          
          if (creator && !winningTeamMembers.includes(creator.telegram_id)) {
            // Здесь не обновляем монеты, это делает специальная активность
            // await db
            //   .update(users)
            //   .set({ coins: (creator.coins || 0) + creatorPrize })
            //   .where(eq(users.telegram_id, duel.challenger_id));

            await this.createActivity({
              userId: duel.challenger_id,
              type: 'duel_creator_reward',
              description: `Получено ${creatorPrize} монет как создателю дуэли "${duel.title}"`,
              coinsEarned: creatorPrize
            });
          }
        }
      }
      
      // Обновляем рейтинги проигравшей команды
      if (losingTeamMembers.length > 0) {
        // Создаем или получаем командный рейтинг проигравших
        const losingTeamRating = await this.getOrCreateTeamRating(losingTeamMembers, activeSeason.id);
        
        // Обновляем командный рейтинг проигравших
        await this.incrementTeamDuelLoss(losingTeamRating.teamId, activeSeason.id);
        
        // Обновляем индивидуальные рейтинги всех участников проигравшей команды
        for (const memberId of losingTeamMembers) {
          await this.incrementUserDuelLoss(memberId, activeSeason.id);
        }
      }
    }
    
    // Перерасчитываем ранги в текущем сезоне
    await this.recalculateUserRanks(activeSeason.id);
    await this.recalculateTeamRanks(activeSeason.id);
    
    // Обновляем достижение "Организатор" для создателя дуэли
    await this.updateCreatorAchievement(duel.challenger_id);
    
    // Уведомляем всех участников о завершении дуэли
    for (const participantId of allParticipants) {
      let isWinner = false;
      
      if (duel.type === 'individual') {
        isWinner = participantId === finalWinnerId;
      } else {
        const winningTeamMembers = finalWinningTeam === 'team_a' ? duel.team_a : duel.team_b;
        isWinner = winningTeamMembers.includes(participantId);
      }
      
      await this.createActivity({
        userId: participantId,
        type: isWinner ? 'duel_won' : 'duel_lost',
        description: isWinner 
          ? `Вы ${duel.type === 'team' ? 'и ваша команда' : ''} победили в дуэли "${duel.title}"`
          : `Вы ${duel.type === 'team' ? 'и ваша команда' : ''} проиграли в дуэли "${duel.title}"`
      });
    }
    
    return updatedDuel;
  }
  
  async getDuelParticipantDetails(duelId: number): Promise<Record<string, User>> {
    // Получаем информацию о дуэли
    const duel = await this.getDuelById(duelId);
    if (!duel) return {};
    
    // Получаем информацию обо всех участниках
    const participantDetails: Record<string, User> = {};
    
    for (const participantId of duel.participants) {
      const user = await this.getUserByTelegramId(participantId);
      if (user) {
        participantDetails[participantId] = user;
      }
    }
    
    return participantDetails;
  }
  
  // Получает статистику пользователя по дуэлям
  async getUserDuelStats(userId: string): Promise<{
    totalDuels: number;
    activeDuels: number;
    winCount: number;
    lossCount: number;
    winRate: number;
  }> {
    // Получаем все дуэли, созданные пользователем
    const createdDuels = await db
      .select()
      .from(duels)
      .where(eq(duels.challenger_id, userId));

    // Получаем дуэли, где пользователь является оппонентом
    const opponentDuels = await db
      .select()
      .from(duels)
      .where(eq(duels.opponent_id, userId));
    
    // Объединяем все дуэли в один массив
    const allDuels = [...createdDuels, ...opponentDuels];
    
    // Удаляем дубликаты (если такие есть)
    const uniqueDuels = allDuels.filter((duel, index, self) =>
      index === self.findIndex(d => d.id === duel.id)
    );

    // Получаем активные дуэли (в процессе или ожидающие)
    const activeDuels = uniqueDuels.filter(d => 
      d.status === 'pending' || 
      d.status === 'accepted' || 
      d.status === 'in_progress'
    );

    // Получаем завершенные дуэли
    const completedDuels = uniqueDuels.filter(d => d.status === 'completed');
    
    // Количество побед в индивидуальных дуэлях
    const wins = completedDuels.filter(d => {
      if (d.type === 'individual') {
        // Пользователь победил в индивидуальной дуэли
        return d.winner_id === userId;
      } else if (d.team_a && d.team_b) {
        // Для командных дуэлей - пока просто возвращаем false
        // В будущем здесь можно будет добавить логику для командных дуэлей
        return false;
      }
      return false;
    });
    
    // Количество поражений в завершенных дуэлях
    const losses = completedDuels.filter(d => {
      if (d.type === 'individual' && d.winner_id) {
        // Пользователь проиграл в индивидуальной дуэли
        return d.winner_id !== userId;
      } else if (d.team_a && d.team_b) {
        // Для командных дуэлей - пока просто возвращаем false
        // В будущем здесь можно будет добавить логику для командных дуэлей
        return false;
      }
      return false;
    });
    
    // Расчет процента побед
    const winCount = wins.length;
    const totalCompleted = completedDuels.length;
    const winRate = totalCompleted > 0 ? Math.round((winCount / totalCompleted) * 100) : 0;
    
    return {
      totalDuels: uniqueDuels.length,
      activeDuels: activeDuels.length,
      winCount,
      lossCount: losses.length,
      winRate
    };
  }
  
  // Game Level methods
  async getGameLevels(): Promise<GameLevel[]> {
    return db.select().from(game_levels).orderBy(game_levels.level);
  }

  async getGameLevelById(id: number): Promise<GameLevel | undefined> {
    const [level] = await db.select().from(game_levels).where(eq(game_levels.id, id));
    return level;
  }

  async getGameLevelByLevel(level: number): Promise<GameLevel | undefined> {
    const [gameLevel] = await db.select().from(game_levels).where(eq(game_levels.level, level));
    return gameLevel;
  }

  async createGameLevel(gameLevel: InsertGameLevel): Promise<GameLevel> {
    const [newLevel] = await db.insert(game_levels).values(gameLevel).returning();
    return newLevel;
  }

  async updateGameLevel(id: number, updates: Partial<Omit<GameLevel, "id">>): Promise<GameLevel | undefined> {
    const [updatedLevel] = await db
      .update(game_levels)
      .set(updates)
      .where(eq(game_levels.id, id))
      .returning();
    return updatedLevel;
  }

  // User Game Progress methods
  async getUserGameProgress(userId: string): Promise<(UserGameProgress & { level: GameLevel })[]> {
    const userProgressWithLevels = await db
      .select({
        progress: user_game_progress,
        level: game_levels
      })
      .from(user_game_progress)
      .innerJoin(game_levels, eq(user_game_progress.levelId, game_levels.id))
      .where(eq(user_game_progress.userId, userId))
      .orderBy(game_levels.level);

    return userProgressWithLevels.map(p => ({
      ...p.progress,
      level: p.level
    }));
  }

  async getPromo(promoCode: string): Promise<{code: string; type: string; activate: boolean} | undefined> {
    const [promoItem] = await db
        .select()
        .from(promo)
        .where(and(
            eq(promo.code, promoCode),
            eq(promo.activate, false)
        ));
    return promoItem;
  }

  async activatePromo(code: string, userId: string): Promise<boolean> {
    try {
      await db
          .update(promo)
          .set({activate: true, user_telegram_id: userId})
          .where(eq(promo.code, code));
      return true;
    } catch (err) {
      console.error("Возникла ошибка при активации промокода " + code + `:${err}`);
      return false;
    }
  }

  async getUserLevelProgress(userId: string, levelId: number): Promise<UserGameProgress | undefined> {
    const [progress] = await db
      .select()
      .from(user_game_progress)
      .where(and(
        eq(user_game_progress.userId, userId),
        eq(user_game_progress.levelId, levelId)
      ));
    return progress;
  }

  async updateUserGameProgress(userId: string, levelId: number, progress: number, saved_day?: Date): Promise<UserGameProgress | undefined> {
    // Проверяем, существует ли запись о прогрессе
    const existing = await this.getUserLevelProgress(userId, levelId);
    let isFirstVisit = !existing; // Флаг для отслеживания первого взаимодействия с уровнем
    
    let result: UserGameProgress | undefined;
    let levelWasCompleted = false;
    let gameLevel;
    
    if (existing) {
      // Получаем информацию об уровне для проверки завершения
      gameLevel = await this.getGameLevelById(levelId);
      const shouldComplete = gameLevel ? progress >= gameLevel.days_required : false;
      
      // Проверяем, завершается ли уровень после этого обновления
      if (shouldComplete && !existing.completed) {
        levelWasCompleted = true;

        // Награждаем пользователя монетами за завершение уровня
        if (gameLevel) {
          await this.updateUser(userId, {
            coins: (await this.getUserByTelegramId(userId))?.coins + (gameLevel.points_reward * 2),
          });
        }

        const nextLevel = await this.getGameLevelByLevel((gameLevel?.level || 1) + 1);

        // Автоматически создаем запись для следующего уровня
        if (nextLevel) {
          await this.updateUser(userId, {
            level: nextLevel.level,
          });
          // Проверяем, нет ли уже записи для следующего уровня
          const nextLevelProgress = await this.getUserLevelProgress(userId, nextLevel.id);
          if (!nextLevelProgress) {
            await db.insert(user_game_progress).values({
              userId,
              levelId: nextLevel.id,
              progress_days: 0,
              stars_earned: 0,
              completed: false,
              levelStartDate: null
            });
            
            // Создаем активность об открытии нового уровня
            await this.createActivity({
              userId,
              type: 'level_unlocked',
              description: `Открыт новый уровень ${nextLevel.level}: ${nextLevel.name}`,
              pointsEarned: 0
            });
          }
        }
      }
      
      // Обновляем существующую запись
      const updateData: Partial<UserGameProgress> = {
        progress_days: progress,
        completed: existing.completed || shouldComplete
      };

      if (saved_day) {
        updateData.saved_day = saved_day;
      }
      
      // Устанавливаем дату начала уровня, если ее нет и это первое задание (progress = 1)
      if (progress === 1 && !existing.levelStartDate) {
        updateData.levelStartDate = new Date();
        console.log(`Установлена начальная дата прогресса для пользователя ${userId} на уровне ${levelId}: ${updateData.levelStartDate}`);
      }
      
      const [updated] = await db
        .update(user_game_progress)
        .set(updateData)
        .where(and(
          eq(user_game_progress.userId, userId),
          eq(user_game_progress.levelId, levelId)
        ))
        .returning();
      result = updated;
    } else {
      // Создаем новую запись с установкой даты начала уровня
      const [created] = await db
        .insert(user_game_progress)
        .values({
          userId,
          levelId,
          progress_days: progress,
          stars_earned: 0,
          completed: false,
          saved_day: saved_day || null,
          levelStartDate: progress === 1 ? new Date() : null // Если выполнено первое задание на уровне, то устанавливаем текущую дату как дату начала уровня
        })
        .returning();
      result = created;
    }
    
    // Обновляем достижения за знакомство с игровыми разделами, если это первое посещение
    if (isFirstVisit) {
      this.updateGameSectionExplorationAchievement(userId)
        .catch(err => {
          console.error('Ошибка при обновлении достижения "Первое знакомство":', err);
        });
    }
    
    // Если уровень был завершен после этого обновления, автоматически выполняем переход на следующий уровень
    if (levelWasCompleted && gameLevel) {
      console.log(`Уровень ${gameLevel.level} завершен для пользователя ${userId} - выполняем переход на следующий уровень`);
      this.completeUserGameLevel(userId, levelId)
        .then(() => {
          console.log(`Пользователь ${userId} успешно переведен на следующий уровень после завершения уровня ${gameLevel?.level}`);
        })
        .catch(err => {
          console.error(`Ошибка при автоматическом повышении уровня пользователя ${userId}:`, err);
        });
    }
    
    return result;
  }
  
  async resetUserGameProgress(userId: string, levelId: number): Promise<UserGameProgress | undefined> {
    // Проверяем, существует ли запись о прогрессе
    const existing = await this.getUserLevelProgress(userId, levelId);
    
    // Получаем пользователя, чтобы проверить наличие защиты от сброса
    const user = await this.getUserByTelegramId(userId);
    
    // Если у пользователя есть защита от сброса, активируем ее и не сбрасываем прогресс
    if (user && user.skipLevelReset) {
      console.log(`Защита от сброса прогресса активирована для пользователя ${userId}`);
      
      // Получаем информацию об уровне
      const level = await this.getGameLevelById(levelId);
      if (!level) {
        return undefined;
      }
      
      // Отключаем защиту от сброса после использования
      await db
        .update(users)
        .set({ skipLevelReset: false })
        .where(eq(users.telegram_id, userId))
        .returning();
      
      // Создаем запись об активности использования защиты
      await this.createActivity({
        userId,
        type: 'level_protection_used',
        description: `Использована защита от сброса прогресса на уровне ${level.name}`,
        pointsEarned: 0,
        coinsEarned: 0
      });
      
      // Возвращаем текущий прогресс без изменений
      return existing;
    }
    
    // Если защиты нет или если она уже была использована, сбрасываем прогресс
    if (existing) {
      // Сбрасываем прогресс (дни) до 0 и убираем дату начала, но сохраняем другие данные
      const [reset] = await db
        .update(user_game_progress)
        .set({ 
          progress_days: 0,
          // Сбрасываем дату начала уровня
          levelStartDate: null,
          // Если уровень был завершен ранее, оставляем его завершенным
          completed: existing.completed  
        })
        .where(and(
          eq(user_game_progress.userId, userId),
          eq(user_game_progress.levelId, levelId)
        ))
        .returning();
        
      // Создаем запись об активности сброса прогресса
      await this.createActivity({
        userId,
        type: 'level_reset',
        description: `Прогресс уровня ${levelId} был сброшен`,
        pointsEarned: 0
      });
      
      return reset;
    } else {
      // Если записи не существует, создаем новую с нулевым прогрессом
      const [created] = await db
        .insert(user_game_progress)
        .values({
          userId,
          levelId,
          progress_days: 0,
          stars_earned: 0,
          completed: false
        })
        .returning();
      return created;
    }
  }

  async completeUserGameLevel(userId: string, levelId: number): Promise<UserGameProgress | undefined> {
    // Получаем информацию об уровне
    const gameLevel = await this.getGameLevelById(levelId);
    if (!gameLevel) return undefined;
    
    // Получаем текущий прогресс пользователя
    const progress = await this.getUserLevelProgress(userId, levelId);
    
    if (progress) {
      // Если уровень уже завершен, просто вернем текущий прогресс
      if (progress.completed) {
        console.log(`Уровень ${gameLevel.level} уже завершен для пользователя ${userId}`);
        return progress;
      }
      
      // Отмечаем уровень как завершенный и выдаем награду
      const [completed] = await db
        .update(user_game_progress)
        .set({ 
          completed: true, 
          stars_earned: gameLevel.points_reward,
          completed_at: new Date() 
        })
        .where(and(
          eq(user_game_progress.userId, userId),
          eq(user_game_progress.levelId, levelId)
        ))
        .returning();
      
      if (completed) {
        // Обновляем points пользователя
        const user = await this.getUserByTelegramId(userId);
        if (user) {
          console.log(`Начисление звезд пользователю ${userId}:`, {
            текущее_количество: user.earned_points || 0,
            награда_за_уровень: gameLevel.points_reward,
            новое_количество: (user.earned_points || 0) + gameLevel.points_reward
          });
          
          // Добавляем звезды пользователю в любом случае
          await this.updateUser(userId, { 
            earned_points: (user.earned_points || 0) + gameLevel.points_reward 
          });
          
          // Проверяем, был ли это последний уровень игры
          const isMaxLevel = gameLevel.level >= 10;
          
          // Если это не максимальный уровень, автоматически повышаем уровень пользователя
          if (!isMaxLevel) {
            const nextLevel = gameLevel.level + 1; // Берем следующий уровень на основе текущего завершенного
            
            // Обновляем уровень пользователя
            await this.updateUser(userId, { 
              level: nextLevel
            });
            
            // Создаем активность о повышении уровня
            await this.createActivity({
              userId,
              type: 'level_up',
              description: `Повышен уровень до ${nextLevel}`,
              pointsEarned: 0
            });
            
            // Автоматически открываем следующий уровень на карте игры
            try {
              // Находим следующий уровень на карте
              const nextGameLevel = await this.getGameLevelByLevel(nextLevel);
              
              if (nextGameLevel) {
                console.log(`Автоматически открываем следующий уровень ${nextGameLevel.level} для пользователя ${userId}`);
                
                // Проверяем, есть ли уже запись о прогрессе для следующего уровня
                const nextLevelProgress = await this.getUserLevelProgress(userId, nextGameLevel.id);

                if (!nextLevelProgress) {
                  // Если записи нет, создаем ее с нулевым прогрессом
                  console.log(`Создаем запись о прогрессе для уровня ${nextGameLevel.level}`);
                  await db
                    .insert(user_game_progress)
                    .values({
                      userId,
                      levelId: nextGameLevel.id,
                      progress_days: 0,
                      stars_earned: 0,
                      completed: false,
                      levelStartDate: null,
                    });
                  
                  // Создаем активность об открытии нового уровня
                  await this.createActivity({
                    userId,
                    type: 'level_unlocked',
                    description: `Открыт новый уровень ${nextGameLevel.level}: ${nextGameLevel.name}`,
                    pointsEarned: 0
                  });
                } else {
                  console.log(`Запись о прогрессе для уровня ${nextGameLevel.level} уже существует:`, nextLevelProgress);
                }
              } else {
                console.log(`Не удалось найти следующий уровень ${nextLevel} в базе данных`);
              }
            } catch (error) {
              console.error('Ошибка при автоматическом открытии следующего уровня:', error);
            }
          }
          
          // Создаем запись об активности завершения уровня
          await this.createActivity({
            userId,
            type: 'level_completed',
            description: `Завершен уровень ${gameLevel.level}: ${gameLevel.name}`,
            pointsEarned: gameLevel.points_reward
          });
        }
      }
      
      return completed;
    }
    
    return progress;
  }

  async convertStarsToCoins(userId: string, starsAmount: number): Promise<boolean> {
    try {
      // Получаем данные пользователя
      const user = await this.getUserByTelegramId(userId);
      if (!user || (user.earned_points || 0) < starsAmount) {
        return false; // Недостаточно звезд
      }
      
      // Рассчитываем количество монет (1 звезда = 2 монеты)
      const coinsToAdd = Math.floor(starsAmount * 2);
      
      // Обновляем данные пользователя
      await this.updateUser(userId, {
        earned_points: (user.earned_points || 0) - starsAmount,
        coins: (user.coins || 0) + coinsToAdd
      });
      
      // Создаем запись об активности
      await this.createActivity({
        userId,
        type: 'stars_converted',
        description: `Конвертировано ${starsAmount} звезд в ${coinsToAdd} монет`,
        coinsEarned: coinsToAdd
      });
      
      return true;
    } catch (error) {
      console.error('Error converting stars to coins:', error);
      return false;
    }
  }
  
  // Методы для сезонов рейтингов
  async getSeasons(): Promise<RatingSeason[]> {
    return db.select().from(rating_seasons).orderBy(desc(rating_seasons.start_date));
  }
  
  async getCurrentSeason(): Promise<RatingSeason | undefined> {
    const now = new Date();
    const [currentSeason] = await db
      .select()
      .from(rating_seasons)
      .where(and(
        sql`${rating_seasons.start_date} <= NOW()`,
        sql`${rating_seasons.end_date} >= NOW()`,
        eq(rating_seasons.is_active, true)
      ))
      .limit(1);
    
    return currentSeason;
  }
  
  async getSeasonById(id: number): Promise<RatingSeason | undefined> {
    const [season] = await db.select().from(rating_seasons).where(eq(rating_seasons.id, id));
    return season;
  }
  
  async createSeason(season: InsertRatingSeason): Promise<RatingSeason> {
    // При создании нового активного сезона деактивируем все остальные активные сезоны
    if (season.is_active) {
      await db.update(rating_seasons).set({ is_active: false }).where(eq(rating_seasons.is_active, true));
    }
    
    const [newSeason] = await db.insert(rating_seasons).values(season).returning();
    return newSeason;
  }
  
  async updateSeason(id: number, updates: Partial<Omit<RatingSeason, "id">>): Promise<RatingSeason | undefined> {
    // При обновлении сезона до активного, деактивируем все остальные активные сезоны
    if (updates.is_active) {
      await db.update(rating_seasons).set({ is_active: false }).where(and(
        eq(rating_seasons.is_active, true),
        not(eq(rating_seasons.id, id))
      ));
    }
    
    const [updatedSeason] = await db
      .update(rating_seasons)
      .set(updates)
      .where(eq(rating_seasons.id, id))
      .returning();
    
    return updatedSeason;
  }
  
  // Методы для рейтингов пользователей
  async getUserRatings(userId: string, seasonId?: number): Promise<UserRating[]> {
    const query = db.select().from(user_ratings).where(eq(user_ratings.userId, userId));
    
    if (seasonId) {
      query.where(eq(user_ratings.seasonId, seasonId));
    }
    
    return query.orderBy(desc(user_ratings.points));
  }
  
  async getUserRatingInSeason(userId: string, seasonId: number): Promise<UserRating | undefined> {
    const [rating] = await db
      .select()
      .from(user_ratings)
      .where(and(
        eq(user_ratings.userId, userId),
        eq(user_ratings.seasonId, seasonId)
      ));
    
    return rating;
  }
  
  async updateUserRating(userId: string, seasonId: number, updates: Partial<Omit<UserRating, "id" | "userId" | "seasonId">>): Promise<UserRating | undefined> {
    // Проверяем, существует ли рейтинг для пользователя в данном сезоне
    const existing = await this.getUserRatingInSeason(userId, seasonId);
    
    if (existing) {
      // Обновляем существующий рейтинг
      const [updatedRating] = await db
        .update(user_ratings)
        .set({
          ...updates,
          updated_at: new Date()
        })
        .where(and(
          eq(user_ratings.userId, userId),
          eq(user_ratings.seasonId, seasonId)
        ))
        .returning();
      
      return updatedRating;
    } else {
      // Создаем новую запись рейтинга
      const [newRating] = await db
        .insert(user_ratings)
        .values({
          userId,
          seasonId,
          points: updates.points || 0,
          duel_wins: updates.duel_wins || 0,
          duel_losses: updates.duel_losses || 0,
          tasks_completed: updates.tasks_completed || 0,
          rank: updates.rank
        })
        .returning();
      
      return newRating;
    }
  }
  
  async incrementUserDuelWin(userId: string, seasonId: number, pointsToAdd: number): Promise<UserRating | undefined> {
    const rating = await this.getUserRatingInSeason(userId, seasonId);
    
    if (rating) {
      // Обновляем существующий рейтинг
      return this.updateUserRating(userId, seasonId, {
        points: rating.points + pointsToAdd,
        duel_wins: rating.duel_wins + 1
      });
    } else {
      // Создаем новую запись рейтинга
      return this.updateUserRating(userId, seasonId, {
        points: pointsToAdd,
        duel_wins: 1
      });
    }
  }
  
  async incrementUserDuelLoss(userId: string, seasonId: number): Promise<UserRating | undefined> {
    const rating = await this.getUserRatingInSeason(userId, seasonId);
    
    if (rating) {
      // Обновляем существующий рейтинг
      return this.updateUserRating(userId, seasonId, {
        duel_losses: rating.duel_losses + 1
      });
    } else {
      // Создаем новую запись рейтинга
      return this.updateUserRating(userId, seasonId, {
        duel_losses: 1
      });
    }
  }
  
  async getTopUserRatings(seasonId: number, limit: number = 50): Promise<(UserRating & { user: User })[]> {
    const topRatings = await db
      .select({
        rating: user_ratings,
        user: users
      })
      .from(user_ratings)
      .innerJoin(users, eq(user_ratings.userId, users.telegram_id))
      .where(eq(user_ratings.seasonId, seasonId))
      .orderBy(desc(user_ratings.points))
      .limit(limit);
    
    return topRatings.map(r => ({...r.rating, user: r.user}));
  }

  async publicBlogPost(data) {
    await db.insert(blog).values(data);
  }

  async getBlogPostById(id: number): Promise<any | undefined> {
    const [post] = await db.select().from(blog).where(eq(blog.message_id, id));
    return post;
  }

  async getBlogPosts(): Promise<any | undefined> {
    const posts = await db.select().from(blog).orderBy(desc(blog.pinned), desc(blog.date));
    return posts;
  }

  async pinBlogPost(id: number) {
    const pinned = (await db.select().from(blog).where(eq(blog.message_id, id)))[0].pinned;
    await db.update(blog).set({pinned: !pinned}).where(eq(blog.message_id, id));
    return !pinned;
  }

  async likeBlogPost(id: number) {
    const blogLikes = (await db.select().from(blog).where(eq(blog.message_id, id)))[0].likes;
    await db.update(blog).set({likes: blogLikes + 1}).where(eq(blog.message_id, id));
  }

  async dislikeBlogPost(id: number) {
    const blogDislikes = (await db.select().from(blog).where(eq(blog.message_id, id)))[0].dislikes;
    await db.update(blog).set({dislikes: blogDislikes + 1}).where(eq(blog.message_id, id));
  }

  async removelikeBlogPost(id: number) {
    const blogLikes = (await db.select().from(blog).where(eq(blog.message_id, id)))[0].likes;
    await db.update(blog).set({likes: blogLikes - 1}).where(eq(blog.message_id, id));
  }

  async removedislikeBlogPost(id: number) {
    const blogDislikes = (await db.select().from(blog).where(eq(blog.message_id, id)))[0].dislikes;
    await db.update(blog).set({dislikes: blogDislikes - 1}).where(eq(blog.message_id, id));
  }

  async updateBlogPostText(id: number, text: string): Promise<boolean> {
    const res = await db.update(blog).set({ text }).where(eq(blog.message_id, id));
    return true;
  }

  async deleteBlogPost(id: number) {
    await db.delete(blog).where(eq(blog.message_id, id));
  }
  
  async recalculateUserRanks(seasonId: number): Promise<void> {
    // Получаем все рейтинги для данного сезона, отсортированные по очкам
    const ratings = await db
      .select()
      .from(user_ratings)
      .where(eq(user_ratings.seasonId, seasonId))
      .orderBy(desc(user_ratings.points));
    
    // Обновляем ранг для каждого рейтинга
    for (let i = 0; i < ratings.length; i++) {
      const rank = i + 1;
      await db
        .update(user_ratings)
        .set({ rank })
        .where(eq(user_ratings.id, ratings[i].id));
    }
  }
  
  // Методы для командных рейтингов
  async getTeamRatings(teamId: string, seasonId?: number): Promise<TeamRating[]> {
    const query = db.select().from(team_ratings).where(eq(team_ratings.teamId, teamId));
    
    if (seasonId) {
      query.where(eq(team_ratings.seasonId, seasonId));
    }
    
    return query.orderBy(desc(team_ratings.points));
  }
  
  async getTeamRatingInSeason(teamId: string, seasonId: number): Promise<TeamRating | undefined> {
    const [rating] = await db
      .select()
      .from(team_ratings)
      .where(and(
        eq(team_ratings.teamId, teamId),
        eq(team_ratings.seasonId, seasonId)
      ));
    
    return rating;
  }
  
  // Генерирует идентификатор команды на основе отсортированного списка участников
  private generateTeamId(members: string[]): string {
    // Сортируем ID участников, чтобы обеспечить стабильный ID команды
    const sortedMembers = [...members].sort();
    return sortedMembers.join('|');
  }
  
  async getOrCreateTeamRating(teamMembers: string[], seasonId: number): Promise<TeamRating> {
    const teamId = this.generateTeamId(teamMembers);
    
    // Проверяем, существует ли рейтинг для этой команды в данном сезоне
    let teamRating = await this.getTeamRatingInSeason(teamId, seasonId);
    
    if (!teamRating) {
      // Создаем новую запись рейтинга команды
      const [newRating] = await db
        .insert(team_ratings)
        .values({
          teamId,
          seasonId,
          points: 0,
          duel_wins: 0,
          duel_losses: 0,
          members: teamMembers
        })
        .returning();
      
      teamRating = newRating;
    }
    
    return teamRating;
  }
  
  async updateTeamRating(teamId: string, seasonId: number, updates: Partial<Omit<TeamRating, "id" | "teamId" | "seasonId">>): Promise<TeamRating | undefined> {
    // Проверяем, существует ли рейтинг для команды в данном сезоне
    const existing = await this.getTeamRatingInSeason(teamId, seasonId);
    
    if (existing) {
      // Обновляем существующий рейтинг
      const [updatedRating] = await db
        .update(team_ratings)
        .set({
          ...updates,
          updated_at: new Date()
        })
        .where(and(
          eq(team_ratings.teamId, teamId),
          eq(team_ratings.seasonId, seasonId)
        ))
        .returning();
      
      return updatedRating;
    } else {
      // Возвращаем undefined, так как команда должна быть создана через getOrCreateTeamRating
      return undefined;
    }
  }
  
  async incrementTeamDuelWin(teamId: string, seasonId: number, pointsToAdd: number): Promise<TeamRating | undefined> {
    const rating = await this.getTeamRatingInSeason(teamId, seasonId);
    
    if (rating) {
      // Обновляем существующий рейтинг
      return this.updateTeamRating(teamId, seasonId, {
        points: rating.points + pointsToAdd,
        duel_wins: rating.duel_wins + 1
      });
    }
    
    return undefined;
  }
  
  async incrementTeamDuelLoss(teamId: string, seasonId: number): Promise<TeamRating | undefined> {
    const rating = await this.getTeamRatingInSeason(teamId, seasonId);
    
    if (rating) {
      // Обновляем существующий рейтинг
      return this.updateTeamRating(teamId, seasonId, {
        duel_losses: rating.duel_losses + 1
      });
    }
    
    return undefined;
  }
  
  async getTopTeamRatings(seasonId: number, limit: number = 30): Promise<TeamRating[]> {
    return db
      .select()
      .from(team_ratings)
      .where(eq(team_ratings.seasonId, seasonId))
      .orderBy(desc(team_ratings.points))
      .limit(limit);
  }
  
  async recalculateTeamRanks(seasonId: number): Promise<void> {
    // Получаем все рейтинги команд для данного сезона, отсортированные по очкам
    const ratings = await db
      .select()
      .from(team_ratings)
      .where(eq(team_ratings.seasonId, seasonId))
      .orderBy(desc(team_ratings.points));
    
    // Обновляем ранг для каждого рейтинга
    for (let i = 0; i < ratings.length; i++) {
      const rank = i + 1;
      await db
        .update(team_ratings)
        .set({ rank })
        .where(eq(team_ratings.id, ratings[i].id));
    }
  }
  
  // Методы для обновления достижений за дуэли
  
  // Обновляет достижения за победы в дуэлях
  async updateDuelWinAchievements(userId: string): Promise<void> {
    try {
      // Получаем все дуэли пользователя, в которых он победил
      const wonDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            eq(duels.status, 'completed'),
            or(
              eq(duels.winner_id, userId),
              and(
                eq(duels.winning_team, 'team_a'),
                  sql`${duels.team_a}::jsonb ? ${userId}`
              ),
              and(
                eq(duels.winning_team, 'team_b'),
                  sql`${duels.team_b}::jsonb ? ${userId}`
              )
            )
          )
        );
      
      // Количество выигранных дуэлей
      const wonDuelsCount = wonDuels.length;
      
      // Обновляем достижения для дуэлей
      
      // "Дуэлянт" - участие в 5 дуэлях
      const duelistAchievement = await this.getAchievementByName('Дуэлянт');
      if (duelistAchievement) {
        const participatedDuels = await db
          .select()
          .from(duels)
          .where(
            or(
              eq(duels.challenger_id, userId),
                sql`${duels.participants}::jsonb ? ${userId}`,
                sql`${duels.team_a}::jsonb ? ${userId}`,
                sql`${duels.team_b}::jsonb ? ${userId}`
            )
          );
        
        await this.updateUserAchievement(userId, duelistAchievement.id, participatedDuels.length);
      }
      
      // "Мастер дуэлей" - участие в 20 дуэлях
      const masterDuelistAchievement = await this.getAchievementByName('Мастер дуэлей');
      if (masterDuelistAchievement) {
        const participatedDuels = await db
          .select()
          .from(duels)
          .where(
            or(
              eq(duels.challenger_id, userId),
                sql`${duels.participants}::jsonb ? ${userId}`,
                sql`${duels.team_a}::jsonb ? ${userId}`,
                sql`${duels.team_b}::jsonb ? ${userId}`
            )
          );
        
        await this.updateUserAchievement(userId, masterDuelistAchievement.id, participatedDuels.length);
      }
      
      // "Победитель" - выигрыш 3 дуэлей
      const winnerAchievement = await this.getAchievementByName('Победитель');
      if (winnerAchievement) {
        await this.updateUserAchievement(userId, winnerAchievement.id, wonDuelsCount);
      }
      
      // "Чемпион" - выигрыш 10 дуэлей
      const championAchievement = await this.getAchievementByName('Чемпион');
      if (championAchievement) {
        await this.updateUserAchievement(userId, championAchievement.id, wonDuelsCount);
      }
      
      // "Непобедимый" - выигрыш 30 дуэлей
      const invincibleAchievement = await this.getAchievementByName('Непобедимый');
      if (invincibleAchievement) {
        await this.updateUserAchievement(userId, invincibleAchievement.id, wonDuelsCount);
      }
      //
      // // "Магнат" - заработать 1000 монет с дуэлей
      // const tycoonAchievement = await this.getAchievementByName('Магнат');
      // if (tycoonAchievement) {
      //   // Получаем все активности связанные с выигрышем в дуэлях
      //   const duelActivities = await db
      //     .select()
      //     .from(activities)
      //     .where(
      //       and(
      //         eq(activities.userId, userId),
      //         or(
      //           eq(activities.type, 'duel_win_reward'),
      //           eq(activities.type, 'duel_creator_reward')
      //         )
      //       )
      //     );
      //
      //   // Вычисляем общую сумму заработанных монет
      //   const totalCoinsEarned = duelActivities.reduce((sum, activity) =>
      //     sum + (activity.coinsEarned || 0), 0);
      //
      //   await this.updateUserAchievement(userId, tycoonAchievement.id, totalCoinsEarned);
      // }
      
      // "Серийный победитель" - выиграть 5 дуэлей подряд
      const serialWinnerAchievement = await this.getAchievementByName('Серийный победитель');
      if (serialWinnerAchievement) {
        // Получаем все дуэли пользователя, отсортированные по дате завершения
        const userDuels = await db
          .select()
          .from(duels)
          .where(
            and(
              eq(duels.status, 'completed'),
              or(
                eq(duels.challenger_id, userId),
                eq(duels.opponent_id, userId),
                  sql`${duels.team_a}::jsonb ? ${userId}`,
                  sql`${duels.team_b}::jsonb ? ${userId}`
              )
            )
          )
          .orderBy(desc(duels.completed_at));
        
        // Определяем максимальное количество побед подряд
        let currentStreak = 0;
        let maxStreak = 0;
        
        for (const duel of userDuels) {
          const isWinner = 
            duel.winner_id === userId || 
            (duel.winning_team === 'team_a' && duel.team_a.includes(userId)) ||
            (duel.winning_team === 'team_b' && duel.team_b.includes(userId));
          
          if (isWinner) {
            currentStreak++;
            maxStreak = Math.max(maxStreak, currentStreak);
          } else {
            currentStreak = 0;
          }
        }
        
        await this.updateUserAchievement(userId, serialWinnerAchievement.id, maxStreak);
      }
    } catch (error) {
      console.error('Error updating duel win achievements:', error);
    }
  }
  
  // Обновляет достижения за командные дуэли
  async updateTeamDuelAchievements(userId: string): Promise<void> {
    try {
      // "Командный игрок" - участие в 5 командных дуэлях
      const teamPlayerAchievement = await this.getAchievementByName('Командный игрок');
      if (teamPlayerAchievement) {
        const teamDuels = await db
          .select()
          .from(duels)
          .where(
            and(
              eq(duels.type, 'team'),
              or(
                  sql`${duels.team_a}::jsonb ? ${userId}`,
                  sql`${duels.team_b}::jsonb ? ${userId}`
              )
            )
          );
        
        await this.updateUserAchievement(userId, teamPlayerAchievement.id, teamDuels.length);
      }
      
      // "Лидер команды" - выиграть 3 командные дуэли
      const teamLeaderAchievement = await this.getAchievementByName('Лидер команды');
      if (teamLeaderAchievement) {
        const wonTeamDuels = await db
          .select()
          .from(duels)
          .where(
            and(
              eq(duels.type, 'team'),
              eq(duels.status, 'completed'),
              or(
                and(
                  eq(duels.winning_team, 'team_a'),
                    sql`${duels.team_a}::jsonb ? ${userId}`
                ),
                and(
                  eq(duels.winning_team, 'team_b'),
                    sql`${duels.team_b}::jsonb ? ${userId}`
                )
              )
            )
          );
        
        await this.updateUserAchievement(userId, teamLeaderAchievement.id, wonTeamDuels.length);
      }
    } catch (error) {
      console.error('Error updating team duel achievements:', error);
    }
  }
  
  // Обновляет достижение "Организатор" для создателя дуэли
  async updateCreatorAchievement(userId: string): Promise<void> {
    try {
      const organizerAchievement = await this.getAchievementByName('Организатор');
      if (organizerAchievement) {
        // Получаем количество дуэлей, созданных пользователем
        const createdDuels = await db
          .select()
          .from(duels)
          .where(eq(duels.challenger_id, userId));
        
        await this.updateUserAchievement(userId, organizerAchievement.id, createdDuels.length);
      }
    } catch (error) {
      console.error('Error updating creator achievement:', error);
    }
  }
  
  /**
   * Обновляет достижения, связанные с участием в дуэлях
   * @param userId Идентификатор пользователя
   */
  async updateDuelParticipationAchievements(userId: string): Promise<void> {
    try {
      // Получаем достижение "Первая дуэль" (или аналогичное)
      const firstDuelAchievement = await this.getAchievementByName('Дуэлянт');
      
      if (firstDuelAchievement) {
        // Подсчитываем количество дуэлей, в которых участвовал пользователь
        const participatedDuels = await db
          .select({
            count: sql`count(*)`
          })
          .from(duels)
          .where(
            or(
              eq(duels.challenger_id, userId),
              eq(duels.opponent_id, userId),
                sql`${duels.participants}::jsonb ? ${userId}`,
                sql`${duels.team_a}::jsonb ? ${userId}`,
                sql`${duels.team_b}::jsonb ? ${userId}`
            )
          );
        
        const count = Number(participatedDuels[0]?.count || 0);
        
        // Обновляем прогресс достижения
        await this.updateUserAchievement(userId, firstDuelAchievement.id, count);
        
        // Если это первая дуэль пользователя, создаем активность
        if (count === 1) {
          await this.createActivity({
            userId,
            type: 'achievement_progress',
            description: `Прогресс достижения "${firstDuelAchievement.name}": 1/${firstDuelAchievement.requiredCount}`
          });
        }
      }
      
      // Получаем достижение "Командный игрок"
      const teamPlayerAchievement = await this.getAchievementByName('Командный игрок');
      
      if (teamPlayerAchievement) {
        // Подсчитываем количество командных дуэлей
        const teamDuels = await db
          .select({
            count: sql`count(*)`
          })
          .from(duels)
          .where(
            and(
              eq(duels.type, 'team'),
              or(
                  sql`${duels.participants}::jsonb ? ${userId}`,
                  sql`${duels.team_a}::jsonb ? ${userId}`,
                  sql`${duels.team_b}::jsonb ? ${userId}`
              )
            )
          );
        
        const teamCount = Number(teamDuels[0]?.count || 0);
        
        // Обновляем прогресс достижения
        await this.updateUserAchievement(userId, teamPlayerAchievement.id, teamCount);
      }
      
      // По аналогии можно добавить другие специфические достижения для дуэлей
    } catch (error) {
      console.error('Error updating duel participation achievements:', error);
    }
  }

  /**
   * Обновляет достижения пользователя, связанные с рефералами
   * Проверяет и обновляет прогресс достижений "Социализация" и "Социальная бабочка"
   */
  async updateReferralAchievements(userId: string): Promise<void> {
    try {
      console.log(`[ACHIEVEMENTS] Обновление достижений за рефералов для пользователя ${userId}`);
      
      // Получаем достижение "Социализация" (Пригласите 2 друзей)
      const socialization = await this.getAchievementByName('Социализация');
      
      // Получаем достижение "Социальная бабочка" (Пригласите 5 друзей)
      const socialButterfly = await this.getAchievementByName('Социальная бабочка');
      
      if (!socialization && !socialButterfly) {
        console.log('[ACHIEVEMENTS] Достижения за рефералов не найдены');
        return;
      }
      
      // Получаем количество рефералов пользователя
      const referrals = await db
        .select()
        .from(referrals)
        .where(eq(referrals.referrer_id, userId));
      
      const referralsCount = referrals.length;
      console.log(`[ACHIEVEMENTS] Количество рефералов пользователя ${userId}: ${referralsCount}`);
      
      // Обновляем прогресс для достижения "Социализация"
      if (socialization) {
        await this.updateUserAchievement(userId, socialization.id, referralsCount);
        
        // Если достижение выполнено впервые, создаем запись в активности
        if (referralsCount >= socialization.requiredCount) {
          const userAchievement = await db
            .select()
            .from(user_achievements)
            .where(
              and(
                eq(user_achievements.userId, userId),
                eq(user_achievements.achievementId, socialization.id)
              )
            )
            .limit(1);
          
          if (userAchievement.length > 0 && userAchievement[0].completed) {
            console.log(`[ACHIEVEMENTS] Достижение "Социализация" выполнено пользователем ${userId}`);
          }
        }
      }
      
      // Обновляем прогресс для достижения "Социальная бабочка"
      if (socialButterfly) {
        await this.updateUserAchievement(userId, socialButterfly.id, referralsCount);
        
        // Если достижение выполнено впервые, создаем запись в активности
        if (referralsCount >= socialButterfly.requiredCount) {
          const userAchievement = await db
            .select()
            .from(user_achievements)
            .where(
              and(
                eq(user_achievements.userId, userId),
                eq(user_achievements.achievementId, socialButterfly.id)
              )
            )
            .limit(1);
          
          if (userAchievement.length > 0 && userAchievement[0].completed) {
            console.log(`[ACHIEVEMENTS] Достижение "Социальная бабочка" выполнено пользователем ${userId}`);
          }
        }
      }
    } catch (error) {
      console.error('[ACHIEVEMENTS] Ошибка при обновлении достижений за рефералов:', error);
    }
  }

  /**
   * Обновляет достижения пользователя, связанные с задачами
   * Проверяет и обновляет прогресс по всем достижениям категории "tasks"
   */
  async updateTasksRelatedAchievements(userId: string): Promise<void> {
    try {
      // Получаем все достижения категории "tasks"
      const taskAchievements = await db
        .select()
        .from(achievements)
        .where(eq(achievements.category, 'tasks'));
      
      if (taskAchievements.length === 0) {
        return; // Нет достижений, связанных с задачами
      }
      
      // Получаем количество выполненных задач пользователя
      const completedTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.status, 'completed')
          )
        );
      
      const completedTasksCount = completedTasks.length;
      
      // Обновляем прогресс для каждого достижения категории "tasks"
      for (const achievement of taskAchievements) {
        // Обновляем прогресс достижения
        const updatedAchievement = await this.updateUserAchievement(
          userId, 
          achievement.id, 
          completedTasksCount
        );
      }
      
      console.log(`Достижения по задачам обновлены для пользователя ${userId}. Выполнено задач: ${completedTasksCount}`);
    } catch (error) {
      console.error('Ошибка при обновлении достижений по задачам:', error);
    }
  }

  /**
   * Обновляет достижения пользователя, связанные со стабильностью
   * Проверяет и обновляет прогресс по всем достижениям категории "streaks"
   */
  async updateStreaksAchievements(userId: string): Promise<void> {
    try {
      // Получаем все достижения категории "streaks"
      const taskAchievements = await db
          .select()
          .from(achievements)
          .where(eq(achievements.category, 'streaks'));

      if (taskAchievements.length === 0) {
        return; // Нет достижений, связанных со стабильностью
      }

      // Получаем количество непрерывных дней пользователя
      const completedDays = await db
          .select()
          .from(users)
          .where(eq(users.telegram_id, userId));

      if (completedDays.length === 0) {
        return;
      }

      const completedDaysCount = completedDays[0].days_completed;

      // Обновляем прогресс для каждого достижения категории "streaks"
      for (const achievement of taskAchievements) {
        // Обновляем прогресс достижения
        const updatedAchievement = await this.updateUserAchievement(
            userId,
            achievement.id,
            completedDaysCount
        );
      }

      console.log(`Достижения по стабильности обновлены для пользователя ${userId}. Дней подряд: ${completedDaysCount}`);
    } catch (error) {
      console.error('Ошибка при обновлении достижений по стабильности:', error);
    }
  }
  
  /**
   * Обновляет достижения пользователя, связанные с созданием задач
   * Проверяет и обновляет прогресс по достижениям категории "task_creation"
   */
  async updateTaskCreationAchievements(userId: string): Promise<void> {
    try {
      // Получаем достижение "Первые шаги" (создать 10 задач)
      const firstStepsAchievement = await this.getAchievementByName('Первые шаги');
      
      if (!firstStepsAchievement) {
        return; // Достижение не найдено
      }
      
      // Получаем общее количество созданных задач (всех типов) пользователя
      const createdTasks = await db
        .select()
        .from(tasks)
        .where(eq(tasks.userId, userId));
      
      const createdTasksCount = createdTasks.length;
      
      // Обновляем прогресс для достижения "Первые шаги"
      const updatedAchievement = await this.updateUserAchievement(
        userId, 
        firstStepsAchievement.id, 
        createdTasksCount
      );
      
      // Если достижение было только что выполнено, создаем активность
      if (updatedAchievement && updatedAchievement.completed) {
        // Проверяем, было ли достижение ранее завершено
        const existing = await db
          .select()
          .from(user_achievements)
          .where(
            and(
              eq(user_achievements.userId, userId),
              eq(user_achievements.achievementId, firstStepsAchievement.id)
            )
          )
          .limit(1);
          
        // Если это новое достижение, создаем активность
        if (existing.length === 0 || (existing[0].completedAt === null && updatedAchievement.completedAt !== null)) {
          await this.createActivity({
            userId,
            type: 'achievement_unlocked',
            description: `Получено достижение "${firstStepsAchievement.name}"`,
            pointsEarned: 10,
            coinsEarned: firstStepsAchievement.rewardCoins || 10 // Награда за достижение
          });
        }
      }
      
      console.log(`Достижения по созданию задач обновлены для пользователя ${userId}. Создано задач: ${createdTasksCount}`);
    } catch (error) {
      console.error('Ошибка при обновлении достижений по созданию задач:', error);
    }
  }
  
  /**
   * Обновляет достижение "Первое знакомство" при посещении игровых разделов
   * @param userId Идентификатор пользователя
   */
  async updateGameSectionExplorationAchievement(userId: string): Promise<void> {
    try {
      // Получаем достижение "Первое знакомство" или похожее
      // Пробуем найти достижение по части имени или описания,
      // так как точное название может отличаться
      const explorationAchievements = await db
        .select()
        .from(achievements)
        .where(
          or(
            sql`${achievements.name} ILIKE '%знакомство%'`,
            sql`${achievements.name} ILIKE '%исследование%'`,
            sql`${achievements.description} ILIKE '%знакомство%'`,
            sql`${achievements.description} ILIKE '%исследование%'`
          )
        );
      
      // Если достижение найдено, обновляем прогресс
      if (explorationAchievements.length > 0) {
        const explorationAchievement = explorationAchievements[0];
        
        // Получаем все уровни, которые посетил пользователь
        const visitedLevels = await db
          .select()
          .from(user_game_progress)
          .where(eq(user_game_progress.userId, userId));
        
        // Считаем количество уникальных посещенных уровней
        const visitedLevelsCount = visitedLevels.length;
        
        // Получаем статус достижения пользователя
        const userAchievement = await db
          .select()
          .from(user_achievements)
          .where(and(
            eq(user_achievements.userId, userId),
            eq(user_achievements.achievementId, explorationAchievement.id)
          ))
          .limit(1);
        
        // Определяем, выполнено ли достижение
        const isCompleted = visitedLevelsCount >= explorationAchievement.requiredCount;
        
        if (userAchievement.length === 0) {
          // Если у пользователя нет этого достижения, создаем запись
          await db
            .insert(user_achievements)
            .values({
              userId,
              achievementId: explorationAchievement.id,
              progress: visitedLevelsCount,
              completed: isCompleted,
              completedAt: isCompleted ? new Date() : null
            });
          
          // Если достижение выполнено сразу, создаем запись об активности
          if (isCompleted) {
            await this.createActivity({
              userId,
              type: 'achievement_unlocked',
              description: `Получено достижение "${explorationAchievement.name}"`
            });
          }
        } else {
          // Обновляем существующее достижение
          const achievement = userAchievement[0];
          const wasCompleted = achievement.completed;
          
          if (visitedLevelsCount > achievement.progress || (isCompleted && !wasCompleted)) {
            await db
              .update(user_achievements)
              .set({
                progress: visitedLevelsCount,
                completed: isCompleted,
                completedAt: isCompleted && !wasCompleted ? new Date() : achievement.completedAt
              })
              .where(eq(user_achievements.id, achievement.id));
            
            // Если достижение только что выполнено, создаем запись об активности
            if (isCompleted && !wasCompleted) {
              await this.createActivity({
                userId,
                type: 'achievement_unlocked',
                description: `Получено достижение "${explorationAchievement.name}"`
              });
            }
          }
        }
      }
    } catch (error) {
      console.error('Ошибка при обновлении достижения за исследование игровых разделов:', error);
    }
  }
  
  /**
   * Обновляет социальные достижения, связанные с реферальной системой
   * @param userId Идентификатор пользователя
   */
  async updateSocialAchievements(userId: string): Promise<void> {
    try {
      // Получаем все социальные достижения
      const socialAchievements = await db
        .select()
        .from(achievements)
        .where(eq(achievements.category, 'social'));
      
      if (socialAchievements.length === 0) {
        return; // Нет социальных достижений
      }
      
      // Получаем количество рефералов
      const referrals = await this.getReferrals(userId);
      const referralsCount = referrals.length;
      
      // Обрабатываем достижения, связанные с приглашением друзей в систему (рефералы)
      const inviteAchievements = socialAchievements.filter(a => 
        a.description.toLowerCase().includes('пригласите')
      );
      
      for (const achievement of inviteAchievements) {
        await this.updateUserAchievement(userId, achievement.id, referralsCount);
      }
      
      // Обрабатываем достижения, связанные с добавлением друзей 
      // Для простоты считаем, что "добавить друзей" - это тоже рефералы
      const addFriendsAchievements = socialAchievements.filter(a => 
        a.description.toLowerCase().includes('добавьте')
      );
      
      for (const achievement of addFriendsAchievements) {
        await this.updateUserAchievement(userId, achievement.id, referralsCount);
      }
      
      // Обрабатываем достижения, связанные с социальной активностью и влиянием
      const socialInfluenceAchievements = socialAchievements.filter(a => 
        !addFriendsAchievements.includes(a) && 
        !inviteAchievements.includes(a) &&
        (a.name.toLowerCase().includes('влиятельн') || 
         a.name.toLowerCase().includes('социальн') ||
         a.name.toLowerCase().includes('сеть'))
      );
      
      for (const achievement of socialInfluenceAchievements) {
        await this.updateUserAchievement(userId, achievement.id, referralsCount);
      }
      
    } catch (error) {
      console.error('Ошибка при обновлении социальных достижений:', error);
    }
  }

  /**
   * Обновляет экономические достижения (монеты, рубли)
   * Отслеживает максимальные значения, которые были у пользователя
   * @param userId Идентификатор пользователя
   * @param type Тип экономического достижения ('coins' или 'rubles')
   * @param value Текущее значение
   */
  async updateEconomicAchievements(userId: string, type: 'coins' | 'rubles', value: number): Promise<void> {
    try {

      // Получаем все достижения соответствующего типа
      const economicAchievements = await db
        .select()
        .from(achievements)
        .where(eq(achievements.type, type));
      
      if (economicAchievements.length === 0) {
        return; // Нет экономических достижений данного типа
      }

      // Получаем текущие экономические достижения пользователя
      const userEconomicAchievements = await db
        .select()
        .from(user_achievements)
        .innerJoin(
          achievements, 
          and(
            eq(user_achievements.achievementId, achievements.id),
            eq(achievements.type, type)
          )
        )
        .where(eq(user_achievements.userId, userId));
      
      // Находим максимальный прогресс среди существующих достижений
      // Это позволяет отслеживать максимальное количество, которое когда-либо было у пользователя
      const maxExistingProgress = userEconomicAchievements.length > 0
        ? Math.max(...userEconomicAchievements.map(a => a.user_achievements.progress))
        : 0;
      
      // Получаем информацию о пользователе, чтобы проверить на наличие полной версии
      const user = await this.getUserByTelegramId(userId);
      const hasPremium = user && user.allLevelsUnlocked;
      
      // Применяем бонус для пользователей с полной версией игры: +15% к прогрессу
      let adjustedValue = value;
      if (hasPremium) {
        adjustedValue = Math.floor(value * 1.15); // +15% бонус для премиум пользователей
        console.log(`Premium user ${userId} received bonus progress: ${value} -> ${adjustedValue}`);
      }
      
      // Используем максимальное значение из текущего (с учетом бонуса) и предыдущего максимального
      const maxValue = Math.max(adjustedValue, maxExistingProgress);
      
      // Для каждого достижения проверяем выполнение
      for (const achievement of economicAchievements) {
        // Получаем текущий прогресс пользователя по этому достижению
        const userAchievement = await db
          .select()
          .from(user_achievements)
          .where(and(
            eq(user_achievements.userId, userId),
            eq(user_achievements.achievementId, achievement.id)
          ))
          .limit(1);
        
        // Пользователям с полной версией требуется на 15% меньше действий для выполнения достижения
        const requiredCountForUser =  achievement.requiredCount;
          
        const isCompleted = maxValue >= requiredCountForUser;
        
        if (userAchievement.length === 0) {
          // Если у пользователя нет этого достижения, создаем новую запись
          await db
            .insert(user_achievements)
            .values({
              userId,
              achievementId: achievement.id,
              progress: maxValue,
              completed: isCompleted,
              completedAt: isCompleted ? new Date() : null
            });
            
          // Если достижение выполнено, создаем запись об активности
          if (isCompleted) {
            await this.createActivity({
              userId,
              type: 'achievement_unlocked',
              description: `Получено достижение "${achievement.name}"${hasPremium ? " (ускоренно)" : ""}`,
              coinsEarned: achievement.rewardCoins // Награда за достижение
            });
          }
        } else {
          // Обновляем существующее достижение
          const current = userAchievement[0];
          const wasCompleted = current.completed;
          
          // Обновляем прогресс только если он увеличился
          if (maxValue > current.progress || (isCompleted && !wasCompleted)) {
            await db
              .update(user_achievements)
              .set({
                progress: maxValue,
                completed: isCompleted,
                completedAt: isCompleted && !wasCompleted ? new Date() : current.completedAt
              })
              .where(eq(user_achievements.id, current.id));

            // Если достижение только что выполнено, создаем запись об активности
            if (isCompleted && !wasCompleted) {
              await this.createActivity({
                userId,
                type: 'achievement_unlocked',
                description: `Получено достижение "${achievement.name}"${hasPremium ? " (ускоренно)" : ""}`,
                coinsEarned: achievement.rewardCoins // Награда за достижение
              });
            }
          }
        }
      }
    } catch (error) {
      console.error(`Ошибка при обновлении достижений, связанных с ${type}:`, error);
    }
  }

  // Вспомогательный метод для получения достижения по имени
  async getAchievementByName(name: string): Promise<Achievement | undefined> {
    const [achievement] = await db
      .select()
      .from(achievements)
      .where(eq(achievements.name, name));
      
    return achievement;
  }

  // Wallpaper methods
  async getWallpapers(): Promise<Wallpaper[]> {
    return db.select().from(wallpapers).orderBy(wallpapers.required_level);
  }

  async getWallpapersByLevel(level: number): Promise<Wallpaper[]> {
    return db
      .select()
      .from(wallpapers)
      .where(
        // Показываем обои для текущего и более низких уровней
        or(
          eq(wallpapers.required_level, level),
          sql`${wallpapers.required_level} < ${level}`
        )
      )
      .orderBy(wallpapers.required_level);
  }

  async getWallpaperById(id: number): Promise<Wallpaper | undefined> {
    const [wallpaper] = await db
      .select()
      .from(wallpapers)
      .where(eq(wallpapers.id, id));
      
    return wallpaper;
  }

  async createWallpaper(wallpaper: InsertWallpaper): Promise<Wallpaper> {
    const [newWallpaper] = await db
      .insert(wallpapers)
      .values(wallpaper)
      .returning();
      
    return newWallpaper;
  }

  async getUserWallpapers(userId: string): Promise<(UserWallpaper & { wallpaper: Wallpaper })[]> {
    const userWallpapersWithDetails = await db
      .select({
        id: user_wallpapers.id,
        userId: user_wallpapers.userId,
        wallpaperId: user_wallpapers.wallpaperId,
        purchased_at: user_wallpapers.purchased_at,
        is_active: user_wallpapers.is_active,
        wallpaper: wallpapers
      })
      .from(user_wallpapers)
      .innerJoin(wallpapers, eq(user_wallpapers.wallpaperId, wallpapers.id))
      .where(eq(user_wallpapers.userId, userId));

    return userWallpapersWithDetails;
  }

  async purchaseWallpaper(userId: string, wallpaperId: number): Promise<UserWallpaper | undefined> {
    // Проверяем, существует ли обои
    const wallpaper = await this.getWallpaperById(wallpaperId);
    if (!wallpaper) {
      throw new Error('Обои не найдены');
    }

    // Проверяем, уже ли куплены эти обои
    const existing = await db
      .select()
      .from(user_wallpapers)
      .where(and(
        eq(user_wallpapers.userId, userId),
        eq(user_wallpapers.wallpaperId, wallpaperId)
      ));

    if (existing.length > 0) {
      return existing[0];
    }

    // Получаем информацию о пользователе
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Проверяем достаточно ли уровня для доступа к обоям
    if (user.level < wallpaper.required_level) {
      throw new Error(`Необходим уровень ${wallpaper.required_level} для доступа к этим обоям`);
    }

    // Проверяем достаточно ли монет для покупки платных обоев
    if (wallpaper.is_premium && wallpaper.price > 0) {
      if (user.coins < wallpaper.price) {
        throw new Error(`Недостаточно монет для покупки обоев. Требуется: ${wallpaper.price}`);
      }

      // Списываем монеты
      await this.updateUser(userId, { coins: user.coins - wallpaper.price });

      // Создаем запись об активности
      await this.createActivity({
        userId,
        type: 'wallpaper_purchase',
        description: `Куплены обои "${wallpaper.name}" за ${wallpaper.price} монет`,
        coinsEarned: -wallpaper.price
      });
    }

    // Добавляем обои в коллекцию пользователя
    const [userWallpaper] = await db
      .insert(user_wallpapers)
      .values({
        userId,
        wallpaperId,
        is_active: false
      })
      .returning();

    return userWallpaper;
  }

  async setActiveWallpaper(userId: string, wallpaperId: number): Promise<UserWallpaper | undefined> {
    // Проверяем, есть ли у пользователя эти обои
    const [userWallpaper] = await db
      .select()
      .from(user_wallpapers)
      .where(and(
        eq(user_wallpapers.userId, userId),
        eq(user_wallpapers.wallpaperId, wallpaperId)
      ));

    if (!userWallpaper) {
      throw new Error('Обои не найдены в коллекции пользователя');
    }

    // Сбрасываем активный статус для всех обоев пользователя
    await db
      .update(user_wallpapers)
      .set({ is_active: false })
      .where(eq(user_wallpapers.userId, userId));

    // Устанавливаем активные обои
    const [updatedUserWallpaper] = await db
      .update(user_wallpapers)
      .set({ is_active: true })
      .where(and(
        eq(user_wallpapers.userId, userId),
        eq(user_wallpapers.wallpaperId, wallpaperId)
      ))
      .returning();

    // Обновляем current_wallpaper_id у пользователя
    await this.updateUser(userId, { current_wallpaper_id: wallpaperId });

    // Сбрасываем пользовательские обои, если они были установлены
    if (userWallpaper) {
      await this.updateUser(userId, { custom_wallpaper_url: null });
    }

    return updatedUserWallpaper;
  }

  async enableCustomWallpaper(userId: string): Promise<User | undefined> {
    // Получаем информацию о пользователе
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Проверяем, не включена ли уже возможность установки собственных обоев
    if (user.custom_wallpaper_enabled) {
      return user;
    }

    // Проверяем достаточно ли монет (250 монет)
    const requiredCoins = 250;
    if (user.coins < requiredCoins) {
      throw new Error(`Недостаточно монет. Требуется ${requiredCoins} монет для возможности установки собственных обоев`);
    }

    // Списываем монеты
    const updatedUser = await this.updateUser(userId, { 
      coins: user.coins - requiredCoins,
      custom_wallpaper_enabled: true
    });

    // Создаем запись об активности
    await this.createActivity({
      userId,
      type: 'custom_wallpaper_enabled',
      description: `Активирована возможность установки собственных обоев за ${requiredCoins} монет`,
      coinsEarned: -requiredCoins
    });

    return updatedUser;
  }

  async setCustomWallpaper(userId: string, imageUrl: string): Promise<User | undefined> {
    // Получаем информацию о пользователе
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Проверяем, включена ли возможность установки собственных обоев
    if (!user.custom_wallpaper_enabled) {
      throw new Error('Необходимо сначала приобрести возможность установки собственных обоев');
    }

    // Сбрасываем активный статус для всех обоев пользователя
    await db
      .update(user_wallpapers)
      .set({ is_active: false })
      .where(eq(user_wallpapers.userId, userId));

    // Устанавливаем пользовательские обои
    const updatedUser = await this.updateUser(userId, {
      current_wallpaper_id: null,
      custom_wallpaper_url: imageUrl
    });

    return updatedUser;
  }
  
  // Метод для обновления аватара пользователя
  async setUserAvatar(userId: string, avatarUrl: string): Promise<User | undefined> {
    // Обновляем аватар пользователя
    const updatedUser = await this.updateUser(userId, {
      avatar_url: avatarUrl
    });
    
    return updatedUser;
  }

  // Shop methods - Emoji
  async getEmojis(): Promise<Emoji[]> {
    return db.select().from(emojis);
  }

  async getEmojiById(id: number): Promise<Emoji | undefined> {
    const [emoji] = await db.select().from(emojis).where(eq(emojis.id, id));
    return emoji;
  }

  async getUserEmojis(userId: string): Promise<(UserEmoji & { emoji: Emoji })[]> {
    const userEmojisWithDetails = await db
      .select({
        id: user_emojis.id,
        userId: user_emojis.userId,
        emojiId: user_emojis.emojiId,
        purchased_at: user_emojis.purchased_at,
        is_active: user_emojis.is_active,
        emoji: emojis
      })
      .from(user_emojis)
      .innerJoin(emojis, eq(user_emojis.emojiId, emojis.id))
      .where(eq(user_emojis.userId, userId));

    return userEmojisWithDetails;
  }

  async getUserEmoji(userId: string, emojiId: number): Promise<UserEmoji | undefined> {
    const [userEmoji] = await db
      .select()
      .from(user_emojis)
      .where(and(
        eq(user_emojis.userId, userId),
        eq(user_emojis.emojiId, emojiId),
      ));
    return userEmoji;
  }

  async doesUserOwnEmoji(userId: string, emojiId: number): Promise<boolean> {
    const userEmoji = await this.getUserEmoji(userId, emojiId);
    return !!userEmoji;
  }

  async addUserEmoji(userEmoji: InsertUserEmoji): Promise<UserEmoji> {
    const [newUserEmoji] = await db.insert(user_emojis).values(userEmoji).returning();
    return newUserEmoji;
  }

  async updateUserEmoji(userId: string, emojiId: number, updates: Partial<Omit<UserEmoji, "id" | "userId" | "emojiId">>): Promise<UserEmoji | undefined> {
    const [updatedUserEmoji] = await db
      .update(user_emojis)
      .set(updates)
      .where(and(
        eq(user_emojis.userId, userId),
        eq(user_emojis.emojiId, emojiId)
      ))
      .returning();
    return updatedUserEmoji;
  }

  async resetActiveEmojis(userId: string): Promise<void> {
    await db
      .update(user_emojis)
      .set({ is_active: false })
      .where(eq(user_emojis.userId, userId));
  }
  
  // Shop methods - Badge
  async getBadges(): Promise<Badge[]> {
    return db.select().from(badges);
  }

  async getBadgeById(id: number): Promise<Badge | undefined> {
    const [badge] = await db.select().from(badges).where(eq(badges.id, id));
    return badge;
  }

  async getUserBadges(userId: string): Promise<(UserBadge & { badge: Badge })[]> {
    const userBadgesWithDetails = await db
      .select({
        id: user_badges.id,
        userId: user_badges.userId,
        badgeId: user_badges.badgeId,
        purchased_at: user_badges.purchased_at,
        is_active: user_badges.is_active,
        badge: badges
      })
      .from(user_badges)
      .innerJoin(badges, eq(user_badges.badgeId, badges.id))
      .where(eq(user_badges.userId, userId));

    return userBadgesWithDetails;
  }

  async getUserBadge(userId: string, badgeId: number): Promise<UserBadge | undefined> {
    const [userBadge] = await db
      .select()
      .from(user_badges)
      .where(and(
        eq(user_badges.userId, userId),
        eq(user_badges.badgeId, badgeId)
      ));
    return userBadge;
  }

  async doesUserOwnBadge(userId: string, badgeId: number): Promise<boolean> {
    const userBadge = await this.getUserBadge(userId, badgeId);
    return !!userBadge;
  }

  async addUserBadge(userBadge: InsertUserBadge): Promise<UserBadge> {
    const [newUserBadge] = await db.insert(user_badges).values(userBadge).returning();
    return newUserBadge;
  }

  async updateUserBadge(userId: string, badgeId: number, updates: Partial<Omit<UserBadge, "id" | "userId" | "badgeId">>): Promise<UserBadge | undefined> {
    const [updatedUserBadge] = await db
      .update(user_badges)
      .set(updates)
      .where(and(
        eq(user_badges.userId, userId),
        eq(user_badges.badgeId, badgeId)
      ))
      .returning();
    return updatedUserBadge;
  }

  async resetActiveBadges(userId: string): Promise<void> {
    await db
      .update(user_badges)
      .set({ is_active: false })
      .where(eq(user_badges.userId, userId));
  }
  
  // Shop methods - Full Game
  async hasUserPurchasedFullGame(userId: string): Promise<boolean> {
    const [purchase] = await db
      .select()
      .from(full_game_purchases)
      .where(eq(full_game_purchases.userId, userId));
    return !!purchase;
  }

  async addFullGamePurchase(purchase: InsertFullGamePurchase): Promise<FullGamePurchase> {
    const [newPurchase] = await db.insert(full_game_purchases).values(purchase).returning();
    return newPurchase;
  }

  // Wallet methods
  async getUserWalletTransactions(userId: string, limit: number = 20): Promise<WalletTransaction[]> {
    return db
      .select()
      .from(wallet_transactions)
      .where(eq(wallet_transactions.userId, userId))
      .orderBy(desc(wallet_transactions.created_at))
      .limit(limit);
  }

  async createWalletTransaction(transaction: InsertWalletTransaction): Promise<WalletTransaction> {
    const [newTransaction] = await db.insert(wallet_transactions).values(transaction).returning();
    return newTransaction;
  }

  async depositToWallet(userId: string, amount: number, description?: string, transactionId?: string): Promise<WalletTransaction> {
    if (amount <= 0) {
      throw new Error('Сумма пополнения должна быть больше нуля');
    }

    // Получаем текущий баланс пользователя
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Транзакция для атомарного обновления баланса и записи транзакции
    return db.transaction(async (tx) => {
      // Обновляем баланс пользователя
      const [updatedUser] = await tx
        .update(users)
        .set({ rubles: (user.rubles || 0) + amount })
        .where(eq(users.telegram_id, userId))
        .returning();

      // Создаем запись о транзакции
      const [transaction] = await tx
        .insert(wallet_transactions)
        .values({
          userId,
          type: 'deposit',
          amount,
          status: 'completed',
          description: description || 'Пополнение баланса',
          transaction_id: transactionId,
        })
        .returning();

      // Создаем активность о пополнении
      await tx
        .insert(activities)
        .values({
          userId,
          type: 'wallet_deposit',
          description: `Пополнение баланса на ${amount} ₽`,
          pointsEarned: 0,
          coinsEarned: 0,
        });

      return transaction;
    });
  }

  async withdrawFromWallet(userId: string, amount: number, description?: string, transactionId?: string): Promise<WalletTransaction> {
    if (amount <= 0) {
      throw new Error('Сумма вывода должна быть больше нуля');
    }

    // Получаем текущий баланс пользователя
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Проверяем достаточно ли средств
    if ((user.rubles || 0) < amount) {
      throw new Error('Недостаточно средств для вывода');
    }

    // Транзакция для атомарного обновления баланса и записи транзакции
    return db.transaction(async (tx) => {
      // Обновляем баланс пользователя
      const [updatedUser] = await tx
        .update(users)
        .set({ rubles: (user.rubles || 0) - amount })
        .where(eq(users.telegram_id, userId))
        .returning();

      // Создаем запись о транзакции
      const [transaction] = await tx
        .insert(wallet_transactions)
        .values({
          userId,
          type: 'withdraw',
          transaction_id: transactionId,
          amount,
          status: 'completed',
          description: description || 'Вывод средств',
        })
        .returning();

      // Создаем активность о выводе
      await tx
        .insert(activities)
        .values({
          userId,
          type: 'wallet_withdraw',
          description: `Вывод средств на сумму ${amount} ₽`,
          pointsEarned: 0,
          coinsEarned: 0,
        });

      return transaction;
    });
  }

  async exchangeCoinsToRubles(userId: string, coins: number): Promise<WalletTransaction> {
    if (coins <= 0) {
      throw new Error('Количество монет должно быть больше нуля');
    }

    // Получаем текущие данные пользователя
    const user = await this.getUserByTelegramId(userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }

    // Проверяем достаточно ли монет
    if ((user.coins || 0) < coins) {
      throw new Error('Недостаточно монет для обмена');
    }

    // Коэффициент обмена монет на рубли (1 монета = 1 рубль)
    const exchangeRate = 1;
    const rublesAmount = coins * exchangeRate;

    // Транзакция для атомарного обновления баланса и записи транзакции
    return db.transaction(async (tx) => {
      // Обновляем баланс пользователя
      const [updatedUser] = await tx
        .update(users)
        .set({ 
          coins: (user.coins || 0) - coins,
          rubles: (user.rubles || 0) + rublesAmount
        })
        .where(eq(users.telegram_id, userId))
        .returning();

      // Создаем запись о транзакции
      const [transaction] = await tx
        .insert(wallet_transactions)
        .values({
          userId,
          type: 'exchange',
          amount: rublesAmount,
          status: 'completed',
          description: `Обмен ${coins} монет на ${rublesAmount} ₽`,
        })
        .returning();

      // Создаем активность об обмене
      await tx
        .insert(activities)
        .values({
          userId,
          type: 'wallet_exchange',
          description: `Обмен ${coins} монет на ${rublesAmount} ₽`,
          pointsEarned: 0,
          coinsEarned: -coins,
        });

      return transaction;
    });
  }
  
  // Методы для работы с выводом средств
  async getUserWithdrawals(userId: string): Promise<Withdrawal[]> {
    return db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.userId, userId))
      .orderBy(desc(withdrawals.created_at));
  }
  
  async getWithdrawalById(id: number): Promise<Withdrawal | undefined> {
    const [withdrawal] = await db
      .select()
      .from(withdrawals)
      .where(eq(withdrawals.id, id));
    return withdrawal;
  }
  
  async createWithdrawalRequest(data: InsertWithdrawal): Promise<Withdrawal> {
    // Получаем текущего пользователя для проверки баланса
    const user = await this.getUserByTelegramId(data.userId);
    if (!user) {
      throw new Error('Пользователь не найден');
    }
    
    // Проверяем, достаточно ли средств
    const currentRubles = user.rubles || 0;
    if (currentRubles < data.amount) {
      throw new Error(`Недостаточно средств. Требуется ${data.amount} руб., доступно ${currentRubles} руб.`);
    }
    
    // Транзакция для атомарного обновления баланса, создания заявки и записи транзакции
    return db.transaction(async (tx) => {
      // Обновляем баланс пользователя
      const [updatedUser] = await tx
        .update(users)
        .set({ rubles: (user.rubles || 0) - data.amount })
        .where(eq(users.telegram_id, data.userId))
        .returning();
      
      // Создаем заявку на вывод
      const [withdrawal] = await tx
        .insert(withdrawals)
        .values({
          ...data,
          status: 'pending',
        })
        .returning();
      
      // Создаем запись о транзакции вывода средств
      await tx
        .insert(wallet_transactions)
        .values({
          userId: data.userId,
          type: 'withdrawal',
          amount: -data.amount,
          status: 'pending',
          description: `Вывод ${data.amount} ₽ на карту ${data.card_number.slice(-4)}`
        });
      
      // Создаем активность о выводе средств
      await tx
        .insert(activities)
        .values({
          userId: data.userId,
          type: 'withdrawal_request',
          description: `Запрос на вывод ${data.amount} ₽`,
          pointsEarned: 0,
          coinsEarned: 0,
        });
      
      return withdrawal;
    });
  }
  
  // Создание записи о выводе средств
  async createWithdrawal(data: Omit<Withdrawal, 'id' | 'created_at' | 'completed_at'>): Promise<Withdrawal> {
    const [withdrawal] = await db
      .insert(withdrawals)
      .values(data)
      .returning();
    return withdrawal;
  }
  
  // Обновление записи о выводе средств
  async updateWithdrawal(id: number, data: Partial<Withdrawal>): Promise<Withdrawal | undefined> {
    // Если статус изменился на completed, добавляем дату завершения
    const updateData = { ...data };
    if (data.status === 'completed') {
      updateData.completed_at = new Date();
    }
    
    const [withdrawal] = await db
      .update(withdrawals)
      .set(updateData)
      .where(eq(withdrawals.id, id))
      .returning();
    return withdrawal;
  }
  
  // Обновление транзакции кошелька по типу
  async updateWalletTransactionByType(
    userId: string, 
    type: string, 
    amount: number, 
    status: string,
    description?: string
  ): Promise<void> {
    // Находим транзакцию по типу и сумме
    const [transaction] = await db
      .select()
      .from(wallet_transactions)
      .where(
        and(
          eq(wallet_transactions.userId, userId),
          eq(wallet_transactions.type, type),
          eq(wallet_transactions.amount, amount)
        )
      )
      .orderBy(desc(wallet_transactions.created_at))
      .limit(1);
      
    if (transaction) {
      await db
        .update(wallet_transactions)
        .set({ 
          status, 
          description: description || transaction.description,
          updated_at: new Date()
        })
        .where(eq(wallet_transactions.id, transaction.id));
    }
  }
  
  async updateWithdrawalStatus(id: number, status: string, comment?: string): Promise<Withdrawal | undefined> {
    // Получаем текущую заявку
    const currentWithdrawal = await this.getWithdrawalById(id);
    if (!currentWithdrawal) {
      throw new Error('Заявка на вывод средств не найдена');
    }
    
    // Если статус не изменился, возвращаем текущую заявку
    if (currentWithdrawal.status === status) {
      return currentWithdrawal;
    }
    
    // Транзакция для обновления статуса заявки и связанных данных
    return db.transaction(async (tx) => {
      // Обновляем статус заявки
      const updateData: Partial<Withdrawal> = { status };
      
      // Добавляем комментарий, если он указан
      if (comment) {
        updateData.comment = comment;
      }
      
      // Если статус изменился на completed, добавляем дату завершения
      if (status === 'completed') {
        updateData.completed_at = new Date();
      }
      
      const [updatedWithdrawal] = await tx
        .update(withdrawals)
        .set(updateData)
        .where(eq(withdrawals.id, id))
        .returning();
      
      // Если заявка отклонена, возвращаем средства пользователю
      if (status === 'rejected') {
        const user = await tx
          .select()
          .from(users)
          .where(eq(users.telegram_id, currentWithdrawal.userId))
          .then(rows => rows[0]);
          
        if (user) {
          // Возвращаем средства на баланс пользователя
          await tx
            .update(users)
            .set({ rubles: (user.rubles || 0) + currentWithdrawal.amount })
            .where(eq(users.telegram_id, currentWithdrawal.userId));
          
          // Создаем транзакцию о возврате средств
          await tx
            .insert(wallet_transactions)
            .values({
              userId: currentWithdrawal.userId,
              type: 'refund',
              amount: currentWithdrawal.amount,
              status: 'completed',
              description: comment 
                ? `Возврат ${currentWithdrawal.amount} ₽: ${comment}` 
                : `Возврат ${currentWithdrawal.amount} ₽: Заявка на вывод отклонена`
            });
            
          // Создаем активность о возврате средств
          await tx
            .insert(activities)
            .values({
              userId: currentWithdrawal.userId,
              type: 'withdrawal_rejected',
              description: comment 
                ? `Заявка на вывод отклонена: ${comment}` 
                : 'Заявка на вывод отклонена',
              pointsEarned: 0,
              coinsEarned: 0,
            });
        }
      }
      
      // Если заявка выполнена, создаем активность о завершении вывода
      if (status === 'completed') {
        await tx
          .insert(activities)
          .values({
            userId: currentWithdrawal.userId,
            type: 'withdrawal_completed',
            description: `Вывод ${currentWithdrawal.amount} ₽ выполнен`,
            pointsEarned: 0,
            coinsEarned: 0,
          });
      }
      
      // Обновляем статус соответствующей транзакции в кошельке
      const transactions = await tx
        .select()
        .from(wallet_transactions)
        .where(
          and(
            eq(wallet_transactions.userId, currentWithdrawal.userId),
            eq(wallet_transactions.type, 'withdrawal'),
            eq(wallet_transactions.amount, -currentWithdrawal.amount)
          )
        )
        .orderBy(desc(wallet_transactions.created_at))
        .limit(1);
      
      if (transactions.length > 0) {
        await tx
          .update(wallet_transactions)
          .set({ 
            status,
            updated_at: new Date(),
            description: comment ? 
              `${transactions[0].description}. ${comment}` : 
              transactions[0].description
          })
          .where(eq(wallet_transactions.id, transactions[0].id));
      }
      
      return updatedWithdrawal;
    });
  }
}

export const storage = new DatabaseStorage();
