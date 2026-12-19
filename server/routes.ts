import express, { Router, type Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { pool } from "./db";
import {string, z} from "zod";
import { ZodError } from "zod";
import crypto from "crypto";
import fs from "fs";
import {
  insertUserSchema,
  insertTaskSchema,
  insertGameLevelSchema,
  insertUserGameProgressSchema,
  insertDuelSchema,
  insertRatingSeasonSchema,
  insertUserRatingSchema,
  insertTeamRatingSchema,
  insertWallpaperSchema,
  insertUserWallpaperSchema,
  insertUserEmojiSchema,
  insertUserBadgeSchema,
  insertFullGamePurchaseSchema,
  insertWalletTransactionSchema,
  insertWithdrawalSchema,
  users,
  duels,
  tasks,
  emojis,
  badges,
  activities,
  game_levels,
  gameLevels,
  user_achievements,
  user_game_progress,
  user_wallpapers,
  user_badges,
  user_emojis,
  wallet_transactions, referrals, admins, user_robokassa_payments, full_game_purchases,
  mailings, mailing_messages, user_mailings, user_ratings, RatingSeason
} from "@shared/schema";
import {and, eq, not, or, desc, asc, sql, inArray, gte, lt, between, lte, ne, arrayContains, isNull, isNotNull} from "drizzle-orm";
import { db } from "./db";
import robokassa from "./robokassa";
// Import admin routes
import adminRouter from "./admin";
import notificationService from "./telegram/notifications.ts";
import adminNotificationService from "./telegram/admin-notifications.ts"
import {boolean, integer, text} from "drizzle-orm/pg-core";
import adminBot from "./telegram/admin-bot.ts";
import {getStartForClientDay} from "./utils/timezone.ts";
import * as process from "process";
import { checkAndResetUserStreak } from "./services/streakService";

import multer from "multer";
import path from "path";
import { fileURLToPath } from 'url';

const fileFilter = (req, file, cb) => {
  // Проверка MIME-типов для изображений и видео
  if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
    // Принять файл (null в первом аргументе означает отсутствие ошибки)
    cb(null, true);
  } else {
    // Отклонить файл и передать ошибку
    cb(new Error('Недопустимый тип файла. Разрешены только изображения и видео.'), false);
  }
};

// Настраиваем Multer
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
    fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
}

const storageMulter = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, 'uploads')); // Папка, куда будут сохраняться файлы
  },
  filename: function (req, file, cb) {
    cb(null, `${Date.now()}-${Math.random().toString(36).substring(2, 9)}.${file.originalname.split('.').reverse()[0]}`) // Имя файла
  }
});

const upload = multer({
  storage: storageMulter,
  fileFilter: fileFilter,
  limits: {
    fileSize: 1024 * 1024 * 200 // ограничение размера файла 200MB
  }
}); // Создаем экземпляр multer

export async function registerRoutes(app: Express): Promise<Server> {
  // Регистрируем admin маршруты
  app.use("/api/admin", adminRouter);
  app.use("/api/admin-panel", adminRouter);

  app.get("/uploads/:filename", (req, res) => {
    res.sendFile(path.join(__dirname, 'uploads') + "/" + req.params['filename']);
  })
  
  // Добавляем эндпоинт для проверки статуса ботов
  app.get("/api/bot-status", (req, res) => {
    const status = {
      mainBot: process.env.TELEGRAM_BOT_TOKEN ? "configured" : "missing token",
      adminBot: process.env.ADMIN_BOT_TOKEN ? "configured" : "missing token",
    };
    res.json(status);
  });
  const apiRouter = Router();

  // Error handling middleware
  const handleError = (res: express.Response, error: unknown) => {
    console.error("API Error:", error);
    if (error instanceof ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }
    return res.status(500).json({ message: "Internal server error" });
  };

  // Reset user to first level
  apiRouter.post("/users/:telegramId/reset-to-first-level", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      
      // Get user
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Reset user to level 1
      const updatedUser = await storage.updateUser(telegramId, {
        level: 1,
        days_completed: 0,
        allLevelsUnlocked: false,
        skipLevelReset: false
      });

      // Reset progress for all levels
      await db
        .update(user_game_progress)
        .set({
          progress_days: 0,
          completed: false,
          completed_at: null,
          levelStartDate: null
        })
        .where(eq(user_game_progress.userId, telegramId));

      return res.json({
        success: true,
        message: "User has been reset to first level",
        user: updatedUser
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // User routes  
  apiRouter.get("/users/:telegramId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      await checkAndResetUserStreak(telegramId);
      let user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        console.log(`[API] Авто-создание нового пользователя: ${telegramId}`);
        const username = req.query.username as string || `user${Math.floor(Math.random() * 10000)}`;
        try {
          user = await storage.createUser({
            telegram_id: telegramId,
            username: username,
            nickname: username,
            level: 0,
            days_completed: 0,
            coins: 0,
            language: "ru",
            earned_points: 0,
            rubles: 0,
            medals: [],
            consecutive_days: 0,
            skipLevelReset: false,
            notifications_enabled: false,
            is_great: false,
            allLevelsUnlocked: false,
            custom_wallpaper: null,
            is_vip: false,
            visited: false,
            first_level_demo_days: 0,
            timezone_offset: -180
          } as any);
        } catch (createErr) {
          console.error(`[API] Ошибка при авто-создании пользователя ${telegramId}:`, createErr);
          // Если гонка создания уже произошла
          user = await storage.getUserByTelegramId(telegramId);
          if (!user) {
            return res.status(404).json({ message: "User not found" });
          }
        }
      }

      return res.json(user);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/users", async (req, res) => {
    try {
      console.log("[API] Получен запрос на создание пользователя:", req.body);
      
      // Валидируем данные пользователя
      let userData;
      try {
        userData = insertUserSchema.parse(req.body);
        console.log("[API] Данные пользователя прошли валидацию:", userData);
      } catch (validationError) {
        console.error("[API] Ошибка валидации данных пользователя:", validationError);
        return res.status(400).json({ 
          message: "Validation error", 
          errors: validationError instanceof ZodError ? validationError.errors : "Invalid data" 
        });
      }
      
      // Проверяем существование пользователя
      try {
        const existingUser = await storage.getUserByTelegramId(userData.telegram_id);
        if (existingUser) {
          console.log("[API] Пользователь уже существует:", existingUser.telegram_id);
          return res.status(409).json({ message: "User already exists" });
        }
      } catch (checkError) {
        console.error("[API] Ошибка при проверке существования пользователя:", checkError);
        return res.status(500).json({ message: "Error checking user existence" });
      }
      
      // Создаем нового пользователя
      try {
        console.log("[API] Создаем нового пользователя с ID:", userData.telegram_id);
        const newUser = await storage.createUser(userData);
        console.log("[API] Пользователь успешно создан:", newUser.telegram_id);

        // Если указан пригласивший реферер, фиксируем реферальную связь в таблице referrals
        if (userData.referred_by && userData.referred_by !== userData.telegram_id) {
          try {
            const referrer = await storage.getUserByTelegramId(userData.referred_by);
            if (referrer) {
              await storage.addReferral(userData.referred_by, userData.telegram_id);
              console.log(`[REFERRALS] Реферальная связь создана: ${userData.referred_by} -> ${userData.telegram_id}`);
            }
          } catch (refErr) {
            console.error("[REFERRALS] Ошибка добавления реферала при создании юзера:", refErr);
          }
        }
        return res.status(201).json(newUser);
      } catch (createError) {
        console.error("[API] Ошибка при создании пользователя:", createError);
        return res.status(500).json({ message: "Error creating user", error: String(createError) });
      }
    } catch (error) {
      console.error("[API] Необработанная ошибка в маршруте создания пользователя:", error);
      handleError(res, error);
    }
  });

  apiRouter.get("/isadmin/:adminSecret", async (req, res) => {
    try {
      const { adminSecret } = req.params;
      return res.json({isAdmin: adminSecret === process.env.ADMIN_SECRET})
    } catch (error) {
      handleError(res, error);
    }
  })

  apiRouter.post("/yookassa", async (req, res) => {
    try {
      const userData = insertUserSchema.parse(req.body);
      const existingUser = await storage.getUserByTelegramId(
        userData.telegram_id,
      );

      if (existingUser) {
        return res.status(409).json({ message: "User already exists" });
      }

      const newUser = await storage.createUser(userData);
      return res.status(201).json(newUser);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Delete user endpoint
  apiRouter.delete("/users/:telegramId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Delete all user related data in a transaction
      await db.transaction(async (tx) => {
        // Delete tasks
        await tx.delete(tasks).where(eq(tasks.userId, telegramId));

        // Delete activities
        await tx.delete(activities).where(eq(activities.userId, telegramId));

        // Delete achievements
        await tx
          .delete(user_achievements)
          .where(eq(user_achievements.userId, telegramId));

        // Delete game progress
        await tx
          .delete(user_game_progress)
          .where(eq(user_game_progress.userId, telegramId));

        // Delete wallpapers
        await tx
          .delete(user_wallpapers)
          .where(eq(user_wallpapers.userId, telegramId));

        // Delete badges
        await tx.delete(user_badges).where(eq(user_badges.userId, telegramId));

        // Delete emojis
        await tx.delete(user_emojis).where(eq(user_emojis.userId, telegramId));

        // Delete wallet transactions
        await tx
          .delete(wallet_transactions)
          .where(eq(wallet_transactions.userId, telegramId));

        // Удаление дуэлей, созданных пользователем
        await tx
            .delete(duels)
            .where(eq(duels.challenger_id, telegramId));

        // Удаление рассылок пользователя
        await tx
            .delete(user_mailings)
            .where(eq(user_mailings.user_id, telegramId));

        // Удаление покупок
        await tx
            .delete(user_robokassa_payments)
            .where(eq(user_robokassa_payments.user_telegram_id, telegramId))

        // Удаление рейтинга
        await tx
            .delete(user_ratings)
            .where(eq(user_ratings.userId, telegramId))

        // Удаление рефералов и реферов
        await tx
            .delete(referrals)
            .where(or(eq(referrals.referrer_id, telegramId), eq(referrals.referred_id, telegramId)))

        // Finally delete the user
        await tx.delete(users).where(eq(users.telegram_id, telegramId));
      });

      return res.status(200).json({ message: "User deleted successfully" });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.patch("/users/:telegramId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const updateSchema = insertUserSchema
        .partial()
        .omit({ telegram_id: true });
      const updates = updateSchema.parse(req.body);

      const updatedUser = await storage.updateUser(telegramId, updates);

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      return res.json(updatedUser);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Эндпоинт для использования защиты от сброса прогресса
  apiRouter.post(
    "/users/:telegramId/use-skip-level-reset",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;

        // Получаем пользователя
        const user = await storage.getUserByTelegramId(telegramId);

        if (!user) {
          return res.status(404).json({
            success: false,
            message: "Пользователь не найден",
          });
        }

        // Проверяем наличие защиты
        if (!user.skipLevelReset) {
          return res.status(400).json({
            success: false,
            message: "У пользователя нет активной защиты от сброса",
          });
        }

        // Отключаем защиту
        const updatedUser = await storage.updateUser(telegramId, {
          skipLevelReset: false,
        });

        const [progress] = await db.select().from(user_game_progress)
            .where(and(
                eq(user_game_progress.userId, telegramId),
                eq(user_game_progress.levelId, user.level)));

        const today = getStartForClientDay(user);

        // Защищаем уровень
        await db.update(user_game_progress).set({saved_day: today}).where(and(
            eq(user_game_progress.userId, telegramId),
            eq(user_game_progress.levelId, user.level)));

        // Создаем запись об использовании защиты
        await storage.createActivity({
          userId: telegramId,
          type: "protection_used",
          description: "Использована защита от сброса прогресса",
          pointsEarned: 0,
          coinsEarned: 0,
        });
        
        console.log(`Пользователь ${telegramId} использовал защиту от сброса прогресса`);

        return res.json({
          success: true,
          message: "Защита от сброса успешно использована",
          user: updatedUser,
        });
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Эндпоинт для покупки защиты от сброса прогресса
  apiRouter.post("/users/:telegramId/skip-level-reset", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Пользователь не найден",
        });
      }

      // Проверяем, не активирована ли уже защита от сброса
      if (user.skipLevelReset) {
        return res.status(400).json({
          success: false,
          message: "Защита от сброса прогресса уже активирована",
        });
      }

      // Проверяем, достаточно ли монет
      const PROTECTION_PRICE = 250;
      if ((user.coins || 0) < PROTECTION_PRICE) {
        return res.status(400).json({
          success: false,
          message: "Недостаточно монет для покупки защиты",
        });
      }

      // Активируем защиту
      const newCoins = (user.coins || 0) - PROTECTION_PRICE;
      const updatedUser = await storage.updateUser(telegramId, {
        skipLevelReset: true,
      });

      // Списываем монеты и Создаем запись об активности
      await storage.createActivity({
        userId: telegramId,
        type: "shop_purchase",
        description: "Покупка защиты от сброса прогресса",
        pointsEarned: 0,
        coinsEarned: -PROTECTION_PRICE,
      });

      return res.json({
        success: true,
        message: "Защита от сброса успешно приобретена",
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Эндпоинт для спасения стрика (использование защиты 1 раз за уровень)
  apiRouter.post("/users/:telegramId/rescue-streak", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ success: false, message: "Пользователь не найден" });
      }

      const [progress] = await db
        .select()
        .from(user_game_progress)
        .where(
          and(
            eq(user_game_progress.userId, telegramId),
            eq(user_game_progress.levelId, user.level)
          )
        )
        .limit(1);

      if (progress?.shield_used_in_level) {
        return res.status(400).json({
          success: false,
          message: "Защита на этом уровне уже была использована",
        });
      }

      const PROTECTION_PRICE = 250;
      let newCoins = user.coins || 0;

      if (user.skipLevelReset) {
        // У пользователя уже есть купленная защита — списываем её
        await storage.updateUser(telegramId, { skipLevelReset: false });
      } else {
        // Покупаем защиту за монеты
        if (newCoins < PROTECTION_PRICE) {
          return res.status(400).json({
            success: false,
            message: "Недостаточно монет для покупки защиты (требуется " + PROTECTION_PRICE + " монет)",
          });
        }
        newCoins -= PROTECTION_PRICE;
        await storage.updateUser(telegramId, { coins: newCoins });
        await storage.createActivity({
          userId: telegramId,
          type: "shield_purchased",
          description: "Покупка защиты для спасения стрика за " + PROTECTION_PRICE + " монет",
          pointsEarned: 0,
          coinsEarned: -PROTECTION_PRICE,
        });
      }

      const now = new Date();
      if (progress) {
        await db
          .update(user_game_progress)
          .set({
            shield_used_in_level: true,
            pending_streak_rescue: false,
            saved_day: now,
          })
          .where(eq(user_game_progress.id, progress.id));
      }

      await db
        .update(users)
        .set({
          shield_used_in_level: true,
          pending_streak_rescue: false,
        })
        .where(eq(users.telegram_id, telegramId));

      await storage.createActivity({
        userId: telegramId,
        type: "shield_activated",
        description: "Использована защита для сохранения прогресса уровня " + user.level,
        pointsEarned: 0,
        coinsEarned: 0,
      });

      const updatedUser = await storage.getUserByTelegramId(telegramId);
      return res.json({
        success: true,
        message: "Стрик успешно сохранён!",
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Эндпоинт для подтверждения сброса прогресса пользователем
  apiRouter.post("/users/:telegramId/confirm-reset-streak", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ success: false, message: "Пользователь не найден" });
      }

      const now = new Date();
      const [progress] = await db
        .select()
        .from(user_game_progress)
        .where(
          and(
            eq(user_game_progress.userId, telegramId),
            eq(user_game_progress.levelId, user.level)
          )
        )
        .limit(1);

      if (progress) {
        await db
          .update(user_game_progress)
          .set({
            progress_days: 1,
            levelStartDate: now,
            saved_day: null,
            pending_streak_rescue: false,
          })
          .where(eq(user_game_progress.id, progress.id));
      }

      await db
        .update(users)
        .set({
          days_completed: 1,
          pending_streak_rescue: false,
        })
        .where(eq(users.telegram_id, telegramId));

      await storage.createActivity({
        userId: telegramId,
        type: "level_reset",
        description: "Прогресс уровня " + user.level + " сброшен на День 1 пользователем",
        pointsEarned: 0,
        coinsEarned: 0,
        createdAt: now,
      });

      const updatedUser = await storage.getUserByTelegramId(telegramId);
      return res.json({
        success: true,
        message: "Прогресс сброшен на День 1",
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Reset user progress
  apiRouter.post("/users/:id/reset-progress", async (req, res) => {
    const userId = req.params.id;

    try {
      const user = await storage.getUserByTelegramId(userId);

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Сбрасываем прогресс
      await db
        .update(user_game_progress)
        .set({
          progress_days: 0,
          levelStartDate: null,
        })
        .where(
          and(
            eq(user_game_progress.userId, userId),
            eq(user_game_progress.completed, false),
          ),
        );
        
      // Сбрасываем счетчик days_completed
      await db
        .update(users)
        .set({
          days_completed: 0,
        })
        .where(eq(users.telegram_id, userId));

      // Создаем активность о сбросе прогресса
      await db.insert(activities).values({
        userId,
        type: "level_progress_reset",
        description: "Прогресс уровня был сброшен из-за пропуска дня",
        pointsEarned: 0,
        coinsEarned: 0,
        createdAt: new Date(),
      });

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Проверяем, есть ли у пользователя защита от сброса
      if (user.skipLevelReset) {
        // Если есть защита, используем ее и не сбрасываем прогресс
        await db
          .update(users)
          .set({ skipLevelReset: false })
          .where(eq(users.telegram_id, userId));

        // Создаем активность об использовании защиты
        await db.insert(activities).values({
          userId,
          type: "level_protection_used",
          description: "Использована защита от сброса прогресса",
          pointsEarned: 0,
          coinsEarned: 0,
          createdAt: new Date(),
        });

        return res.status(200).json({
          message: "Level reset protection used successfully",
          protected: true,
        });
      }

      // Если защиты нет, сбрасываем прогресс
      await db
        .update(user_game_progress)
        .set({
          progress_days: 0,
          levelStartDate: null,
        })
        .where(
          and(
            eq(user_game_progress.userId, userId),
            eq(user_game_progress.completed, false),
          ),
        );
        
      // Сбрасываем счетчик days_completed для синхронизации с progress_days
      await db
        .update(users)
        .set({
          days_completed: 0,
        })
        .where(eq(users.telegram_id, userId));

      // Создаем активность о сбросе прогресса
      await db.insert(activities).values({
        userId,
        type: "level_progress_reset",
        description: "Прогресс уровня был сброшен из-за пропуска дня",
        pointsEarned: 0,
        coinsEarned: 0,
        createdAt: new Date(),
      });

      return res.status(200).json({
        message: "Progress reset successfully",
        protected: false,
      });
    } catch (error) {
      console.error("Error resetting progress:", error);
      res.status(500).json({ message: "Server error" });
    }
  });

  // Send reminder notification for task manually
  apiRouter.post("/tasks/:id/send-reminder", async (req, res) => {
    try {
      const taskId = parseInt(req.params.id);
      const task = await storage.getTaskById(taskId);
      
      if (!task) {
        return res.status(404).json({ success: false, message: "Задача не найдена" });
      }
      
      // Проверяем, что задача не выполнена
      if (task.status === 'completed') {
        return res.status(400).json({ success: false, message: "Задача уже выполнена" });
      }
      
      // Получаем пользователя
      const user = await storage.getUserByTelegramId(task.userId);
      
      if (!user) {
        return res.status(404).json({ success: false, message: "Пользователь не найден" });
      }
      
      // Если уведомления не включены, возвращаем ошибку
      if (!user.notifications_enabled) {
        return res.status(400).json({ success: false, message: "Уведомления отключены у пользователя" });
      }
      
      // Вычисляем оставшееся время до дедлайна
      const now = new Date();
      const deadline = task.deadline ? new Date(task.deadline) : null;
      const minutesUntil = deadline ? Math.round((deadline.getTime() - now.getTime()) / 60000) : 60;
      
      // Отправляем уведомление с кнопкой "Выполнить"
      const telegramNotificationsService = (await import('./telegram/notifications')).default;
      const success = await telegramNotificationsService.sendTaskReminderNotification(task.userId, task, minutesUntil);
      
      if (success) {
        // Отмечаем, что уведомление было отправлено
        await storage.updateTask(taskId, { notification_sent: true });
        
        return res.status(200).json({ success: true, message: "Уведомление успешно отправлено" });
      } else {
        return res.status(500).json({ success: false, message: "Не удалось отправить уведомление" });
      }
    } catch (error) {
      console.error("Ошибка при отправке уведомления:", error);
      res.status(500).json({ success: false, message: "Ошибка сервера" });
    }
  });
  
  // Get completed tasks for date
  apiRouter.get("/users/:id/tasks/completed", async (req, res) => {
    const userId = req.params.id;
    const dateStr = req.query.date as string;

    if (!dateStr) {
      return res.status(400).json({ message: "Date is required" });
    }

    try {
      const startDate = new Date(dateStr);
      startDate.setHours(0, 0, 0, 0);

      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 1);

      const completedTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            eq(tasks.status, "completed"),
            gte(tasks.completedAt, startDate.toISOString()),
            lt(tasks.completedAt, endDate.toISOString()),
          ),
        );

      res.status(200).json(completedTasks);
    } catch (error) {
      console.error("Error getting completed tasks:", error);
      res.status(500).json({ message: "Server error" });
    }
  });

// Эндпоинт для активации полной версии игры
  apiRouter.post("/users/:telegramId/unlock-full-game", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Пользователь не найден",
        });
      }

      // Проверяем, не активирована ли уже полная версия
      if (user.allLevelsUnlocked) {
        return res.status(400).json({
          success: false,
          message: "Полная версия игры уже активирована",
        });
      }

      // Проверяем, совершена ли уже покупка полной версии
      const hasPurchased = await storage.hasUserPurchasedFullGame(telegramId);
      if (!hasPurchased) {
        return res.status(400).json({
          success: false,
          message: "Необходимо сначала приобрести полную версию игры",
        });
      }

      // Активация всех преимуществ полной версии
      // 1. Разблокировка всех уровней и начисление 500 монет
      const updatedUser = await storage.updateUser(telegramId, {
        allLevelsUnlocked: true,
        coins: (user.coins || 0) + 500, // <-- Вот оно, честное начисление!
      });

      console.log(`[FULL_GAME] Пользователю ${telegramId} начислено 500 монет. Новый баланс: ${updatedUser.coins}`);

      // Добавляем активность
      await storage.createActivity({
        userId: telegramId,
        type: "premium_activated",
        description: "Активация полной версии игры",
        pointsEarned: 100,
        coinsEarned: 500,
      });

      // Уведомляем пользователя
      notifyUser(telegramId, {
        type: "full_game_purchased",
        message:
          "Поздравляем! Вы активировали полную версию игры со всеми преимуществами.",
      });

      return res.json({
        success: true,
        message: "Полная версия игры успешно активирована",
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });


  // Эндпоинт для проверки и обновления статуса "Великий"
  apiRouter.post("/users/:telegramId/check-great-status", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Пользователь не найден",
        });
      }

      // Проверяем, есть ли у пользователя все эмодзи
      const userEmojis = await storage.getUserEmojis(telegramId);

      // Получаем все доступные эмодзи из магазина
      const allEmojis = await db.select().from(emojis);

      // Проверяем, есть ли у пользователя все значки
      const userBadges = await storage.getUserBadges(telegramId);

      // Получаем все доступные значки из магазина
      const allBadges = await db.select().from(badges);

      // Проверяем, есть ли у пользователя все эмодзи и значки
      const hasAllEmojis = allEmojis.every((emoji) =>
        userEmojis.some((userEmoji) => userEmoji.emojiId === emoji.id),
      );

      const hasAllBadges = allBadges.every((badge) =>
        userBadges.some((userBadge) => userBadge.badgeId === badge.id),
      );

      // Если у пользователя есть все эмодзи и значки, обновляем статус на "Великий"
      let isGreat = hasAllEmojis && hasAllBadges;

      // Если статус изменился, обновляем его в базе данных
      if (isGreat !== user.is_great) {
        await storage.updateUser(telegramId, {
          is_great: isGreat,
        });

        // Если пользователь только что получил статус "Великий"
        if (isGreat) {
          // Создаем "Великий" значок, если его еще нет
          await db
            .insert(badges)
            .values({
              id: 8, // ID для значка "Великий"
              name: "Великий",
              icon: "award-star",
              description:
                "Эксклюзивный значок для пользователей, собравших все предметы в магазине",
              price: 0, // Бесплатный, так как выдается за особые достижения
            })
            .onConflictDoNothing();

          // Выдаем значок пользователю, если его еще нет
          const hasGreatBadge = await storage.doesUserOwnBadge(telegramId, 8);
          if (!hasGreatBadge) {
            await storage.addUserBadge({
              userId: telegramId,
              badgeId: 8,
              purchased_at: new Date(),
              is_active: true, // Автоматически активируем
            });
          }

          // Добавляем активность
          await storage.createActivity({
            userId: telegramId,
            type: "great_status_achieved",
            description: "Получен статус 'Великий'",
            pointsEarned: 200,
            coinsEarned: 500,
          });

          // Уведомляем пользователя
          notifyUser(telegramId, {
            type: "great_status_achieved",
            message: 'Поздравляем! Вы получили статус "Великий"!',
          });
        }
      }

      return res.json({
        success: true,
        isGreat: isGreat,
        hasAllEmojis: hasAllEmojis,
        hasAllBadges: hasAllBadges,
        totalEmojis: allEmojis.length,
        userEmojisCount: userEmojis.length,
        totalBadges: allBadges.length,
        userBadgesCount: userBadges.length,
      });
    } catch (error) {
      console.error('Ошибка при проверке статуса "Великий":', error);
      handleError(res, error);
    }
  });

  // Маршрут для обновления аватара пользователя
  apiRouter.post("/users/:telegramId/avatar", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { avatarUrl } = req.body;

      if (!avatarUrl) {
        return res.status(400).json({ message: "Avatar URL is required" });
      }

      const updatedUser = await storage.setUserAvatar(telegramId, avatarUrl);

      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }

      return res.json(updatedUser);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Task routes
  apiRouter.get("/users/:telegramId/tasks", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      await checkAndResetUserStreak(telegramId);
      const tasks = await storage.getTasks(telegramId);
      return res.json(tasks);
    } catch (error) {
      handleError(res, error);
    }
  });
  
  // Получение задач, выполненных за конкретную дату
  apiRouter.get("/users/:telegramId/tasks/completed", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const dateParam = req.query.date as string;
      
      if (!dateParam) {
        return res.status(400).json({ message: "Параметр date обязателен" });
      }
      
      // Убедимся, что дата валидна
      const targetDate = new Date(dateParam);
      if (isNaN(targetDate.getTime())) {
        return res.status(400).json({ message: "Некорректный формат даты" });
      }
      
      // Получаем все задачи пользователя
      const allTasks = await storage.getTasks(telegramId);
      
      // Фильтруем задачи вручную
      const completedTasksOnDate = allTasks.filter(task => {
        // Проверяем, что задача выполнена
        if (task.status !== 'completed' || !task.completedAt) {
          return false;
        }
        
        // Получаем дату завершения
        const completedDate = new Date(task.completedAt);
        
        // Проверяем, что дата завершения совпадает с искомой датой
        return (
          completedDate.getFullYear() === targetDate.getFullYear() &&
          completedDate.getMonth() === targetDate.getMonth() &&
          completedDate.getDate() === targetDate.getDate()
        );
      });
      
      console.log(`Найдено ${completedTasksOnDate.length} выполненных задач за ${targetDate.toISOString().split('T')[0]} для пользователя ${telegramId}`);
      
      return res.json(completedTasksOnDate);
    } catch (error) {
      console.error("Ошибка при получении выполненных задач:", error);
      handleError(res, error);
    }
  });

  // Получение количества задач, созданных сегодня для проверки лимита
  apiRouter.get("/users/:telegramId/tasks/today-count", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      const user = await storage.getUserByTelegramId(telegramId);
      
      // Получаем текущую дату (начало дня)
      const today = getStartForClientDay(user);
      
      // 1. Получаем активные задачи, созданные сегодня
      const activeTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, telegramId),
            gte(tasks.createdAt, today)
          )
        );
      
      // 2. Получаем все активности удаления задач сегодня
      const deletedTasksActivities = await db
        .select()
        .from(activities)
        .where(
          and(
            eq(activities.userId, telegramId),
            eq(activities.type, "task_deleted"),
            gte(activities.createdAt, today)
          )
        );
      
      // 3. Фильтруем активности, чтобы оставить только те, которые относятся к удаленным выполненным задачам
      const deletedCompletedTasksCount = deletedTasksActivities.filter(
        activity => activity.description.includes("выполненной задачи")
      ).length;
      
      // 4. Общее количество задач для проверки лимита - сумма активных и удаленных выполненных задач
      const totalTasksCount = activeTasks.length + deletedCompletedTasksCount;
      
      // 5. Получаем уровень пользователя для определения лимита
      const userLevel = user?.level || 1;
      
      // Максимальное количество задач в день равно уровню пользователя
      const maxTasksPerDay = userLevel;
      
      console.log(`[TASK LIMIT] User ${telegramId}, level ${userLevel}, tasks created today: ${activeTasks.length}, deleted completed: ${deletedCompletedTasksCount}, total: ${totalTasksCount}, limit: ${maxTasksPerDay}`);
      
      return res.json({
        tasksCreatedToday: activeTasks.length,
        deletedCompletedTasksCount,
        totalTasksCount,
        userLevel,
        maxTasksPerDay
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  
  // Активация бесплатного 7-дневного доступа к 1 уровню
  apiRouter.post("/users/:telegramId/activate-trial", async (req, res) => {
    try {
      const userId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(userId);
      if (!user) return res.status(404).json({ message: "Пользователь не найден" });

      await db.update(users).set({
        level: 1,
        first_level_demo_days: 7,
        visited: true
      }).where(eq(users.telegram_id, userId));

      // Инициализируем прогресс для 1 уровня, если еще нет
      const existingProgress = await storage.getUserLevelProgress(userId, 1);
      if (!existingProgress) {
        await storage.updateUserGameProgress(userId, 1, 0);
      }

      await storage.createActivity({
        userId: userId,
        type: "trial_started",
        description: "Активация бесплатного 7-дневного доступа к 1 уровню",
        pointsEarned: 10,
        coinsEarned: 50
      });

      const updatedUser = await storage.getUserByTelegramId(userId);
      res.json({ success: true, user: updatedUser });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/users/:telegramId/tasks/level-counts", async (req, res) => {
    try {
      const userId = req.params.telegramId;
      await checkAndResetUserStreak(userId);
      const user = await storage.getUserByTelegramId(userId);
      
      if (!user) {
        return res.json({
          planedTasks: [],
          progressTasksCount: 0,
          maxTasksPerCount: 7,
          tasksPeerDay: 1,
          daysCompleted: 0,
          daysRequired: 7,
          availableSlots: 7,
          totalAvailableSlots: 7,
          remainingTasks: 7,
          canCreate: true
        });
      }

      const userLevel = user.level === 0 ? 1 : user.level;
      const tasksPeerDay = userLevel;
      const daysRequired = userLevel * 7;
      const maxTasksPerCount = userLevel * daysRequired;
      const daysCompleted = user.days_completed || 0;
      const remainingDaysOfLevel = Math.max(1, daysRequired - daysCompleted);

      const userOffset = user.timezone_offset ?? -180;
      const getUserLocalDateStr = (date: Date, offsetMinutes: number = -180) => {
        const localTime = new Date(date.getTime() - (offsetMinutes * 60000));
        return localTime.toISOString().split("T")[0];
      };

      // Все не отмененные задачи пользователя
      const allUserTasks = await db
        .select()
        .from(tasks)
        .where(
          and(
            eq(tasks.userId, userId),
            not(eq(tasks.status, "cancelled"))
          )
        );

      // Получаем дату старта текущего уровня пользователя
      const [progress] = await db
        .select()
        .from(user_game_progress)
        .where(
          and(
            eq(user_game_progress.userId, userId),
            eq(user_game_progress.levelId, userLevel)
          )
        );
      const levelStartDate = progress?.levelStartDate ? new Date(progress.levelStartDate) : null;
      if (levelStartDate) levelStartDate.setHours(0, 0, 0, 0);

      const levelTasks = allUserTasks.filter(t => {
        if (!levelStartDate || !t.deadline) return true;
        return new Date(t.deadline).getTime() >= levelStartDate.getTime();
      });

      const now = new Date();
      const todayStr = getUserLocalDateStr(now, userOffset);

      const levelEndDate = new Date(now.getTime());
      levelEndDate.setHours(0, 0, 0, 0);
      levelEndDate.setDate(levelEndDate.getDate() + remainingDaysOfLevel);
      levelEndDate.setHours(23, 59, 59, 999);

      const completedLevelCount = levelTasks.filter(t => t.status === "completed").length;
      const activeLevelCount = allUserTasks.filter(t => t.status === "pending").length;
      const levelRemainingSlots = Math.max(0, maxTasksPerCount - (completedLevelCount + activeLevelCount));

      // Формируем daySlots для всех дней начиная с сегодняшнего
      const daySlots: { dateStr: string; taskCount: number; availableSlots: number }[] = [];
      const daysToScan = Math.max(30, daysRequired);

      for (let i = 0; i < daysToScan; i++) {
        const d = new Date(now.getTime() + (i * 24 * 60 * 60 * 1000));
        const dStr = getUserLocalDateStr(d, userOffset);

        const tasksOnDay = allUserTasks.filter(t => {
          if (!t.deadline) return false;
          if (t.status !== "pending" && t.status !== "completed") return false;
          return getUserLocalDateStr(new Date(t.deadline), userOffset) === dStr;
        });

        const dayCount = tasksOnDay.length;
        const freeSlots = Math.max(0, tasksPeerDay - dayCount);
        daySlots.push({ dateStr: dStr, taskCount: dayCount, availableSlots: freeSlots });
      }

      // Проверяем задачи на сегодня (pending + completed)
      const todayTasks = allUserTasks.filter(t => {
        if (!t.deadline) return false;
        if (t.status !== "pending" && t.status !== "completed") return false;
        return getUserLocalDateStr(new Date(t.deadline), userOffset) === todayStr;
      });
      const todayTasksCount = todayTasks.length;
      const todayCompletedCount = todayTasks.filter(t => t.status === "completed").length;
      const isTodayPlanCompleted = todayCompletedCount >= tasksPeerDay;
      const finalAvailableSlots = levelRemainingSlots;
      const canCreate = finalAvailableSlots > 0;
      const planedTasks = allUserTasks.filter(t => t.status === "pending");

      return res.json({
        planedTasks,
        progressTasksCount: Math.min(maxTasksPerCount, completedLevelCount),
        maxTasksPerCount,
        tasksPeerDay,
        daysCompleted,
        daysRequired,
        availableSlots: finalAvailableSlots,
        totalAvailableSlots: finalAvailableSlots,
        remainingTasks: finalAvailableSlots,
        canCreate,
        todayTasksCount,
        todayCompletedCount,
        daySlots
      });

    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/users/:telegramId/support", async (req,res) => {
    try {
      const userId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(userId);
      if (!user) return res.status(400).json({ message: "User is not defined" });
      const message = req.body.message;
      if (!message) return res.status(400).json({ message: "Empty message" });
      const adminsData = await db.select().from(admins);

      if (adminsData) {
        const ids = adminsData.map(el => el.telegram_id);
        const success = await adminNotificationService
            .sendNotification(ids, `🆘 Обращение в техподдержку\n` +
            `   Ссылка на пользователя: https://t.me/${user.username}\n` +
            `   Текст обращения:\n${message}`);
        res.send(success);
      }

    } catch (error) {
      handleError(res, error);
    }
  })

  apiRouter.get("/users/:telegramId/tasks/level-info", async (req,res) => {
    try {
      const userId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(userId);
      // Защита от несуществующего юзера
      if (!user) {
        return res.json({levelStartDate: null, levelDaysCount: 0, levelTasksForDayCount: 0, levelTasks: [], progressTasksCount: 0});
      }
      const tasks = await storage.getTasks(userId);
      // if (user.level === 0) return res.json({levelStartDate: null, levelDaysCount: 0, levelTasksForDayCount: 0, levelTasks: [], progressTasksCount: 0});
      if (user.level === 0) {
        user.level = 1;
      }
      const level = await storage.getGameLevelByLevel(user.level);

      // Защита от пустой таблицы уровней
      if (!level) {
        return res.json({levelStartDate: null, levelDaysCount: 5, levelTasksForDayCount: 5, levelTasks: tasks || [], progressTasksCount: 0});
      }
      
      const userProgress = await storage.getUserGameProgress(userId);
      if (!userProgress || userProgress.length === 0) return res.json({levelStartDate: null, levelDaysCount: level.days_required, levelTasksForDayCount: level.tasks_per_day, levelTasks: tasks, progressTasksCount: 0});
      const levelProgress = userProgress.find(elem => elem.levelId === user.level);
      const levelTasks =(!levelProgress || !levelProgress.levelStartDate) ? tasks : tasks.filter(task => (
          task.deadline >= levelProgress.levelStartDate
      ))
      if (!levelProgress) {
        return res.json({levelStartDate: null, levelDaysCount: level.days_required, levelTasksForDayCount: level.tasks_per_day, levelTasks: levelTasks, progressTasksCount: level.days_required * level.tasks_per_day});
      }
      return res.json({levelStartDate: levelProgress.levelStartDate, levelDaysCount: level.days_required, levelTasksForDayCount: level.tasks_per_day, levelTasks: levelTasks, progressTasksCount: level.days_required * level.tasks_per_day});

    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение задач пользователя по userId для отслеживания прогресса рефералов
  apiRouter.get("/tasks/user/:userId", async (req, res) => {
    try {
      const userId = req.params.userId;
      const tasks = await storage.getTasks(userId);
      return res.json(tasks);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/tasks", async (req, res) => {
    try {
      console.log("Creating task, request body:", req.body);
      const taskData = insertTaskSchema.parse(req.body);
      console.log("Parsed task data:", taskData);

      // Валидация дневного лимита задач по уровню пользователя
      if (taskData.deadline && taskData.userId) {
        const user = await storage.getUserByTelegramId(taskData.userId);
        const level = user?.level ? await storage.getGameLevelByLevel(user.level) : null;
        const levelTasksPerDay = level?.tasks_per_day || user?.level || 1;

        // Определяем локальную дату задачи в таймзоне пользователя (формат YYYY-MM-DD)
        const targetDate = new Date(taskData.deadline);
        const userOffset = user?.timezone_offset ?? -180; // смещение в минутах (по умолч. МСК -180)
        const targetLocalDate = new Date(targetDate.getTime() - userOffset * 60 * 1000);
        const targetDateStr = targetLocalDate.toISOString().slice(0, 10);

        // По правилам игры задачи ставятся строго заранее, начиная с завтрашнего дня
        const now = new Date();
        const userLocalNow = new Date(now.getTime() - userOffset * 60 * 1000);
        const todayStr = userLocalNow.toISOString().slice(0, 10);
        if (targetDateStr <= todayStr) {
          return res.status(400).json({
            message: "Задачи можно планировать только заранее, начиная с завтрашнего дня"
          });
        }

        // Получаем все задачи пользователя с дедлайном
        const allUserTasks = await db
          .select()
          .from(tasks)
          .where(
            and(
              eq(tasks.userId, taskData.userId),
              not(isNull(tasks.deadline))
            )
          );

        // 1. Проверка на дубликат: только активные (pending) задачи на это же время
        const normTitle = taskData.title.trim().toLowerCase();
        const targetTime = targetDate.getTime();
        const isDuplicate = allUserTasks.some(t => {
          if (t.status !== "pending" || !t.deadline) return false;
          if (t.title.trim().toLowerCase() !== normTitle) return false;
          const tTime = new Date(t.deadline).getTime();
          return Math.abs(tTime - targetTime) < 60 * 1000;
        });

        if (isDuplicate) {
          console.warn(`[DUPLICATE TASK PREVENTED] User ${taskData.userId} already has pending task "${taskData.title}" at ${taskData.deadline}`);
          return res.status(400).json({
            message: `Задача "${taskData.title}" на это время уже существует`
          });
        }

        // 2. Считаем задачи на этот же локальный день (pending + completed)
        const activeDayTasks = allUserTasks.filter(t => {
          if (t.status === "cancelled" || !t.deadline) return false;
          if (t.status !== "pending" && t.status !== "completed") return false;
          const tDate = new Date(t.deadline);
          const tLocalDate = new Date(tDate.getTime() - userOffset * 60 * 1000);
          return tLocalDate.toISOString().slice(0, 10) === targetDateStr;
        });

        if (activeDayTasks.length >= levelTasksPerDay) {
          return res.status(400).json({
            message: `На эту дату уже запланирован максимум задач (${levelTasksPerDay} из ${levelTasksPerDay})`
          });
        }
      }

      const newTask = await storage.createTask(taskData);
      console.log("New task created:", newTask);
      return res.status(201).json(newTask);
    } catch (error) {
      console.error("Error creating task:", error);
      handleError(res, error);
    }
  });

  apiRouter.get("/check-server-timezone", async (req, res) => {
    const serverDate = new Date();
    return res.json({offset: serverDate.getTimezoneOffset()});
  });

  apiRouter.post("/client-error", (req, res) => {
    console.error("🔥 [BROWSER CLIENT ERROR]:", JSON.stringify(req.body, null, 2));
    return res.json({ ok: true });
  });

  apiRouter.patch("/tasks/:id", async (req, res) => {
    try {
      console.log("Updating task, request body:", req.body);
      const id = parseInt(req.params.id);
      const updateSchema = insertTaskSchema.partial();
      const updates = updateSchema.parse(req.body);
      console.log("Parsed task updates:", updates);

      // Ветка 1: Завершение задачи (status: "completed")
      if (updates.status === "completed") {
        const existingTask = await storage.getTaskById(id);
        if (!existingTask) {
          return res.status(404).json({ message: "Task not found" });
        }

        // Идемпотентность: если задача уже выполнена, возвращаем её
        if (existingTask.status === "completed") {
          return res.json(existingTask);
        }

        const user = await storage.getUserByTelegramId(existingTask.userId);
        const userOffset = user?.timezone_offset ?? -180;

        // Функция приведения к локальной строке даты 'YYYY-MM-DD' с учетом user.timezone_offset (в минутах)
        const getUserLocalDateStr = (date: Date, offsetMinutes: number = -180) => {
          const localTime = new Date(date.getTime() - (offsetMinutes * 60000));
          return localTime.toISOString().split("T")[0];
        };

        const taskLocalDate = getUserLocalDateStr(new Date(existingTask.deadline || new Date()), userOffset);
        const currentLocalDate = getUserLocalDateStr(new Date(), userOffset);

        console.log(`[TASK COMPLETE CHECK] Task ${id}: taskLocalDate=${taskLocalDate}, currentLocalDate=${currentLocalDate}, offset=${userOffset}`);

        // Запрещено закрывать задачу ТОЛЬКО если локальный день задачи строго больше текущего локального дня
        if (taskLocalDate > currentLocalDate) {
          return res.status(400).json({
            message: "Нельзя выполнить задачу, запланированную на будущий день."
          });
        }

        const completedDate = updates.completedAt ? new Date(updates.completedAt) : new Date();

        // Оборачиваем закрытие задачи и прогресс в транзакцию БД
        const updatedTask = await db.transaction(async (tx) => {
          const [t] = await tx
            .update(tasks)
            .set({
              status: "completed",
              completedAt: completedDate
            })
            .where(eq(tasks.id, id))
            .returning();

          if (!user) return t;

          const userId = user.telegram_id;
          const userLevelNum = user.level === 0 ? 1 : user.level;

          // Получаем параметры уровня
          const gameLevelRows = await tx
            .select()
            .from(gameLevels)
            .where(eq(gameLevels.level, userLevelNum))
            .limit(1);
          const currentGameLevel = gameLevelRows[0] || (await storage.getGameLevelByLevel(userLevelNum));
          const tasksRequiredPerDay = currentGameLevel?.tasks_per_day || userLevelNum || 1;

          // Все выполненные задачи пользователя
          const allUserCompleted = await tx
            .select({ id: tasks.id, completedAt: tasks.completedAt })
            .from(tasks)
            .where(and(eq(tasks.userId, userId), eq(tasks.status, "completed")));

          // Подсчитываем количество выполненных задач именно за СЕГОДНЯШНИЙ день пользователя
          const completedTodayCount = allUserCompleted.filter(item => {
            if (!item.completedAt) return false;
            return getUserLocalDateStr(new Date(item.completedAt), userOffset) === currentLocalDate;
          }).length;

          // Проверяем, начислялся ли уже прогресс дня СЕГОДНЯ
          const progressActivitiesToday = await tx
            .select({ id: activities.id, createdAt: activities.createdAt })
            .from(activities)
            .where(and(eq(activities.userId, userId), eq(activities.type, "level_progress")));

          const alreadyProgressedToday = progressActivitiesToday.some(item => {
            if (!item.createdAt) return false;
            return getUserLocalDateStr(new Date(item.createdAt), userOffset) === currentLocalDate;
          });

          console.log(`[PROGRESS CHECK] user=${userId}, level=${userLevelNum}, completedToday=${completedTodayCount}, required=${tasksRequiredPerDay}, alreadyProgressedToday=${alreadyProgressedToday}`);

          // Инкрементируем прогресс ТОЛЬКО когда выполнены ВСЕ задачи дневной нормы за этот день
          // и прогресс за этот день еще не начислялся
          if (completedTodayCount >= tasksRequiredPerDay && !alreadyProgressedToday) {
            const levelId = currentGameLevel?.id || 1;
            const progressRows = await tx
              .select()
              .from(user_game_progress)
              .where(and(eq(user_game_progress.userId, userId), eq(user_game_progress.levelId, levelId)))
              .limit(1);

            const currentProgressDays = progressRows[0]?.progress_days ?? 0;
            const newProgressDays = currentProgressDays + 1;

            if (progressRows.length > 0) {
              await tx
                .update(user_game_progress)
                .set({ progress_days: newProgressDays, last_updated: new Date() })
                .where(eq(user_game_progress.id, progressRows[0].id));
            } else {
              await tx.insert(user_game_progress).values({
                userId,
                levelId,
                progress_days: newProgressDays,
                completed: false,
                last_updated: new Date()
              });
            }

            await tx
              .update(users)
              .set({
                days_completed: newProgressDays,
                coins: (user.coins || 0) + 10,
                earned_points: (user.earned_points || 0) + 5,
                level: user.level === 0 ? 1 : user.level
              })
              .where(eq(users.telegram_id, userId));

            try {
              await tx.insert(activities).values({
                userId,
                type: "level_progress",
                description: `Прогресс уровня ${userLevelNum} увеличен на 1 день`,
                pointsEarned: 5,
                coinsEarned: 10,
                createdAt: new Date()
              });
            } catch (errAct) {
              console.error("Ошибка при сохранении активности level_progress:", errAct);
            }
          } else {
            // Если дневная норма еще не закрыта или уже начислена — начисляем базовые баллы за задачу
            await tx
              .update(users)
              .set({
                earned_points: (user.earned_points || 0) + 5,
                level: user.level === 0 ? 1 : user.level
              })
              .where(eq(users.telegram_id, userId));
          }

          // Ежедневная награда за первую выполненную задачу сегодня
          if (completedTodayCount === 1) {
            await tx
              .update(users)
              .set({
                coins: (user.coins || 0) + 20
              })
              .where(eq(users.telegram_id, userId));

            try {
              await tx.insert(activities).values({
                userId,
                type: "daily_reward",
                description: "Ежедневная награда за выполнение задач",
                pointsEarned: 0,
                coinsEarned: 20,
                createdAt: new Date()
              });
            } catch (_) {}
          }

          return t;
        });

        // Асинхронно обновляем вторичные достижения вне транзакции, чтобы не блокировать ответ
        try {
          storage.updateTasksRelatedAchievements(existingTask.userId).catch(console.error);
          storage.updateStreaksAchievements(existingTask.userId).catch(console.error);
        } catch (_) {}

        console.log("Task completed successfully:", updatedTask);
        return res.json(updatedTask);
      }

      // Ветка 2: Обычное обновление параметров задачи (не завершение)
      const updatedTask = await storage.updateTask(id, updates);

      // Массовое обновление одинаковых задач (applyToAll)
      if (req.body.applyToAll && updatedTask) {
        try {
          const userTasks = await db.select().from(tasks).where(
            and(
              eq(tasks.userId, updatedTask.userId),
              eq(tasks.title, updatedTask.title)
            )
          );

          let targetHours = null;
          let targetMinutes = null;
          if (req.body.deadline) {
            const d = new Date(req.body.deadline);
            targetHours = d.getHours();
            targetMinutes = d.getMinutes();
          }

          for (const t of userTasks) {
            if (t.id === updatedTask.id) continue;

            const patchData: any = {};
            if ("description" in req.body) {
              patchData.description = req.body.description;
            }
            if ("notify_before" in req.body) {
              patchData.notify_before = req.body.notify_before;
            }
            if (targetHours !== null && t.deadline) {
              const currentD = new Date(t.deadline);
              currentD.setHours(targetHours, targetMinutes, 0, 0);
              patchData.deadline = currentD;
            }

            if (Object.keys(patchData).length > 0) {
              console.log("[BULK UPDATE] Updating task " + t.id + " with:", patchData);
              await db.update(tasks).set(patchData).where(eq(tasks.id, t.id));
            }
          }
        } catch (bulkErr) {
          console.error("Ошибка при массовом обновлении задач:", bulkErr);
        }
      }

      if (!updatedTask) {
        return res.status(404).json({ message: "Task not found" });
      }

      console.log("Task updated successfully:", updatedTask);
      return res.json(updatedTask);
    } catch (error) {
      console.error("Error updating task:", error);
      handleError(res, error);
    }
  });

  apiRouter.delete("/tasks/:id", async (req, res) => {
    try {
      console.log("Deleting task, id:", req.params.id);
      const id = parseInt(req.params.id);
      
      // Сначала получаем информацию о задаче, которую удаляем
      const taskToDelete = await db
        .select()
        .from(tasks)
        .where(eq(tasks.id, id))
        .limit(1);
      
      if (taskToDelete.length === 0) {
        console.log("Task not found for deletion, id:", id);
        return res.status(404).json({ message: "Task not found" });
      }
      
      const task = taskToDelete[0];
      const userId = task.userId;
      const wasCompleted = task.status === 'completed';
      
      // Удаляем задачу строго по id и userId
      const deleteResult = await db
        .delete(tasks)
        .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
        .returning({ id: tasks.id });
      
      if (deleteResult.length === 0) {
        console.log("Task deletion failed or already deleted, id:", id);
        return res.status(500).json({ message: "Failed to delete task" });
      }
      
      // Создаем запись в активности пользователя о типе удаленной задачи
      // Это важно для подсчета удаленных выполненных задач при проверке лимита
      await db.insert(activities).values({
        userId,
        type: "task_deleted",
        description: wasCompleted 
          ? `Удаление выполненной задачи "${task.title}"` 
          : `Удаление задачи "${task.title}"`,
        pointsEarned: 0,
        coinsEarned: 0,
        createdAt: new Date(),
      });
      
      console.log(`Task deleted successfully, id: ${id}, wasCompleted: ${wasCompleted}`);
      return res.status(204).send();
    } catch (error) {
      console.error("Error deleting task:", error);
      handleError(res, error);
    }
  });

  // Activity routes
  apiRouter.get("/users/:telegramId/activities", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const limit = req.query.limit
        ? parseInt(req.query.limit as string)
        : undefined;
      const activities = await storage.getActivities(telegramId, limit);
      return res.json(activities);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение недавних активностей всех пользователей
  apiRouter.get("/activities/recent", async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;

      const activities = await storage.getAllActivities(limit);
      return res.json(activities);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение последних задач всех пользователей
  apiRouter.get("/tasks/recent", async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 20;

      const recentTasks = await storage.getRecentTasks(limit);
      return res.json(recentTasks);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Achievement routes
  apiRouter.get("/achievements", async (req, res) => {
    try {
      const achievements = await storage.getAchievements();
      return res.json(achievements);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Маршрут для исправления проблемы с достижением "Первый уровень"
  apiRouter.post(
    "/users/:telegramId/fix-first-level-achievement",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;

        // Получаем достижение "Первый уровень"
        const firstLevelAchievement =
          await storage.getAchievementByName("Первый уровень");

        if (!firstLevelAchievement) {
          return res.status(404).json({
            success: false,
            message: "Достижение 'Первый уровень' не найдено в системе",
          });
        }

        // Получаем количество выполненных задач пользователя
        const completedTasks = await db
          .select()
          .from(tasks)
          .where(
            and(eq(tasks.userId, telegramId), eq(tasks.status, "completed")),
          );

        const completedTasksCount = completedTasks.length;
        console.log(
          `[DEBUG] Исправление достижения "Первый уровень" для пользователя ${telegramId}. Выполнено задач: ${completedTasksCount}/${firstLevelAchievement.requiredCount}`,
        );

        // Получаем текущее состояние достижения у пользователя
        const existingAchievement = await db
          .select()
          .from(user_achievements)
          .where(
            and(
              eq(user_achievements.userId, telegramId),
              eq(user_achievements.achievementId, firstLevelAchievement.id),
            ),
          );

        // Проверяем, достаточно ли задач для выполнения достижения
        if (completedTasksCount >= firstLevelAchievement.requiredCount) {
          // Устанавливаем принудительно статус "completed" для достижения
          const updatedAchievement = await storage.updateUserAchievement(
            telegramId,
            firstLevelAchievement.id,
            completedTasksCount,
          );

          // Если достижение не существовало или не было завершено
          if (
            !existingAchievement.length ||
            !existingAchievement[0].completed
          ) {
            // Получаем пользователя
            const user = await storage.getUserByTelegramId(telegramId);

            if (user) {
              // Начисляем монеты за достижение
              const COINS_REWARD = 100; // Фиксированная награда
              const newCoins = (user.coins || 0) + COINS_REWARD;

              // Обновляем баланс
              await storage.updateUser(telegramId, {
                coins: newCoins,
              });

              // Создаем запись об активности
              await db.insert(activities).values({
                userId: telegramId,
                type: "achievement_coins_reward",
                description: `Получено ${COINS_REWARD} монет за достижение "Первый уровень" (исправление)`,
                coinsEarned: COINS_REWARD,
                createdAt: new Date(),
              });

              return res.json({
                success: true,
                message: `Достижение "Первый уровень" успешно исправлено и начислено ${COINS_REWARD} монет`,
                achievement: updatedAchievement,
                newCoins,
              });
            }
          }

          return res.json({
            success: true,
            message: "Достижение 'Первый уровень' уже было выполнено ранее",
            achievement: updatedAchievement,
          });
        } else {
          return res.json({
            success: false,
            message: `Недостаточно выполненных задач для достижения (${completedTasksCount}/${firstLevelAchievement.requiredCount})`,
            currentProgress: completedTasksCount,
            requiredProgress: firstLevelAchievement.requiredCount,
          });
        }
      } catch (error) {
        console.error(
          '[ERROR] Ошибка при исправлении достижения "Первый уровень":',
          error
        );
      }
    });

  apiRouter.get("/users/:telegramId/achievements", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем все доступные достижения с учетом уровня пользователя
      const userAchievementsWithAvailable =
        await storage.getUserAchievementsWithAvailable(telegramId);

      // Сортируем по категории и по статусу завершения (сначала завершенные)
      userAchievementsWithAvailable.sort((a, b) => {
        // Сначала сортируем по категории
        if (a.achievement.category !== b.achievement.category) {
          return a.achievement.category.localeCompare(b.achievement.category);
        }

        // Затем сортируем по статусу завершения (завершенные сначала)
        if (a.completed !== b.completed) {
          return a.completed ? -1 : 1;
        }

        // Затем по уровню требований (меньшие требования сначала)
        if (a.achievement.requiredLevel !== b.achievement.requiredLevel) {
          return a.achievement.requiredLevel - b.achievement.requiredLevel;
        }

        // Если все одинаково, сортируем по прогрессу (больший прогресс сначала)
        return b.progress - a.progress;
      });

      return res.json(userAchievementsWithAvailable);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Маршрут для получения монет за достижение
  apiRouter.post(
    "/users/:telegramId/achievements/:achievementId/claim-coins",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const achievementId = parseInt(req.params.achievementId);

        console.log(
          `[DEBUG] Попытка получения монет за достижение. TelegramID: ${telegramId}, AchievementID: ${achievementId}`,
        );

        // Проверяем, существует ли достижение и выполнено ли оно
        const userAchievement = await db
          .select()
          .from(user_achievements)
          .where(
            and(
              eq(user_achievements.userId, telegramId),
              eq(user_achievements.achievementId, achievementId), // Проверяем achievementId, а не id
              eq(user_achievements.completed, true),
            ),
          )
          .limit(1);

        console.log(
          `[DEBUG] Найдено достижений: ${userAchievement.length}`,
          userAchievement,
        );

        if (userAchievement.length === 0) {
          return res
            .status(400)
            .json({ message: "Achievement not found or not completed" });
        }

        // Проверяем, не получены ли уже монеты
        if (userAchievement[0].coinscollected) {
          return res
            .status(400)
            .json({ message: "Coins already collected for this achievement" });
        }

        // Получаем текущего пользователя
        const user = await storage.getUserByTelegramId(telegramId);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        // Вычисляем новый баланс монет
        const COINS_REWARD = 20;
        const newCoins = (user.coins || 0) + COINS_REWARD;

        // Обновляем баланс пользователя
        await storage.updateUser(telegramId, {
          coins: newCoins,
        });

        // Обновляем статус получения монет за достижение
        await db
          .update(user_achievements)
          .set({ coinscollected: true })
          .where(
            and(
              eq(user_achievements.userId, telegramId),
              eq(user_achievements.achievementId, achievementId),
            ),
          );

        // Добавляем активность
        await db.insert(activities).values({
          userId: telegramId,
          type: "achievement_coins_reward",
          description: "Получено 20 монет за достижение",
          coinsEarned: 20,
          createdAt: new Date(),
        });

        console.log(
          `[DEBUG] Монеты успешно начислены. Новый баланс: ${newCoins}`,
        );

        return res.status(200).json({
          message: "Coins claimed successfully",
          newBalance: newCoins,
        });
      } catch (error) {
        console.error(
          "[ERROR] Ошибка при получении монет за достижение:",
          error,
        );
        handleError(res, error);
      }
    },
  );

  // Referral routes
  apiRouter.get("/users/:telegramId/referrals", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const referrals = await storage.getReferrals(telegramId);
      return res.json(referrals);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Удаление / отвязка реферала
  apiRouter.delete("/referrals/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { pool } = await import("./db");
      await pool.query("DELETE FROM referrals WHERE id = $1", [id]);
      return res.json({ success: true, message: "Реферал успешно удален" });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение списка рефералов для компонента ReferralsList
  apiRouter.get("/referrals", async (req, res) => {
    try {
      const userId = req.query.userId as string;
      if (!userId) {
        return res.status(400).json({ message: "Не указан userId" });
      }

      const referrals = await storage.getReferrals(userId);
      return res.json(referrals);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Покупка значка пользователем
  apiRouter.post("/users/:telegramId/badges/:badgeId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const badgeId = parseInt(req.params.badgeId);

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Проверяем, есть ли у пользователя этот значок
      const hasUserBadge = await storage.doesUserOwnBadge(telegramId, badgeId);
      if (hasUserBadge) {
        return res.status(400).json({ message: "У вас уже есть этот значок" });
      }

      // Получаем информацию о значке
      const badge = await db
        .select()
        .from(badges)
        .where(eq(badges.id, badgeId))
        .limit(1);
      if (!badge || badge.length === 0) {
        return res.status(404).json({ message: "Значок не найден" });
      }

      // Проверяем, достаточно ли монет у пользователя
      if ((user.coins || 0) < badge[0].price) {
        return res.status(400).json({ message: "Недостаточно монет" });
      }

      // Списываем монеты у пользователя (не актуально, так как это делает специальная активность)
       const updatedUser = await storage.updateUser(telegramId, {
         coins: (user.coins || 0) - badge[0].price,
       });

      // Добавляем значок пользователю
      const userBadge = await storage.addUserBadge({
        userId: telegramId,
        badgeId: badgeId,
        purchased_at: new Date(),
        is_active: false,
      });

      // Создаем активность
      await storage.createActivity({
        userId: telegramId,
        type: "badge_purchased",
        description: `Приобретен значок "${badge[0].name}" за ${badge[0].price} монет`,
        coinsEarned: -badge[0].price, // Отрицательное значение, так как это списание
      });

      // Если пользователь купил значок "Великий" (ID=8), активируем специальный статус
      if (badgeId === 8) {
        // Устанавливаем флаг is_great
        await storage.updateUser(telegramId, {
          is_great: true,
        });

        // Автоматически активируем значок "Великий"
        await storage.updateUserBadge(telegramId, badgeId, { is_active: true });

        // Создаем активность о получении статуса "Великий"
        await storage.createActivity({
          userId: telegramId,
          type: "great_status_achieved",
          description: "Получен статус 'Великий'",
          pointsEarned: 200,
        });

        return res.json({
          success: true,
          badge: userBadge,
          user: { ...updatedUser, is_great: true },
          isGreat: true,
          message:
            "Поздравляем! Вы приобрели значок 'Великий' и получили особый статус!",
        });
      }

      return res.json({
        success: true,
        badge: userBadge,
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/referrals", async (req, res) => {
    try {
      const { referrerId, referredId } = req.body;

      if (!referrerId || !referredId) {
        return res
          .status(400)
          .json({ message: "Both referrerId and referredId are required" });
      }

      // Проверяем существование обоих пользователей
      const referrer = await storage.getUserByTelegramId(referrerId);
      const referred = await storage.getUserByTelegramId(referredId);

      if (!referrer) {
        return res.status(404).json({ message: "Referrer not found" });
      }

      if (!referred) {
        return res.status(404).json({ message: "Referred user not found" });
      }

      // Проверяем, что пользователь не пытается указать себя как реферала
      if (referrerId === referredId) {
        return res
          .status(400)
          .json({ message: "Users cannot refer themselves" });
      }

      const newReferral = await storage.addReferral(referrerId, referredId);

      // Добавляем активность о новом реферале
      await storage.createActivity({
        userId: referrerId,
        type: "referral_added",
        description: `Новый реферал: ${referred.username}`,
        pointsEarned: 10,
        coinsEarned: 5,
      });

      // Обновляем социальные достижения для реферера
      await storage.updateSocialAchievements(referrerId);

      return res.status(201).json(newReferral);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/users/:telegramId/referral-code", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Если у пользователя уже есть реферальный код, возвращаем его
      if (user.referral_code) {
        return res.json({ referralCode: user.referral_code });
      }

      // Иначе генерируем новый код
      const referralCode = await storage.generateReferralCode(telegramId);
      return res.json({ referralCode });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/blog", async (req, res) => {
    try {
      const posts = await storage.getBlogPosts();
      return res.json(posts);
    } catch (error) {
      handleError(res, error);
    }
  })

  apiRouter.post("/blog/like/:id", async (req, res) => {
    try {
      if (req.body.count > 0) {
        await storage.likeBlogPost(+req.params.id);
        return res.json({id: +req.params.id});
      } else {
        await storage.removelikeBlogPost(+req.params.id);
        return res.json({id: +req.params.id});
      }
    } catch (error) {
      handleError(res, error);
    }
  })

  apiRouter.post("/blog/dislike/:id", async (req, res) => {
    try {
      if (req.body.count > 0) {
        await storage.dislikeBlogPost(+req.params.id);
        return res.json({id: +req.params.id});
      } else {
        await storage.removedislikeBlogPost(+req.params.id);
        return res.json({id: +req.params.id});
      }
    } catch (error) {
      handleError(res, error);
    }
  })

  // Game Levels routes
  apiRouter.get("/game-levels", async (req, res) => {
    try {
      const levels = await storage.getGameLevels();
      return res.json(levels);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/game-levels/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const level = await storage.getGameLevelById(id);

      if (!level) {
        return res.status(404).json({ message: "Уровень не найден" });
      }

      return res.json(level);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/game-levels/level/:level", async (req, res) => {
    try {
      const levelNumber = parseInt(req.params.level);
      const level = await storage.getGameLevelByLevel(levelNumber);

      if (!level) {
        return res.status(404).json({ message: "Уровень не найден" });
      }

      return res.json(level);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/game-levels", async (req, res) => {
    try {
      const levelData = insertGameLevelSchema.parse(req.body);
      const newLevel = await storage.createGameLevel(levelData);
      return res.status(201).json(newLevel);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.patch("/game-levels/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateSchema = insertGameLevelSchema.partial();
      const updates = updateSchema.parse(req.body);

      const updatedLevel = await storage.updateGameLevel(id, updates);

      if (!updatedLevel) {
        return res.status(404).json({ message: "Уровень не найден" });
      }

      return res.json(updatedLevel);
    } catch (error) {
      handleError(res, error);
    }
  });

  // User Game Progress routes
  apiRouter.get("/users/:telegramId/game-progress", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      await checkAndResetUserStreak(telegramId);
      const progress = await storage.getUserGameProgress(telegramId);
      return res.json(progress);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get(
    "/users/:telegramId/game-progress/:levelId",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const levelId = parseInt(req.params.levelId);

        const progress = await storage.getUserLevelProgress(
          telegramId,
          levelId,
        );

        if (!progress) {
          return res.status(404).json({ message: "Прогресс не найден" });
        }

        return res.json(progress);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  apiRouter.post(
    "/users/:telegramId/game-progress/:levelId",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const levelId = parseInt(req.params.levelId);
        const { progress_days } = req.body;

        if (progress_days === undefined) {
          return res
            .status(400)
            .json({ message: "Требуется указать progress_days" });
        }

        // Получаем информацию об уровне и текущем прогрессе для логгирования
        const gameLevel = await storage.getGameLevelById(levelId);
        const currentProgress = await storage.getUserLevelProgress(telegramId, levelId);
        
        console.log(`Обновляем прогресс для пользователя ${telegramId}, уровень ${gameLevel?.level}: ${progress_days}/${gameLevel?.days_required} дней`);
        
        if (currentProgress) {
          console.log(`Текущий прогресс: ${currentProgress.progress_days}/${gameLevel?.days_required}, завершен: ${currentProgress.completed}`);
        }

        // Обновляем прогресс
        const updatedProgress = await storage.updateUserGameProgress(
          telegramId,
          levelId,
          progress_days,
        );
        
        // Обновляем значение days_completed в таблице пользователя для синхронизации
        await storage.updateUser(telegramId, {
          days_completed: progress_days
        });
        
        // Проверяем, достигнуто ли условие для завершения уровня
        if (gameLevel && progress_days >= gameLevel.days_required && !currentProgress?.completed) {
          console.log(`Условие для завершения уровня ${gameLevel.level} достигнуто: ${progress_days}/${gameLevel.days_required}`);
          // Отмечаем уровень как завершенный
          await storage.completeUserGameLevel(telegramId, levelId);
        }
        
        return res.json(updatedProgress);
      } catch (error) {
        console.error("Ошибка при обновлении прогресса уровня:", error);
        handleError(res, error);
      }
    },
  );

  apiRouter.post(
    "/users/:telegramId/game-progress/:levelId/complete",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const levelId = parseInt(req.params.levelId);

        const completedProgress = await storage.completeUserGameLevel(
          telegramId,
          levelId,
        );

        if (!completedProgress) {
          return res
            .status(404)
            .json({ message: "Не удалось завершить уровень" });
        }

        return res.json(completedProgress);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Сброс прогресса уровня по ID уровня
  apiRouter.post(
    "/users/:telegramId/game-progress/:levelId/reset",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const levelId = parseInt(req.params.levelId);

        const resetProgress = await storage.resetUserGameProgress(
          telegramId,
          levelId,
        );

        if (!resetProgress) {
          return res
            .status(404)
            .json({ message: "Не удалось сбросить прогресс уровня" });
        }

        return res.json(resetProgress);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Проверка необходимости сброса уровня и регистрация предупреждения
  apiRouter.post(
    "/users/:telegramId/check-reset-level",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const { levelId } = req.body;
        
        if (!levelId) {
          return res.status(400).json({
            success: false,
            message: "Не указан ID уровня"
          });
        }

        // Получаем пользователя
        const user = await storage.getUserByTelegramId(telegramId);

        if (!user) {
          return res.status(404).json({
            success: false,
            message: "Пользователь не найден",
          });
        }

        // Проверяем, есть ли у пользователя защита от сброса
        if (user.skipLevelReset) {
          return res.json({
            success: true,
            message: "У пользователя есть защита от сброса",
            shouldReset: false,
            wasShown: false
          });
        }

        // Проверяем наличие активности о сбросе прогресса за последние 24 часа
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        
        const recentResetActivity = await db
          .select()
          .from(activities)
          .where(
            and(
              eq(activities.userId, telegramId),
              eq(activities.type, "level_reset_warning"),
              gte(activities.createdAt, yesterday)
            )
          )
          .limit(1);

        const wasShown = recentResetActivity.length > 0;

        // Если предупреждение еще не было показано, регистрируем его
        if (!wasShown) {
          // Создаем активность о предупреждении сброса
          await db.insert(activities).values({
            userId: telegramId,
            type: "level_reset_warning",
            description: "Предупреждение о возможном сбросе прогресса уровня",
            pointsEarned: 0,
            coinsEarned: 0,
            createdAt: new Date(),
          });
        }

        return res.json({
          success: true,
          message: wasShown ? "Предупреждение уже было показано" : "Предупреждение зарегистрировано",
          shouldReset: true,
          wasShown
        });
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Сброс прогресса текущего уровня пользователя
  apiRouter.post("/users/:telegramId/reset-progress", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Получаем информацию о текущем уровне
      const currentLevel = await storage.getGameLevelByLevel(user.level);

      if (!currentLevel) {
        return res
          .status(404)
          .json({ message: "Информация об уровне не найдена" });
      }

      // Сбрасываем прогресс текущего уровня
      const resetProgress = await storage.resetUserGameProgress(
        telegramId,
        currentLevel.id,
      );

      if (!resetProgress) {
        return res
          .status(500)
          .json({ message: "Не удалось сбросить прогресс уровня" });
      }

      // Создаем запись об активности
      await storage.createActivity({
        userId: telegramId,
        type: "progress_reset",
        description: `Прогресс уровня ${user.level} сброшен из-за пропуска дня`,
        pointsEarned: 0,
        coinsEarned: 0,
      });

      return res.json({
        success: true,
        message: "Прогресс уровня сброшен",
        level: currentLevel.level,
        progress: resetProgress,
      });
    } catch (error) {
      handleError(res, error);
    }
  });


  // Проверка статуса платежа
  // apiRouter.get("/check-payment/:paymentId", async (req, res) => {
  //   try {
  //     const { paymentId } = req.params;
  //
  //     if (!paymentId) {
  //       return res
  //         .status(400)
  //         .json({ message: "Требуется указать ID платежа" });
  //     }
  //
  //     const paymentData = await robokassa.getPayment(paymentId);
  //     console.log(
  //       "Payment data from Robokassa:",
  //       JSON.stringify(paymentData, null, 2),
  //     );
  //
  //     // Проверяем наличие метаданных
  //     const metadata = paymentData.metadata || {};
  //     const userId = metadata.userId;
  //     const paymentType = metadata.type;
  //
  //     // Если у нас нет ID пользователя в метаданных, возвращаем ошибку или просто статус платежа
  //     if (!userId) {
  //       console.warn("PaymentId", paymentId, "has no userId in metadata");
  //       return res.json({
  //         status: paymentData.status,
  //         amount: paymentData.amount,
  //         description: paymentData.description,
  //         paid: paymentData.paid,
  //         metadata: metadata,
  //       });
  //     }
  //
  //     if (paymentData.status === "succeeded") {
  //       // Если платеж успешен и ранее не обработан, обновляем состояние в БД
  //       try {
  //         // Проверяем, был ли этот платеж уже обработан ранее
  //         const existingTransactions =
  //           await storage.getUserWalletTransactions(userId);
  //         const alreadyProcessed = existingTransactions.some(
  //           (t) => t.transaction_id === paymentId,
  //         );
  //
  //         if (!alreadyProcessed) {
  //           // Обрабатываем платеж в зависимости от типа
  //           if (paymentType === "deposit") {
  //             // Добавляем средства на счет пользователя
  //             await storage.depositToWallet(
  //               userId,
  //               Number(paymentData.amount.value),
  //               "Пополнение через ЮКассу",
  //               paymentId,
  //             );
  //
  //             console.log(
  //               `Wallet deposited: ${paymentData.amount.value} руб. for user ${userId}`,
  //             );
  //
  //             // Добавляем уведомление о пополнении
  //             notifyUser(userId, {
  //               type: "wallet_updated",
  //               message: `Ваш счет пополнен на ${paymentData.amount.value} руб.`,
  //             });
  //           } else if (paymentType === "withdraw") {
  //             // Списываем средства со счета пользователя
  //             await storage.withdrawFromWallet(
  //               userId,
  //               Number(paymentData.amount.value),
  //               "Вывод средств через ЮКассу",
  //               paymentId,
  //             );
  //
  //             console.log(
  //               `Wallet withdrawal: ${paymentData.amount.value} руб. for user ${userId}`,
  //             );
  //
  //             // Добавляем уведомление о выводе средств
  //             notifyUser(userId, {
  //               type: "wallet_updated",
  //               message: `С вашего счета выведено ${paymentData.amount.value} руб.`,
  //             });
  //           }
  //           else if (paymentType === "first_level" || paymentType === "first_level_purchase") {
  //             // Получаем данные пользователя
  //             const user = await storage.getUserByTelegramId(userId);
  //             if (!user) {
  //               console.error(`User ${userId} not found when processing first level purchase`);
  //               return;
  //             }
  //
  //             // Добавляем 100 монет к балансу пользователя
  //             const newCoins = (user.coins || 0) + 100;
  //             await storage.updateUser(userId, {
  //               coins: newCoins
  //             });
  //
  //             console.log(
  //               `First level purchased by user ${userId} for 1 руб. +100 coins added.`,
  //             );
  //
  //             // Добавляем активность о покупке
  //             await storage.createActivity({
  //               userId: userId,
  //               type: "first_level_purchase",
  //               description: "Покупка первого уровня",
  //               pointsEarned: 10,
  //               coinsEarned: 100, // Бонусные монеты за покупку
  //             });
  //
  //             // Добавляем уведомление о покупке первого уровня
  //             notifyUser(userId, {
  //               type: "purchase_success",
  //               message: "Вы успешно приобрели первый уровень и получили +100 монет!",
  //             });
  //           } else if (paymentType === "full_game" || paymentType === "full_game_purchase") {
  //             // Добавляем запись о покупке полной версии игры с суммой платежа и ID транзакции
  //             await storage.addFullGamePurchase({
  //               userId: userId,
  //               amount: Number(paymentData.amount.value), // Используем сумму из платежа
  //               transaction_id: paymentId, // Сохраняем ID транзакции
  //               purchased_at: new Date(),
  //             });
  //
  //             console.log(
  //               `Full game purchased by user ${userId} for ${paymentData.amount.value} руб.`,
  //             );
  //
  //             // Также добавляем активность о покупке
  //             await storage.createActivity({
  //               userId: userId,
  //               type: "full_game_purchase",
  //               description: "Покупка полной версии игры",
  //               pointsEarned: 100, // Бонусные очки за покупку
  //               coinsEarned: 500, // Бонусные монеты за покупку
  //             });
  //
  //             // Добавляем уведомление о покупке полной версии
  //             notifyUser(userId, {
  //               type: "full_game_purchased",
  //               message: "Поздравляем! Вы приобрели полную версию игры.",
  //             });
  //           } else {
  //             console.warn(
  //               `Unknown payment type: ${paymentType} for paymentId ${paymentId}`,
  //             );
  //           }
  //         } else {
  //           console.log(`Payment ${paymentId} already processed, skipping`);
  //         }
  //       } catch (dbError) {
  //         console.error("Error processing successful payment:", dbError);
  //       }
  //     }
  //
  //     return res.json({
  //       status: paymentData.status,
  //       amount: paymentData.amount,
  //       description: paymentData.description,
  //       paid: paymentData.paid,
  //       metadata: metadata,
  //     });
  //   } catch (error) {
  //     console.error("Error checking YooKassa payment status:", error);
  //     handleError(res, error);
  //   }
  // });

  // Добавить 100 рублей всем пользователям
  
  apiRouter.post("/users/:telegramId/level-up", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { newLevel } = req.body;

      if (!newLevel || isNaN(newLevel) || Number(newLevel) <= 0) {
        return res.status(400).json({ message: "Необходимо указать корректный новый уровень" });
      }

      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      if (Number(newLevel) <= Number(user.level)) {
        return res.status(400).json({
          message: "Новый уровень должен быть выше текущего",
          currentLevel: user.level,
          requestedLevel: newLevel,
        });
      }

      const updatedUser = await storage.updateUserLevel(telegramId, Number(newLevel));
      return res.json({
        success: true,
        message: `Уровень пользователя повышен до ${newLevel}`,
        user: updatedUser,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/admin/add-rubles", async (req, res) => {
    try {
      const allUsers = await db.select().from(users);
      console.log(
        `Найдено ${allUsers.length} пользователей для добавления рублей`,
      );

      let updatedCount = 0;
      // Обновляем баланс каждого пользователя, добавляя 100 рублей
      for (const user of allUsers) {
        await db
          .update(users)
          .set({ rubles: (user.rubles || 0) + 100 })
          .where(eq(users.telegram_id, user.telegram_id));

        updatedCount++;
        console.log(
          `Пользователю ${user.username} (ID: ${user.telegram_id}) добавлено 100 рублей. Новый баланс: ${(user.rubles || 0) + 100} ₽`,
        );
      }

      return res.json({
        success: true,
        message: `Баланс успешно обновлен для ${updatedCount} пользователей`,
        updatedUsers: updatedCount,
      });
    } catch (error) {
      console.error("Ошибка при обновлении балансов пользователей:", error);
      handleError(res, error);
    }
  });

  // Endpoint для проверки и обновления статуса "Великий" для пользователя
  apiRouter.post("/users/:telegramId/check-great-status", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;

      // Получаем пользователя
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Получаем все доступные эмодзи и значки
      const allEmojis = await db.select().from(emojis);
      const allBadges = await db.select().from(badges);

      // Получаем эмодзи и значки пользователя
      const userEmojis = await db
        .select()
        .from(user_emojis)
        .where(eq(user_emojis.userId, telegramId));
      const userBadges = await db
        .select()
        .from(user_badges)
        .where(eq(user_badges.userId, telegramId));

      // Проверяем, собрал ли пользователь все эмодзи и значки
      const hasAllEmojis = userEmojis.length === allEmojis.length;
      const hasAllBadges = userBadges.length === allBadges.length;

      // Если у пользователя есть все эмодзи и значки, но еще нет статуса "Великий"
      if (hasAllEmojis && hasAllBadges && !user.is_great) {
        // Обновляем статус пользователя
        await db
          .update(users)
          .set({ is_great: true })
          .where(eq(users.telegram_id, telegramId));

        // Добавляем значок "Великий", если у пользователя его еще нет
        const hasGreatBadge = userBadges.some((badge) => badge.badgeId === 10);
        if (!hasGreatBadge) {
          await db.insert(user_badges).values({
            userId: telegramId,
            badgeId: 10,
            is_active: false,
          });
        }

        // Создаем активность
        await db.insert(activities).values({
          userId: telegramId,
          type: "great_status_earned",
          description: 'Получен статус "Великий" за сбор всех эмодзи и значков',
          coinsEarned: 0,
          createdAt: new Date(),
        });

        return res.status(200).json({
          message: 'Поздравляем! Вы получили статус "Великий"!',
          isGreat: true,
        });
      }

      // Если у пользователя раньше был статус "Великий", но он утратил его, убираем
      if (!hasAllEmojis || !hasAllBadges) {
        if (user.is_great) {
          await db
            .update(users)
            .set({ is_great: false })
            .where(eq(users.telegram_id, telegramId));
        }

        return res.status(200).json({
          message:
            'Соберите все эмодзи и значки, чтобы получить статус "Великий"',
          isGreat: false,
          hasAllEmojis,
          hasAllBadges,
          totalEmojis: allEmojis.length,
          userEmojis: userEmojis.length,
          totalBadges: allBadges.length,
          userBadges: userBadges.length,
        });
      }

      // Если пользователь уже имеет статус "Великий"
      return res.status(200).json({
        message: 'У вас уже есть статус "Великий"!',
        isGreat: true,
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Duel routes

  // Получение созданных пользователем дуэлей
  apiRouter.get("/users/:telegramId/duels", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userDuels = await storage.getDuels(telegramId);
      return res.json(userDuels);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение статистики пользователя по дуэлям
  apiRouter.get("/users/:telegramId/duels/statistics", async (req, res) => {
    try {
      console.log(
        "Запрос статистики дуэлей для пользователя:",
        req.params.telegramId,
      );
      const telegramId = req.params.telegramId;

      // Получаем все дуэли, в которых пользователь участвует любым способом:
      // - как создатель (challenger_id)
      // - как соперник (opponent_id)
      // - как участник массива participants
      // - как участник команды team_a
      // - как участник команды team_b
      const allDuels = await db
        .select()
        .from(duels)
        .where(
          or(
            eq(duels.challenger_id, telegramId),
            eq(duels.opponent_id, telegramId),
            sql`${duels.participants}::jsonb ? ${telegramId}`,
            sql`${duels.team_a}::jsonb ? ${telegramId}`,
            sql`${duels.team_b}::jsonb ? ${telegramId}`,
          ),
        );

      console.log(
        `Всего найдено ${allDuels.length} дуэлей для пользователя ${telegramId}`,
      );

      // Активные дуэли - те, которые сейчас в процессе или открыты для участия
      const activeDuels = allDuels.filter((d) =>
        ["open", "pending", "accepted", "in_progress"].includes(d.status),
      );

      // Завершенные дуэли
      const completedDuels = allDuels.filter((d) => d.status === "completed");

      // Дуэли, в которых пользователь победил
      const wonDuels = completedDuels.filter((d) => {
        // Индивидуальные дуэли, где пользователь победитель
        if (d.winner_id === telegramId) {
          return true;
        }

        // Командные дуэли, где пользователь в победившей команде A
        if (d.winning_team === "team_a" && d.team_a) {
          const teamA = Array.isArray(d.team_a) ? d.team_a : [];
          if (teamA.includes(telegramId)) {
            return true;
          }
        }

        // Командные дуэли, где пользователь в победившей команде B
        if (d.winning_team === "team_b" && d.team_b) {
          const teamB = Array.isArray(d.team_b) ? d.team_b : [];
          if (teamB.includes(telegramId)) {
            return true;
          }
        }

        return false;
      });

      console.log(
        `Статистика для ${telegramId}: Всего дуэлей: ${allDuels.length}, Активных: ${activeDuels.length}, Завершенных: ${completedDuels.length}, Побед: ${wonDuels.length}`,
      );

      // Вычисляем процент побед
      const winRate =
        completedDuels.length > 0
          ? Math.round((wonDuels.length / completedDuels.length) * 100)
          : 0;

      const statistics = {
        totalDuels: allDuels.length,
        activeDuels: activeDuels.length,
        winCount: wonDuels.length,
        lossCount: completedDuels.length - wonDuels.length,
        winRate: winRate,
      };

      console.log("Отправляем статистику дуэлей:", statistics);
      return res.json(statistics);
    } catch (error) {
      console.error("Ошибка при получении статистики дуэлей:", error);
      handleError(res, error);
    }
  });

  // Получение активных дуэлей пользователя
  apiRouter.get("/users/:telegramId/duels/active", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const activeDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            or(
              eq(duels.challenger_id, telegramId),
              inArray(
                sql`array(select jsonb_array_elements_text(${duels.participants}::jsonb))`,
                [telegramId],
              ),
            ),
            inArray(duels.status, ["open", "in_progress"]),
          ),
        )
        .orderBy(desc(duels.created_at));
      return res.json(activeDuels);
    } catch (error) {
      handleError(res, error);
    }
  });


  // Универсальный хелпер для обогащения дуэлей participantsData и премиум-статусом
  const enrichDuelsWithParticipants = async (duelList: any[]) => {
    if (!Array.isArray(duelList) || duelList.length === 0) {
      return [];
    }

    return Promise.all(
      duelList.map(async (duel) => {
        const allParticipants = new Set<string>();
        if (duel.challenger_id) allParticipants.add(String(duel.challenger_id));
        if (duel.opponent_id) allParticipants.add(String(duel.opponent_id));
        if (Array.isArray(duel.participants)) {
          duel.participants.forEach((p: any) => p && allParticipants.add(String(p)));
        }
        if (Array.isArray(duel.team_a)) {
          duel.team_a.forEach((p: any) => p && allParticipants.add(String(p)));
        }
        if (Array.isArray(duel.team_b)) {
          duel.team_b.forEach((p: any) => p && allParticipants.add(String(p)));
        }

        const participantList = Array.from(allParticipants);
        let participantsData: any[] = [];
        if (participantList.length > 0) {
          try {
            participantsData = await db
              .select({
                telegram_id: users.telegram_id,
                username: users.username,
                nickname: users.nickname,
                avatar_url: users.avatar_url,
                emoji: users.emoji,
                allLevelsUnlocked: users.allLevelsUnlocked,
              })
              .from(users)
              .where(inArray(users.telegram_id, participantList));
          } catch (e) {
            console.error("Error fetching participantsData:", e);
          }
        }

        const participant_premium: Record<string, boolean> = {};
        (participantsData || []).forEach((u) => {
          participant_premium[u.telegram_id] = !!u.allLevelsUnlocked;
        });

        return {
          ...duel,
          participants: Array.isArray(duel.participants) ? duel.participants : [],
          team_a: Array.isArray(duel.team_a) ? duel.team_a : [],
          team_b: Array.isArray(duel.team_b) ? duel.team_b : [],
          participant_progress: duel.participant_progress || {},
          participant_last_activity: duel.participant_last_activity || {},
          participantsData: Array.isArray(participantsData) ? participantsData : [],
          participant_premium,
          participantPremium: participant_premium,
        };
      })
    );
  };

  // Получение всех дуэлей (по умолчанию активных)
  apiRouter.get("/duels", async (req, res) => {
    try {
      const activeDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            inArray(duels.status, ["open", "in_progress"]),
            not(eq(duels.status, "deleted")),
          ),
        )
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(activeDuels);
      return res.json(enriched);
    } catch (error) {
      console.error("Error loading /duels:", error);
      handleError(res, error);
    }
  });

  // Получение всех публичных открытых дуэлей
  apiRouter.get("/duels/public", async (req, res) => {
    try {
      const publicDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            eq(duels.is_public, true),
            eq(duels.status, "open"),
            not(eq(duels.status, "deleted")),
          ),
        )
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(publicDuels);
      return res.json(enriched);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение всех активных дуэлей (не удаленных и не завершенных)
  apiRouter.get("/duels/active", async (req, res) => {
    try {
      const activeDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            inArray(duels.status, ["open", "in_progress"]),
            not(eq(duels.status, "deleted")),
          ),
        )
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(activeDuels);
      return res.json(enriched);
    } catch (error) {
      console.error("Error loading /duels/active:", error);
      handleError(res, error);
    }
  });

  // Получение активных дуэлей пользователя (в которых он участвует)
  apiRouter.get("/users/:telegramId/duels/active", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const activeDuels = await db
        .select()
        .from(duels)
        .where(
          and(
            or(
              eq(duels.challenger_id, telegramId),
              inArray(
                sql,
                [telegramId],
              ),
            ),
            inArray(duels.status, ["open", "in_progress"]),
          ),
        )
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(activeDuels);
      return res.json(enriched);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение всех неудаленных дуэлей
  apiRouter.get("/duels/notdeleted", async (req, res) => {
    try {
      const activeDuels = await db
        .select()
        .from(duels)
        .where(not(eq(duels.status, "deleted")))
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(activeDuels);
      return res.json(enriched);
    } catch (error) {
      console.error("Error loading notdeleted duels:", error);
      handleError(res, error);
    }
  });

  // Получение завершенных дуэлей
  apiRouter.get("/duels/completed", async (req, res) => {
    try {
      const completedDuels = await db
        .select()
        .from(duels)
        .where(eq(duels.status, "completed"))
        .orderBy(desc(duels.created_at));
      const enriched = await enrichDuelsWithParticipants(completedDuels);
      return res.json(enriched);
    } catch (error) {
      console.error("Error loading completed duels:", error);
      handleError(res, error);
    }
  });

  // Получение дуэли по ID
  apiRouter.get("/duels/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const duel = await storage.getDuelById(id);

      if (!duel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      const [enriched] = await enrichDuelsWithParticipants([duel]);
      return res.json(enriched);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Создание новой дуэли
  apiRouter.post("/duels", async (req, res) => {
    try {
      console.log("Creating duel, request body:", req.body);

      // Проверяем уровень и преобразуем его к числу
      if (req.body.required_level !== undefined) {
        req.body.required_level = Math.min(
          Math.max(1, Number(req.body.required_level)),
          10,
        );
      }

      // Преобразуем тип полей из строки в массив, если они строки
      if (req.body.participants && typeof req.body.participants === "string") {
        req.body.participants = req.body.participants.split(",");
      }

      if (req.body.team_a && typeof req.body.team_a === "string") {
        req.body.team_a = req.body.team_a.split(",");
      }

      if (req.body.team_b && typeof req.body.team_b === "string") {
        req.body.team_b = req.body.team_b.split(",");
      }

      // Преобразуем is_public из строки в булево
      if (req.body.is_public !== undefined) {
        req.body.is_public =
          req.body.is_public === "true" || req.body.is_public === true;
      }

      // Приводим condition_value к числу
      if (req.body.condition_value) {
        req.body.condition_value = Number(req.body.condition_value);
      }

      // Приводим stake к числу
      if (req.body.stake) {
        req.body.stake = Number(req.body.stake);
      }

      // Приводим даты к объектам Date
      if (req.body.starts_at && typeof req.body.starts_at === "string") {
        req.body.starts_at = new Date(req.body.starts_at);
      }


      const duelData = insertDuelSchema.parse(req.body);
      console.log("Parsed duel data:", duelData);

      const newDuel = await storage.createDuel(duelData);
      console.log("New duel created:", newDuel);

      return res.status(201).json(newDuel);
    } catch (error) {
      console.error("Error creating duel:", error);
      handleError(res, error);
    }
  });

  // API для управления магазином

  // Получение эмодзи пользователя
  apiRouter.get("/users/:telegramId/emojis", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userEmojis = await storage.getUserEmojis(telegramId);
      return res.json(userEmojis);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение значков пользователя
  apiRouter.get("/users/:telegramId/badges", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userBadges = await storage.getUserBadges(telegramId);
      return res.json(userBadges);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение статуса полной версии игры
  apiRouter.get("/users/:telegramId/full-game-status", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const hasFullGame = await storage.hasUserPurchasedFullGame(telegramId);
      return res.json({ hasFullGame });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Покупка эмодзи
  apiRouter.post("/users/:telegramId/emojis", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { emojiId } = req.body;

      if (!emojiId) {
        return res.status(400).json({ message: "Требуется указать emojiId" });
      }

      // Получаем информацию о пользователе
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Получаем информацию о эмодзи
      const emoji = await storage.getEmojiById(emojiId);
      if (!emoji) {
        return res.status(404).json({ message: "Эмодзи не найден" });
      }

      // Проверяем, достаточно ли монет
      if (user.coins < emoji.price) {
        return res.status(400).json({
          message: `Недостаточно монет. Требуется: ${emoji.price}, доступно: ${user.coins}`,
        });
      }

      // Проверяем, не куплен ли уже эмодзи
      const alreadyOwns = await storage.doesUserOwnEmoji(telegramId, emojiId);
      if (alreadyOwns) {
        return res.status(400).json({ message: "Этот эмодзи уже куплен" });
      }

      // Вычитаем монеты у пользователя
      await storage.updateUser(telegramId, { coins: user.coins - emoji.price });

      // Добавляем эмодзи пользователю
      const userEmoji = await storage.addUserEmoji({
        userId: telegramId,
        emojiId: emojiId,
        is_active: false,
      });

      return res.status(201).json(userEmoji);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Покупка значка
  apiRouter.post("/users/:telegramId/badges", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { badgeId } = req.body;

      if (!badgeId) {
        return res.status(400).json({ message: "Требуется указать badgeId" });
      }

      // Получаем информацию о пользователе
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Получаем информацию о значке
      const badge = await storage.getBadgeById(badgeId);
      if (!badge) {
        return res.status(404).json({ message: "Значок не найден" });
      }

      // Проверяем, достаточно ли монет
      if (user.coins < badge.price) {
        return res.status(400).json({
          message: `Недостаточно монет. Требуется: ${badge.price}, доступно: ${user.coins}`,
        });
      }

      // Проверяем, не куплен ли уже значок
      const alreadyOwns = await storage.doesUserOwnBadge(telegramId, badgeId);
      if (alreadyOwns) {
        return res.status(400).json({ message: "Этот значок уже куплен" });
      }

      // Вычитаем монеты у пользователя
      await storage.updateUser(telegramId, { coins: user.coins - badge.price });

      // Добавляем значок пользователю
      const userBadge = await storage.addUserBadge({
        userId: telegramId,
        badgeId: badgeId,
        is_active: false,
      });

      return res.status(201).json(userBadge);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Покупка полной версии игры
  apiRouter.post("/users/:telegramId/purchase-full-game", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { amount, transaction_id } = req.body;

      if (!amount || !transaction_id) {
        return res
          .status(400)
          .json({ message: "Требуется указать amount и transaction_id" });
      }

      // Получаем информацию о пользователе
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Проверяем, достаточно ли рублей
      if (user.rubles < amount) {
        return res.status(400).json({
          message: `Недостаточно рублей. Требуется: ${amount}, доступно: ${user.rubles}`,
        });
      }

      // Проверяем, не куплена ли уже полная версия
      const alreadyOwns = await storage.hasUserPurchasedFullGame(telegramId);
      if (alreadyOwns) {
        return res
          .status(400)
          .json({ message: "Полная версия игры уже куплена" });
      }

      // Вычитаем рубли у пользователя
      await storage.updateUser(telegramId, { rubles: user.rubles - amount });

      // Записываем информацию о покупке
      const purchase = await storage.addFullGamePurchase({
        userId: telegramId,
        amount: amount,
        transaction_id: transaction_id,
      });

      return res.status(201).json(purchase);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Установка активного эмодзи
  apiRouter.patch(
    "/users/:telegramId/emojis/:emojiId/activate",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const emojiId = parseInt(req.params.emojiId);

        // Проверяем, куплен ли эмодзи
        const userEmoji = await storage.getUserEmoji(telegramId, emojiId);
        if (!userEmoji) {
          return res
            .status(404)
            .json({ message: "Эмодзи не найден у пользователя" });
        }

        // Сбрасываем активные эмодзи
        await storage.resetActiveEmojis(telegramId);

        // Устанавливаем новый активный эмодзи
        const updatedUserEmoji = await storage.updateUserEmoji(
          telegramId,
          emojiId,
          { is_active: true },
        );

        return res.json(updatedUserEmoji);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Установка активного значка
  apiRouter.patch(
    "/users/:telegramId/badges/:badgeId/activate",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const badgeId = parseInt(req.params.badgeId);

        // Проверяем, куплен ли значок
        const userBadge = await storage.getUserBadge(telegramId, badgeId);
        if (!userBadge) {
          return res
            .status(404)
            .json({ message: "Значок не найден у пользователя" });
        }

        // Сбрасываем активные значки
        await storage.resetActiveBadges(telegramId);

        // Устанавливаем новый активный значок
        const updatedUserBadge = await storage.updateUserBadge(
          telegramId,
          badgeId,
          { is_active: true },
        );

        return res.json(updatedUserBadge);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Обновление дуэли
  apiRouter.patch("/duels/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateSchema = insertDuelSchema.partial();
      const updates = updateSchema.parse(req.body);

      const updatedDuel = await storage.updateDuel(id, updates);

      if (!updatedDuel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      return res.json(updatedDuel);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Удаление дуэли (помечаем как удаленная)
  apiRouter.delete("/duels/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.body?.userId || (req.query.userId as string);

      if (!userId) {
        return res
          .status(400)
          .json({ message: "Требуется указать userId для удаления дуэли" });
      }

      // Получаем информацию о дуэли
      const duel = await storage.getDuelById(id);

      if (!duel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      // Проверяем, является ли пользователь создателем дуэли или администратором
      const admin = await storage.getAdminByTelegramId(userId);
      const isUserAdmin = Boolean(admin) || userId === "123456789" || userId === "1961549934";

      if (duel.challenger_id !== userId && !isUserAdmin) {
        return res.status(403).json({
          message: "Вы можете удалять только созданные вами дуэли (либо требуется статус администратора)",
        });
      }

      // Обновляем статус дуэли на 'deleted' вместо физического удаления
      await db.update(duels).set({ status: "deleted" }).where(eq(duels.id, id));

      // Обновляем кэш
      await queryClient.invalidateQueries({ queryKey: ["/api/duels/public"] });
      await queryClient.invalidateQueries({ queryKey: ["/api/duels/active"] });
      await queryClient.invalidateQueries({
        queryKey: ["/api/users", userId, "duels"],
      });
      await queryClient.invalidateQueries({
        queryKey: ["/api/users", userId, "duels", "active"],
      });

      return res.status(204).send();
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение активных дуэлей пользователя
  apiRouter.get("/users/:telegramId/duels/active", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const activeDuels = await storage.getActiveDuels(telegramId);
      return res.json(activeDuels);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение ожидающих дуэлей пользователя
  apiRouter.get("/users/:telegramId/duels/pending", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const pendingDuels = await storage.getPendingDuels(telegramId);
      return res.json(pendingDuels);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение завершенных дуэлей пользователя
  apiRouter.get("/users/:telegramId/duels/completed", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const completedDuels = await storage.getCompletedDuels(telegramId);
      const enriched = await enrichDuelsWithParticipants(completedDuels || []);
      return res.json(enriched);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Присоединение к дуэли
  apiRouter.post("/duels/:id/join", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { userId, team } = req.body;

      if (!userId) {
        return res.status(400).json({ message: "Требуется указать userId" });
      }

      // Получаем инфs�рмацию о дуэли для проверки
      const duel = await storage.getDuelById(id);

      if (!duel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      // Получаем информацию о пользователе для проверки баланса
      const user = await storage.getUserByTelegramId(userId);

      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Проверяем уровень пользователя
      if (user.level < duel.required_level) {
        return res.status(400).json({
          message: `Требуется уровень ${duel.required_level}, ваш уровень: ${user.level}`,
        });
      }

      // Проверяем, есть ли пользователь уже в списке участников
      if (duel.participants && duel.participants.includes(userId)) {
        return res
          .status(400)
          .json({ message: "Вы уже участвуете в этой дуэли" });
      }

      // Проверяем достаточно ли у пользователя монет для ставки
      if (duel.stake > 0) {
        if ((user.coins || 0) < duel.stake) {
          return res.status(400).json({
            message: `Недостаточно монет. Требуется: ${duel.stake}, ваш баланс: ${user.coins || 0}`,
          });
        }
      }

      const updatedDuel = await storage.joinDuel(id, userId, team);

      if (!updatedDuel) {
        return res
          .status(400)
          .json({ message: "Не удалось присоединиться к дуэли" });
      }

      return res.json(updatedDuel);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Выход из дуэли (с вычитанием ставки)
  apiRouter.post("/duels/:id/leave", async (req, res) => {
    try {
      console.log("Leaving duel, request body:", req.body);
      const id = parseInt(req.params.id);
      const { userId } = req.body;

      if (!userId) {
        return res.status(400).json({ message: "Требуется указать userId" });
      }

      // Получаем информацию о дуэли
      const duel = await storage.getDuelById(id);

      if (!duel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      // Проверяем, является ли пользователь участником дуэли
      const isParticipant =
        duel.participants &&
        Array.isArray(duel.participants) &&
        duel.participants.includes(userId);

      if (!isParticipant) {
        return res
          .status(400)
          .json({ message: "Вы не являетесь участником этой дуэли" });
      }

      // Проверяем, не является ли пользователь создателем дуэли
      if (duel.challenger_id === userId && duel.status !== "open") {
        return res
          .status(400)
          .json({ message: "Создатель не может покинуть начатую дуэль" });
      }

      // Получаем пользователя для вычитания монет
      const user = await storage.getUserByTelegramId(userId);

      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      // Если в дуэли есть ставка, вычитаем монеты у пользователя
      if (duel.stake > 0 && duel.status === "in_progress") {
        // Убедимся, что у пользователя достаточно монет (хотя они должны были быть удержаны при входе)
        if (user.coins < duel.stake) {
          return res.status(400).json({
            message: `Недостаточно монет. Требуется: ${duel.stake}, доступно: ${user.coins}`,
          });
        }

        // Вычитаем монеты как штраф за выход из дуэли
        await storage.updateUser(userId, { coins: user.coins - duel.stake });

        console.log(
          `Deducted ${duel.stake} coins from user ${userId} for leaving duel`,
        );
      }

      const updatedDuel = await storage.leaveDuel(id, userId);

      if (!updatedDuel) {
        return res.status(400).json({ message: "Не удалось выйти из дуэли" });
      }

      console.log("Successfully left duel:", updatedDuel);

      return res.json(updatedDuel);
    } catch (error) {
      console.error("Error leaving duel:", error);
      handleError(res, error);
    }
  });

  // Обновление прогресса в дуэли
  apiRouter.post("/duels/:id/progress", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { userId, progress } = req.body;

      if (!userId || progress === undefined) {
        return res
          .status(400)
          .json({ message: "Требуется указать userId и progress" });
      }

      const updatedDuel = await storage.updateDuelProgress(
        id,
        userId,
        progress,
      );

      if (!updatedDuel) {
        return res
          .status(400)
          .json({ message: "Не удалось обновить прогресс" });
      }

      return res.json(updatedDuel);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Завершение дуэли с проверкой условий для всех участников
  apiRouter.post("/duels/:id/complete", async (req, res) => {
    try {
      console.log("Completing duel, request body:", req.body);
      const id = parseInt(req.params.id);
      const { winnerId, winningTeam } = req.body;

      // Получаем информацию о дуэли
      const duel = await storage.getDuelById(id);

      if (!duel) {
        return res.status(404).json({ message: "Дуэль не найдена" });
      }

      if (duel.status !== "in_progress") {
        return res
          .status(400)
          .json({ message: "Можно завершить только дуэль в процессе" });
      }

      console.log("Completing duel:", duel);

      // Проверяем выполнение условий для всех участников
      let determinedWinnerId: string | undefined = winnerId;
      let determinedWinningTeam: string | undefined = winningTeam;

      // Если не указан победитель или выигравшая команда, определяем на основе прогресса
      if (!determinedWinnerId && !determinedWinningTeam) {
        if (duel.type === "individual") {
          // Для индивидуальных дуэлей определяем победителя по выполнению условия
          let maxProgress = -1;
          let maxProgressUserId: string | undefined;

          for (const userId of duel.participants || []) {
            // Получаем прогресс участника
            const progress = await getParticipantProgress(
              userId,
              duel.condition_type,
            );
            console.log(
              `User ${userId} progress for condition ${duel.condition_type}: ${progress}`,
            );

            if (progress >= duel.condition_value && progress > maxProgress) {
              maxProgress = progress;
              maxProgressUserId = userId;
            }
          }

          if (maxProgressUserId) {
            determinedWinnerId = maxProgressUserId;
            console.log(`Determined winner by progress: ${determinedWinnerId}`);
          }
        } else {
          // Для командных дуэлей определяем победившую команду
          const teamAProgress = await getTeamProgress(
            duel.team_a || [],
            duel.condition_type,
          );
          const teamBProgress = await getTeamProgress(
            duel.team_b || [],
            duel.condition_type,
          );

          console.log(
            `Team A progress: ${teamAProgress}, Team B progress: ${teamBProgress}`,
          );

          if (
            teamAProgress >= duel.condition_value &&
            teamAProgress > teamBProgress
          ) {
            determinedWinningTeam = "team_a";
          } else if (
            teamBProgress >= duel.condition_value &&
            teamBProgress > teamAProgress
          ) {
            determinedWinningTeam = "team_b";
          }

          console.log(`Determined winning team: ${determinedWinningTeam}`);
        }
      }

      const completedDuel = await storage.completeDuel(
        id,
        determinedWinnerId,
        determinedWinningTeam,
      );

      if (!completedDuel) {
        return res.status(400).json({ message: "Не удалось завершить дуэль" });
      }

      console.log("Duel completed successfully:", completedDuel);

      return res.json(completedDuel);
    } catch (error) {
      console.error("Error completing duel:", error);
      handleError(res, error);
    }
  });

  // Вспомогательная функция для получения прогресса участника дуэли по определенному условию
  async function getParticipantProgress(
    userId: string,
    conditionType: string,
  ): Promise<number> {
    try {
      switch (conditionType) {
        case "tasks": {
          // Подсчитываем количество завершенных задач за последние 7 дней
          const tasks = await pool.query(
            `
            SELECT COUNT(*) as completed_tasks 
            FROM tasks 
            WHERE user_id = $1 
              AND status = 'completed' 
              AND "completedAt" > NOW() - INTERVAL '7 days'
          `,
            [userId],
          );
          return parseInt(tasks.rows[0]?.completed_tasks || "0");
        }
        case "stars": {
          // Возвращаем количество звезд пользователя
          const user = await storage.getUserByTelegramId(userId);
          return user?.stars || 0;
        }
        case "days": {
          // Возвращаем текущую серию активных дней
          const user = await storage.getUserByTelegramId(userId);
          return user?.current_streak || 0;
        }
        default:
          return 0;
      }
    } catch (error) {
      console.error("Error getting participant progress:", error);
      return 0;
    }
  }

  // Вспомогательная функция для получения прогресса команды
  async function getTeamProgress(
    teamMembers: string[],
    conditionType: string,
  ): Promise<number> {
    try {
      // Для команды берем сумму или среднее значение прогресса всех участников
      if (!teamMembers.length) return 0;

      const teamProgress = await Promise.all(
        teamMembers.map((userId) =>
          getParticipantProgress(userId, conditionType),
        ),
      );

      // Возвращаем сумму прогресса всех участников команды
      return teamProgress.reduce((sum, progress) => sum + progress, 0);
    } catch (error) {
      console.error("Error getting team progress:", error);
      return 0;
    }
  }

  // Получение информации об участниках дуэли
  apiRouter.get("/duels/:id/participants", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const participants = await storage.getDuelParticipantDetails(id);
      return res.json(participants);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Rating Season routes
  apiRouter.get("/ratings/seasons", async (req, res) => {
    try {
      const seasons = await storage.getSeasons();
      return res.json(seasons);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/ratings/seasons/current", async (req, res) => {
    try {
      const currentSeason = await storage.getCurrentSeason();

      if (!currentSeason) {
        return res.status(404).json({ message: "Текущий сезон не найден" });
      }

      return res.json(currentSeason);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/ratings/seasons/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const season = await storage.getSeasonById(id);

      if (!season) {
        return res.status(404).json({ message: "Сезон не найден" });
      }

      return res.json(season);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/ratings/seasons", async (req, res) => {
    try {
      const seasonData = insertRatingSeasonSchema.parse(req.body);
      const newSeason = await storage.createSeason(seasonData);
      return res.status(201).json(newSeason);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.patch("/ratings/seasons/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const updateSchema = insertRatingSeasonSchema.partial();
      const updates = updateSchema.parse(req.body);

      const updatedSeason = await storage.updateSeason(id, updates);

      if (!updatedSeason) {
        return res.status(404).json({ message: "Сезон не найден" });
      }

      return res.json(updatedSeason);
    } catch (error) {
      handleError(res, error);
    }
  });

  // User Rating routes
  apiRouter.get("/users/:telegramId/ratings", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const seasonId = req.query.seasonId
        ? parseInt(req.query.seasonId as string)
        : undefined;

      const ratings = await storage.getUserRatings(telegramId, seasonId);
      return res.json(ratings);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/users/:telegramId/ratings/:seasonId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const seasonId = parseInt(req.params.seasonId);

      const rating = await storage.getUserRatingInSeason(telegramId, seasonId);

      if (!rating) {
        return res.status(404).json({ message: "Рейтинг не найден" });
      }

      return res.json(rating);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/ratings/users", async (req, res) => {
    try {
      console.log("Запрос топа рейтинга пользователей");
      const seasonId = req.query.seasonId
        ? parseInt(req.query.seasonId as string)
        : undefined;

      if (!seasonId) {
        const currentSeason = await storage.getCurrentSeason();
        if (!currentSeason) {
          return res.status(404).json({ message: "Текущий сезон не найден" });
        }

        console.log("Получаем рейтинги для текущего сезона:", currentSeason.id);
        const topRatings = await storage.getTopUserRatings(currentSeason.id);
        return res.json(topRatings);
      }

      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      console.log(`Получаем топ-${limit} рейтингов для сезона:`, seasonId);
      const topRatings = await storage.getTopUserRatings(seasonId, limit);
      return res.json(topRatings);
    } catch (error) {
      console.error("Ошибка при получении рейтингов пользователей:", error);
      handleError(res, error);
    }
  });

  // Получение рейтинга конкретного пользователя
  apiRouter.get("/ratings/users/:telegramId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      console.log("Запрос рейтинга пользователя:", telegramId);

      const seasonId = req.query.seasonId
        ? parseInt(req.query.seasonId as string)
        : undefined;

      // Если сезон не указан, используем текущий сезон
      if (!seasonId) {
        const currentSeason = await storage.getCurrentSeason();
        if (!currentSeason) {
          return res.status(404).json({ message: "Текущий сезон не найден" });
        }

        console.log("Получаем рейтинг в текущем сезоне:", currentSeason.id);
        const userRating = await storage.getUserRatingInSeason(
          telegramId,
          currentSeason.id,
        );

        if (!userRating) {
          return res.json({
            userId: telegramId,
            seasonId: currentSeason.id,
            points: 0,
            duel_wins: 0,
            duel_losses: 0,
            rank: null,
            notFound: true,
          });
        }

        return res.json(userRating);
      }

      console.log("Получаем рейтинг в указанном сезоне:", seasonId);
      const userRating = await storage.getUserRatingInSeason(
        telegramId,
        seasonId,
      );

      if (!userRating) {
        return res.json({
          userId: telegramId,
          seasonId: seasonId,
          points: 0,
          duel_wins: 0,
          duel_losses: 0,
          rank: null,
          notFound: true,
        });
      }

      return res.json(userRating);
    } catch (error) {
      console.error("Ошибка при получении рейтинга пользователя:", error);
      handleError(res, error);
    }
  });

  // Team Rating routes
  apiRouter.get("/ratings/teams", async (req, res) => {
    try {
      const seasonId = req.query.seasonId
        ? parseInt(req.query.seasonId as string)
        : undefined;

      if (!seasonId) {
        const currentSeason = await storage.getCurrentSeason();
        if (!currentSeason) {
          return res.status(404).json({ message: "Текущий сезон не найден" });
        }

        const topRatings = await storage.getTopTeamRatings(currentSeason.id);
        return res.json(topRatings);
      }

      const limit = req.query.limit ? parseInt(req.query.limit as string) : 30;
      const topRatings = await storage.getTopTeamRatings(seasonId, limit);

      // Добавляем флаг для команд текущего пользователя
      const userId = req.query.userId as string;
      if (userId) {
        const enhancedRatings = topRatings.map((rating) => ({
          ...rating,
          isMyTeam: rating.members.includes(userId),
        }));
        return res.json(enhancedRatings);
      }

      return res.json(topRatings);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/teams/:teamId/ratings", async (req, res) => {
    try {
      const teamId = req.params.teamId;
      const seasonId = req.query.seasonId
        ? parseInt(req.query.seasonId as string)
        : undefined;

      const ratings = await storage.getTeamRatings(teamId, seasonId);
      return res.json(ratings);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/teams/:teamId/ratings/:seasonId", async (req, res) => {
    try {
      const teamId = req.params.teamId;
      const seasonId = parseInt(req.params.seasonId);

      const rating = await storage.getTeamRatingInSeason(teamId, seasonId);

      if (!rating) {
        return res.status(404).json({ message: "Рейтинг команды не найден" });
      }

      return res.json(rating);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Recalculate ratings ranks
  apiRouter.post("/ratings/seasons/:seasonId/recalculate", async (req, res) => {
    try {
      const seasonId = parseInt(req.params.seasonId);

      // Перерасчет рангов пользователей
      await storage.recalculateUserRanks(seasonId);

      // Перерасчет рангов команд
      await storage.recalculateTeamRanks(seasonId);

      return res.json({
        success: true,
        message: "Ранги пользователей и команд успешно пересчитаны",
      });
    } catch (error) {
      handleError(res, error);
    }
  });

  // Wallpaper routes
  // Получение всех обоев
  apiRouter.get("/wallpapers", async (req, res) => {
    try {
      const wallpapers = [
        {
          id: 1,
          name: "Стандартные обои",
          description: "Классический светлый фон",
          image_url:
            "https://images.unsplash.com/photo-1557683311-eac922347aa1?w=800",
          required_level: 1,
          is_premium: false,
          price: 0,
        },
        {
          id: 2,
          name: "Градиент",
          description: "Красивый синий градиент",
          image_url:
            "https://images.unsplash.com/photo-1557682224-5b8590cd9ec5?w=800",
          required_level: 1,
          is_premium: false,
          price: 0,
        },
        {
          id: 3,
          name: "Премиум обои",
          description: "Эксклюзивный темный фон",
          image_url:
            "https://images.unsplash.com/photo-1557682250-33bd709cbe85?w=800",
          required_level: 2,
          is_premium: true,
          price: 100,
        },
        {
          id: 4,
          name: "Горный пейзаж",
          description: "Величественные горы на закате",
          image_url:
            "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=800",
          required_level: 3,
          is_premium: true,
          price: 150,
        },
        {
          id: 5,
          name: "Звездное небо",
          description: "Ночное небо, усыпанное звездами",
          image_url:
            "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800",
          required_level: 4,
          is_premium: true,
          price: 200,
        },
        {
          id: 6,
          name: "Морская волна",
          description: "Спокойные океанские волны",
          image_url:
            "https://images.unsplash.com/photo-1468581264429-2548ef9eb732?w=800",
          required_level: 2,
          is_premium: false,
          price: 50,
        },
      ];
      return res.json(wallpapers);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение доступных обоев по уровню пользователя
  apiRouter.get("/wallpapers/level/:level", async (req, res) => {
    try {
      const level = parseInt(req.params.level);
      const wallpapers = await storage.getWallpapersByLevel(level);
      return res.json(wallpapers);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение обоев по ID
  apiRouter.get("/wallpapers/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const wallpaper = await storage.getWallpaperById(id);

      if (!wallpaper) {
        return res.status(404).json({ message: "Обои не найдены" });
      }

      return res.json(wallpaper);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Создание новых обоев
  apiRouter.post("/wallpapers", async (req, res) => {
    try {
      const wallpaperData = insertWallpaperSchema.parse(req.body);
      const newWallpaper = await storage.createWallpaper(wallpaperData);
      return res.status(201).json(newWallpaper);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Получение обоев пользователя
  apiRouter.get("/users/:telegramId/wallpapers", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userWallpapers = await storage.getUserWallpapers(telegramId);
      return res.json(userWallpapers);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Покупка обоев пользователем
  apiRouter.post(
    "/users/:telegramId/wallpapers/:wallpaperId/purchase",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const wallpaperId = parseInt(req.params.wallpaperId);

        const purchasedWallpaper = await storage.purchaseWallpaper(
          telegramId,
          wallpaperId,
        );
        return res.status(201).json(purchasedWallpaper);
      } catch (error) {
        if (error instanceof Error) {
          return res.status(400).json({ message: error.message });
        }
        handleError(res, error);
      }
    },
  );

  // Установка активных обоев для пользователя
  apiRouter.post(
    "/users/:telegramId/wallpapers/:wallpaperId/activate",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const wallpaperId = parseInt(req.params.wallpaperId);

        const activeWallpaper = await storage.setActiveWallpaper(
          telegramId,
          wallpaperId,
        );
        return res.json(activeWallpaper);
      } catch (error) {
        if (error instanceof Error) {
          return res.status(400).json({ message: error.message });
        }
        handleError(res, error);
      }
    },
  );

  // Активация функции пользовательских обоев
  apiRouter.post(
    "/users/:telegramId/custom-wallpaper/enable",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;

        const user = await storage.enableCustomWallpaper(telegramId);
        return res.json(user);
      } catch (error) {
        if (error instanceof Error) {
          return res.status(400).json({ message: error.message });
        }
        handleError(res, error);
      }
    },
  );

  // Установка пользовательских обоев
  apiRouter.post("/users/:telegramId/custom-wallpaper", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { image_url } = req.body;

      if (!image_url) {
        return res.status(400).json({ message: "Требуется указать image_url" });
      }

      const user = await storage.setCustomWallpaper(telegramId, image_url);
      return res.json(user);
    } catch (error) {
      if (error instanceof Error) {
        return res.status(400).json({ message: error.message });
      }
      handleError(res, error);
    }
  });

  // Shop routes - Emojis
  apiRouter.get("/shop/emojis", async (req, res) => {
    try {
      const emojis = await storage.getEmojis();
      return res.json(emojis);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/users/:telegramId/emojis", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userEmojis = await storage.getUserEmojis(telegramId);
      return res.json(userEmojis);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/users/:telegramId/emojis/:emojiId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const emojiId = parseInt(req.params.emojiId);

      // Проверяем, существует ли пользователь
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Проверяем, существует ли эмодзи
      const emoji = await storage.getEmojiById(emojiId);
      if (!emoji) {
        return res.status(404).json({ message: "Emoji not found" });
      }

      // Проверяем, есть ли у пользователя уже этот эмодзи
      const alreadyOwns = await storage.doesUserOwnEmoji(telegramId, emojiId);
      if (alreadyOwns) {
        return res
          .status(409)
          .json({ message: "User already owns this emoji" });
      }

      // Проверяем, достаточно ли у пользователя монет
      if (user.coins < emoji.price) {
        return res.status(400).json({ message: "Not enough coins" });
      }

      // Покупаем эмодзи
      const newUserEmoji = await storage.addUserEmoji({
        userId: telegramId,
        emojiId: emojiId,
        purchased_at: new Date(),
        is_active: false,
      });

      // Списываем монеты с пользователя
      await storage.updateUser(telegramId, {
        coins: user.coins - emoji.price,
      });

      // Добавляем активность о покупке
      await storage.createActivity({
        userId: telegramId,
        type: "shop_purchase",
        description: `Покупка эмодзи: ${emoji.name}`,
        pointsEarned: 0,
        coinsEarned: -emoji.price,
      });

      return res.status(201).json(newUserEmoji);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post(
    "/users/:telegramId/emojis/:emojiId/activate",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const emojiId = parseInt(req.params.emojiId);

        // Проверяем, владеет ли пользователь этим эмодзи
        const userEmoji = await storage.getUserEmoji(telegramId, emojiId);
        if (!userEmoji) {
          return res
            .status(404)
            .json({ message: "User does not own this emoji" });
        }

        // Сначала сбрасываем все активные эмодзи пользователя
        await storage.resetActiveEmojis(telegramId);

        // Активируем выбранный эмодзи
        const updatedUserEmoji = await storage.updateUserEmoji(
          telegramId,
          emojiId,
          {
            is_active: true,
          },
        );

        return res.json(updatedUserEmoji);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Shop routes - Badges
  apiRouter.get("/shop/badges", async (req, res) => {
    try {
      const badges = await storage.getBadges();
      return res.json(badges);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.get("/users/:telegramId/badges", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const userBadges = await storage.getUserBadges(telegramId);
      return res.json(userBadges);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/users/:telegramId/badges/:badgeId", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const badgeId = parseInt(req.params.badgeId);

      // Проверяем, существует ли пользователь
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Проверяем, существует ли значок
      const badge = await storage.getBadgeById(badgeId);
      if (!badge) {
        return res.status(404).json({ message: "Badge not found" });
      }

      // Проверяем, есть ли у пользователя уже этот значок
      const alreadyOwns = await storage.doesUserOwnBadge(telegramId, badgeId);
      if (alreadyOwns) {
        return res
          .status(409)
          .json({ message: "User already owns this badge" });
      }

      // Проверяем, достаточно ли у пользователя монет
      if (user.coins < badge.price) {
        return res.status(400).json({ message: "Not enough coins" });
      }

      // Покупаем значок
      const newUserBadge = await storage.addUserBadge({
        userId: telegramId,
        badgeId: badgeId,
        purchased_at: new Date(),
        is_active: false,
      });

      // Списываем монеты с пользователя
      await storage.updateUser(telegramId, {
        coins: user.coins - badge.price,
      });

      // Добавляем активность о покупке
      await storage.createActivity({
        userId: telegramId,
        type: "shop_purchase",
        description: `Покупка значка: ${badge.name}`,
        pointsEarned: 0,
        coinsEarned: -badge.price,
      });

      return res.status(201).json(newUserBadge);
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post(
    "/users/:telegramId/badges/:badgeId/activate",
    async (req, res) => {
      try {
        const telegramId = req.params.telegramId;
        const badgeId = parseInt(req.params.badgeId);

        // Проверяем, владеет ли пользователь этим значком
        const userBadge = await storage.getUserBadge(telegramId, badgeId);
        if (!userBadge) {
          return res
            .status(404)
            .json({ message: "User does not own this badge" });
        }

        // Сначала сбрасываем все активные значки пользователя
        await storage.resetActiveBadges(telegramId);

        // Активируем выбранный значок
        const updatedUserBadge = await storage.updateUserBadge(
          telegramId,
          badgeId,
          {
            is_active: true,
          },
        );

        return res.json(updatedUserBadge);
      } catch (error) {
        handleError(res, error);
      }
    },
  );

  // Shop routes - Full Game
  apiRouter.get("/users/:telegramId/full-game", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const hasFullGame = await storage.hasUserPurchasedFullGame(telegramId);
      return res.json({ hasFullGame });
    } catch (error) {
      handleError(res, error);
    }
  });

  apiRouter.post("/users/:telegramId/full-game", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { transactionId } = req.body;

      if (!transactionId) {
        return res.status(400).json({ message: "Transaction ID is required" });
      }

      // Проверяем, существует ли пользователь
      const user = await storage.getUserByTelegramId(telegramId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // Проверяем, не куплена ли уже полная версия
      const alreadyPurchased =
        await storage.hasUserPurchasedFullGame(telegramId);
      if (alreadyPurchased) {
        return res
          .status(409)
          .json({ message: "User already purchased the full game" });
      }

      // Регистрируем покупку полной версии
      const fullGamePurchase = await storage.addFullGamePurchase({
        userId: telegramId,
        amount: 10000, // 10000 руб
        transaction_id: transactionId,
        purchased_at: new Date(),
      });

      // Добавляем активность о покупке
      await storage.createActivity({
        userId: telegramId,
        type: "full_game_purchase",
        description: "Покупка полной версии игры",
        pointsEarned: 100,
        coinsEarned: 500, // Изменено с 100 на 500 монет, как обещано в интерфейсе
      });

      return res.status(201).json(fullGamePurchase);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Маршруты для кошелька (Wallet)

  // Получение истории транзакций кошелька пользователя
  apiRouter.get("/users/:telegramId/transactions", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const limit = req.query.limit
        ? parseInt(req.query.limit as string)
        : undefined;

      const transactions = await storage.getUserWalletTransactions(
        telegramId,
        limit,
      );
      return res.json(transactions);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Пополнение баланса кошелька
  apiRouter.post("/users/:telegramId/wallet/deposit", async (req, res) => {
    try {
      const telegramId = req.params.telegramId;
      const { amount, description, transaction_id } = req.body;

      if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
        return res
          .status(400)
          .json({ message: "Требуется указать корректную сумму пополнения" });
      }

      const transaction = await storage.depositToWallet(
        telegramId,
        Number(amount),
        description,
        transaction_id,
      );

      return res.status(201).json(transaction);
    } catch (error) {
      handleError(res, error);
    }
  });

  // Маршруты для вывода средств
  apiRouter.get("/withdrawals/:userId", async (req, res) => {
    try {
      const userId = req.params.userId;
      
      // Получаем все заявки на вывод средств для пользователя
      const withdrawals = await storage.getUserWithdrawals(userId);
      
      res.json(withdrawals);
    } catch (error) {
      handleError(res, error);
    }
  });
  
  apiRouter.post("/withdrawals", async (req, res) => {
    try {
      const { userId, amount, cardNumber, cardHolder } = req.body;
      
      if (!userId || !amount || !cardNumber || !cardHolder) {
        return res.status(400).json({ message: "Не все обязательные поля заполнены" });
      }
      
      // Проверяем, есть ли у пользователя достаточно средств
      const user = await storage.getUserByTelegramId(userId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }
      
      const rubles = user.rubles || 0;
      if (rubles < amount) {
        return res.status(400).json({ message: "Недостаточно средств для вывода" });
      }
      
      // Создаем заявку на вывод средств
      const withdrawal = await storage.createWithdrawal({
        userId,
        amount,
        card_number: cardNumber,
        card_holder: cardHolder,
        status: "pending"
      });
      
      // Уменьшаем баланс пользователя
      await storage.updateUser(userId, {
        rubles: rubles - amount
      });
      
      // Создаем запись об операции в кошельке
      await storage.createWalletTransaction({
        userId,
        type: "withdrawal",
        amount: -amount,
        status: "pending",
        description: `Вывод средств на карту ${cardNumber.slice(-4)}`
      });
      
      res.status(201).json(withdrawal);
    } catch (error) {
      handleError(res, error);
    }
  });
  
  // Маршрут для администраторов - изменение статуса заявки на вывод средств
  apiRouter.patch("/withdrawals/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { status, comment } = req.body;
      
      if (!status || !["pending", "completed", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Некорректный статус" });
      }
      
      // Получаем текущую заявку
      const withdrawal = await storage.getWithdrawalById(id);
      if (!withdrawal) {
        return res.status(404).json({ message: "Заявка не найдена" });
      }
      
      // Обновляем статус заявки
      const updatedWithdrawal = await storage.updateWithdrawal(id, {
        status,
        comment: comment || withdrawal.comment
      });
      
      // Если заявка отклонена, возвращаем средства пользователю
      if (status === "rejected") {
        const user = await storage.getUserByTelegramId(withdrawal.userId);
        if (user) {
          // Возвращаем средства пользователю
          await storage.updateUser(withdrawal.userId, {
            rubles: (user.rubles || 0) + withdrawal.amount
          });
          
          // Обновляем транзакцию в кошельке
          await storage.updateWalletTransactionByType(
            withdrawal.userId,
            "withdrawal",
            withdrawal.amount,
            "rejected",
            `Отклонен вывод средств: ${comment || "Причина не указана"}`
          );
        }
      } else if (status === "completed") {
        // Если заявка выполнена, обновляем транзакцию в кошельке
        await storage.updateWalletTransactionByType(
          withdrawal.userId,
          "withdrawal",
          withdrawal.amount,
          "completed"
        );
      }
      
      res.json(updatedWithdrawal);
    } catch (error) {
      handleError(res, error);
    }
  });

  // ==================== МАРШРУТЫ ОПЛАТЫ И ROBOKASSA ====================

  // Создание платежа для покупки полной версии игры (10 000 руб.)
  const handleCreateFullGamePayment = async (req: Request, res: Response) => {
    try {
      const { userId, metadata = {}, order_id } = req.body;

      if (!userId) {
        return res
          .status(400)
          .json({ success: false, message: "Требуется указать ID пользователя" });
      }

      // Проверяем, не приобрел ли пользователь уже полную версию
      const hasFullGame = await storage.hasUserPurchasedFullGame(String(userId));
      if (hasFullGame) {
        return res
          .status(409)
          .json({ success: false, message: "Вы уже приобрели полную версию игры" });
      }

      // Подготавливаем метаданные с учетом переданных пользователем
      const paymentMetadata: Record<string, string> = {
        ...(typeof metadata === "object" && metadata !== null ? metadata : {}),
        userId: String(userId),
        type: "full_game",
      };

      if (order_id) {
        paymentMetadata.order_id = String(order_id);
      }

      // Создаем платеж в Robokassa для покупки полной версии игры
      const paymentData = await robokassa.createPayment({
        amount: 10000,
        currency: "RUB",
        description: "Покупка полной версии игры",
        metadata: paymentMetadata,
        return_url: `${req.protocol}://${req.get("host")}/result`,
      });

      console.log("Created Robokassa payment for full game:", paymentData);

      if (!paymentData || !paymentData.success) {
        return res.status(500).json({
          success: false,
          message: paymentData?.message || "Ошибка создания платежа в платежной системе",
        });
      }

      const confUrl = paymentData.confirmation?.confirmation_url || "";
      const invId = paymentData.paymentDetails?.invId || "";

      return res.json({
        success: true,
        paymentId: invId,
        confirmationUrl: confUrl,
        confirmation_url: confUrl,
      });
    } catch (error) {
      console.error("Error creating Robokassa payment for full game:", error);
      return res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Ошибка создания платежа",
      });
    }
  };

  apiRouter.post("/create-fullgame-payment", handleCreateFullGamePayment);
  apiRouter.post("/payments/create-fullgame-payment", handleCreateFullGamePayment);
  app.post("/api/create-fullgame-payment", handleCreateFullGamePayment);
  app.post("/api/payments/create-fullgame-payment", handleCreateFullGamePayment);

  // Создание платежа для пополнения баланса
  const handleCreatePayment = async (req: Request, res: Response) => {
    try {
      const { amount, userId, description, metadata = {} } = req.body;

      if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
        return res
          .status(400)
          .json({ success: false, message: "Требуется указать корректную сумму платежа" });
      }

      if (!userId) {
        return res
          .status(400)
          .json({ success: false, message: "Требуется указать ID пользователя" });
      }

      const paymentMetadata: Record<string, string> = {
        ...(typeof metadata === "object" && metadata !== null ? metadata : {}),
        userId: String(userId),
        type: "deposit",
      };

      if (req.body.order_id) {
        paymentMetadata.order_id = String(req.body.order_id);
      }

      const paymentData = await robokassa.createPayment({
        amount: Number(amount),
        description: description || `Пополнение кошелька на сумму ${amount} руб.`,
        metadata: paymentMetadata,
        return_url: `${req.protocol}://${req.get("host")}`,
      });

      if (!paymentData || !paymentData.success) {
        return res.status(500).json({
          success: false,
          message: paymentData?.message || "Ошибка создания платежа",
        });
      }

      const confUrl = paymentData.confirmation?.confirmation_url || "";
      const invId = paymentData.paymentDetails?.invId || "";

      return res.json({
        success: true,
        paymentId: invId,
        confirmationUrl: confUrl,
        confirmation_url: confUrl,
      });
    } catch (error) {
      console.error("Error creating payment:", error);
      return res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Ошибка создания платежа",
      });
    }
  };

  apiRouter.post("/create-payment", handleCreatePayment);
  apiRouter.post("/payments/create-payment", handleCreatePayment);
  app.post("/api/create-payment", handleCreatePayment);
  app.post("/api/payments/create-payment", handleCreatePayment);

  // Обработка Result URL от Robokassa
  const handlePaymentResult = async (req: Request, res: Response) => {
    try {
      const { OutSum, InvId, SignatureValue, ...otherParams } = req.body;
      console.log("Получен результат от Robokassa:", req.body);

      if (!robokassa.verifyNotificationSignature(req.body)) {
        console.error("Invalid signature in Robokassa result");
        return res.status(400).send("bad signature");
      }

      const metadata = robokassa.convertShpParamsToMetadata(otherParams);
      const { userId, type } = metadata;

      if (!userId || !type) {
        console.error("Missing userId or type in payment metadata");
        return res.status(400).send("missing metadata");
      }

      if (type === "full_game") {
        const user = await storage.getUserByTelegramId(userId);
        if (!user) {
          console.error(`User ${userId} not found for full game purchase`);
          return res.status(404).send("user not found");
        }

        await storage.updateUser(userId, {
          allLevelsUnlocked: true,
          coins: (user.coins || 0) + 1000,
        });

        await storage.addFullGamePurchase({
          userId: userId,
          amount: Math.round(parseFloat(OutSum) || 10000),
          transaction_id: String(InvId),
          purchased_at: new Date(),
        });

        await storage.createActivity({
          userId: userId,
          type: "full_game_purchase",
          description: "Покупка полной версии игры",
          pointsEarned: 100,
          coinsEarned: 1000,
        });
      } else if (type === "deposit") {
        const user = await storage.getUserByTelegramId(userId);
        if (user) {
          await storage.updateUser(userId, {
            rubles: (user.rubles || 0) + parseFloat(OutSum),
          });
          await storage.createActivity({
            userId: userId,
            type: "deposit",
            description: `Пополнение баланса на ${OutSum} руб.`,
            pointsEarned: 0,
            coinsEarned: 0,
          });
        }
      }

      return res.send("OK" + InvId);
    } catch (error) {
      console.error("Error processing Robokassa result:", error);
      return res.status(500).send("error");
    }
  };

  apiRouter.post("/payments/result", handlePaymentResult);
  app.post("/api/payments/result", handlePaymentResult);
  app.post("/payments/result", handlePaymentResult);

  // Редиректы после платежа
  const handlePaymentSuccess = async (_req: Request, res: Response) => {
    return res.redirect("/?payment=success");
  };
  apiRouter.get("/payments/success", handlePaymentSuccess);
  app.get("/api/payments/success", handlePaymentSuccess);
  app.get("/payments/success", handlePaymentSuccess);

  const handlePaymentFail = async (_req: Request, res: Response) => {
    return res.redirect("/?payment=fail");
  };
  apiRouter.get("/payments/fail", handlePaymentFail);
  app.get("/api/payments/fail", handlePaymentFail);
  app.get("/payments/fail", handlePaymentFail);

  // =====================================================================
  // Запрос реквизитов / ручной оплаты
  const handleManualPaymentRequest = async (req: Request, res: Response) => {
    try {
      const { userId, amount = 10000, tariff = "full_game" } = req.body;
      if (!userId) {
        return res.status(400).json({ success: false, message: "userId is required" });
      }

      const user = await storage.getUserByTelegramId(String(userId));
      const username = user?.username ? `@${user.username}` : (user?.nickname || `ID: ${userId}`);

      // 1. Создаем запись в manual_payments
      let paymentId: number | null = null;
      try {
        const insertRes: any = await db.execute(sql`
          INSERT INTO manual_payments (user_id, amount, type, status, tariff)
          VALUES (${String(userId)}, ${Number(amount)}, 'full_game', 'pending', ${String(tariff)})
          RETURNING id;
        `);
        paymentId = insertRes?.rows?.[0]?.id || insertRes?.[0]?.id;
      } catch (dbErr) {
        console.error("Ошибка сохранения в manual_payments:", dbErr);
      }

      // 2. Оповещаем администраторов в Telegram
      const adminChatId = process.env.ADMIN_CHAT_ID || "7058187955";
      const adminMsg = `💳 <b>Запрос реквизитов на оплату полной версии игры!</b>\n\n` +
        `👤 Пользователь: ${username} (<code>${userId}</code>)\n` +
        `💰 Сумма: ${amount} ₽\n` +
        `🔖 Заявка #${paymentId || 'новая'}\n\n` +
        `Для подтверждения оплаты в боте: <code>/approve_${paymentId || userId}</code>`;

      try {
        await adminNotificationService.sendNotification([adminChatId, "383243478"], adminMsg);
      } catch (notifErr) {
        console.error("Ошибка уведомления админа:", notifErr);
      }

      const adminUsername = process.env.ADMIN_TELEGRAM_USERNAME || "Olegkabakov";

      return res.json({
        success: true,
        paymentId,
        adminUsername,
        message: "Заявка на оплату зарегистрирована"
      });
    } catch (error) {
      console.error("Error in manual-request:", error);
      return res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Internal error"
      });
    }
  };

  apiRouter.post("/payments/manual-request", handleManualPaymentRequest);
  app.post("/api/payments/manual-request", handleManualPaymentRequest);

  // Конфигурация для фронтенда (юзернейм администратора для связи)
  const handleGetConfig = (_req: Request, res: Response) => {
    return res.json({
      adminUsername: process.env.ADMIN_TELEGRAM_USERNAME || "Olegkabakov",
      botUsername: "bogdistsipliny_bot"
    });
  };
  apiRouter.get("/config", handleGetConfig);
  app.get("/api/config", handleGetConfig);

  // Дублирующий эндпоинт ручной выдачи полного доступа на apiRouter
  apiRouter.post("/admin/users/:userId/grant-full-access", async (req: Request, res: Response) => {
    try {
      const userId = String(req.params.userId).trim();
      const [user] = await db.select().from(users).where(eq(users.telegram_id, userId)).limit(1);
      if (!user) {
        return res.status(404).json({ success: false, message: "Пользователь не найден" });
      }

      const newLevel = user.level <= 1 ? 2 : user.level;

      await db.execute(sql`
        UPDATE users 
        SET "allLevelsUnlocked" = true,
            "hasFullAccess" = true,
            "isFullGamePaid" = true,
            is_vip = true,
            first_level_demo_days = 999,
            level = ${newLevel}
        WHERE telegram_id = ${userId};
      `);

      try {
        const txId = `manual_admin_${Date.now()}`;
        const startDate = new Date();
        const expDate = new Date();
        expDate.setFullYear(expDate.getFullYear() + 10);
        await db.execute(sql`
          INSERT INTO full_game_purchases ("userId", amount, transaction_id, purchased_at, start_at, end_at)
          VALUES (${userId}, 10000, ${txId}, ${startDate}, ${startDate}, ${expDate});
        `);
      } catch (e) {}

      try {
        await db.execute(sql`
          UPDATE manual_payments 
          SET status = 'completed' 
          WHERE user_id = ${userId} AND status = 'pending';
        `);
      } catch (e) {}

      try {
        await notificationService.sendNotification(
          userId,
          "🎉 <b>Поздравляем! Оплата подтверждена.</b>\n\nАдминистратор активировал вам полную версию игры! Все уровни разблокированы. Приятной игры в «Бог Дисциплины»!"
        );
      } catch (e) {}

      return res.json({
        success: true,
        message: `Полный доступ успешно выдан пользователю ${user.nickname || user.username || userId}`,
        user: { userId, allLevelsUnlocked: true, level: newLevel }
      });
    } catch (e) {
      return res.status(500).json({ success: false, message: (e as any)?.message });
    }
  });

  // =====================================================================

  // Register the API router with prefix
  // Mount admin routes
  app.use("/api/admin", adminRouter);
  
  // Apply api routes
  app.use("/api", apiRouter);

  // NOTE: Old YooKassa handler, replaced with Robokassa
  // Left for reference for now
  /*
  app.post("/yookassa", async (req, res) => {
    try {
      console.log(
        "Получен запрос от ЮКассы на /yookassa:",
        JSON.stringify(req.body),
      );

      // Проверяем, что запрос содержит необходимые данные
      const yookassaEvent = req.body;
      if (!yookassaEvent || !yookassaEvent.status) {
        console.error("Получен некорректный запрос от ЮКассы:", yookassaEvent);
        return res.status(400).json({ error: "Некорректный формат данных" });
      }

      // Получаем данные о платеже
      const status = yookassaEvent.status;
      const amount = yookassaEvent.amount?.value || 0;
      const userId =
        yookassaEvent.metadata?.userId || yookassaEvent.metadata?.user_id;
      const description = yookassaEvent.description || "";

      if (!userId) {
        console.error(
          "В запросе от ЮКассы отсутствует ID пользователя:",
          yookassaEvent,
        );
        return res.status(400).json({ error: "Отсутствует ID пользователя" });
      }

      console.log(
        `ЮКасса платеж: статус=${status}, сумма=${amount}, пользователь=${userId}, описание=${description}`,
      );
      
      // NOTE: Old YooKassa payment processing code removed
      // We now use Robokassa for all payment processing
  });
  */

  const httpServer = createServer(app);

  // Настройка веб-сокетов для обновления данных в реальном времени
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  // Подключения пользователей по telegramId
  const connections = new Map<string, WebSocket[]>();

  wss.on("connection", (ws: WebSocket) => {
    // Идентификатор подключения не установлен до получения сообщения
    let clientId: string | null = null;

    ws.on("message", (message: any) => {
      try {
        const data = JSON.parse(message.toString());

        // Обработка идентификации пользователя
        if (data.type === "identify" && data.telegramId) {
          clientId = data.telegramId;

          if (clientId) {
            // Сохраняем подключение пользователя
            if (!connections.has(clientId)) {
              connections.set(clientId, []);
            }
            const userConnections = connections.get(clientId);
            if (userConnections) {
              userConnections.push(ws);
            }
          }

          // Подтверждаем успешное подключение
          ws.send(
            JSON.stringify({
              type: "connection_successful",
              message: "Подключено к серверу",
            }),
          );
        }
      } catch (err) {
        console.error("Ошибка при обработке сообщения WebSocket:", err);
      }
    });

    // Обработка закрытия подключения
    ws.on("close", () => {
      if (clientId) {
        // Удаляем подключение из списка подключений пользователя
        const userConnections = connections.get(clientId) || [];
        const index = userConnections.indexOf(ws);
        if (index !== -1) {
          userConnections.splice(index, 1);
        }

        // Если у пользователя больше нет подключений, удаляем запись
        if (userConnections.length === 0) {
          connections.delete(clientId);
        }
      }
    });
  });

  // Создаем функцию для отправки уведомлений пользователям
  const notifyUser = (telegramId: string, data: any) => {
    const userConnections = connections.get(telegramId) || [];
    userConnections.forEach((ws) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(data));
      }
    });
  };
  
  // Маршруты для вывода средств
  
  // Получение истории запросов на вывод средств пользователя
  apiRouter.get("/withdrawals/:userId", async (req, res) => {
    try {
      const userId = req.params.userId;
      
      const withdrawals = await storage.getUserWithdrawals(userId);
      
      return res.json(withdrawals);
    } catch (error) {
      handleError(res, error);
    }
  });
  
  // Создание нового запроса на вывод средств
  apiRouter.post("/withdrawals", async (req, res) => {
    try {
      // Валидация данных запроса
      const withdrawalData = insertWithdrawalSchema.parse(req.body);
      
      // Проверяем, что сумма больше 5000 и кратна 1000
      if (withdrawalData.amount < 5000 || withdrawalData.amount % 1000 !== 0) {
        return res.status(400).json({ 
          message: "Сумма вывода должна быть не менее 5000 рублей и кратна 1000 рублей" 
        });
      }
      
      // Получаем пользователя для проверки баланса
      const user = await storage.getUserByTelegramId(withdrawalData.userId);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }
      
      // Проверяем достаточно ли средств
      if (!user.rubles || user.rubles < withdrawalData.amount) {
        return res.status(400).json({ 
          message: "Недостаточно средств на счете" 
        });
      }
      
      // Создаем запрос на вывод
      const withdrawal = await storage.createWithdrawalRequest(withdrawalData);
      
      return res.status(201).json(withdrawal);
    } catch (error) {
      handleError(res, error);
    }
  });
  
  // Админский маршрут для обновления статуса запроса на вывод
  apiRouter.patch("/admin/withdrawals/:id", async (req, res) => {
    try {
      const withdrawalId = parseInt(req.params.id);
      const { status, comment } = req.body;
      
      if (!status || !["pending", "completed", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Некорректный статус" });
      }
      
      const updatedWithdrawal = await storage.updateWithdrawalStatus(withdrawalId, status, comment);
      
      if (!updatedWithdrawal) {
        return res.status(404).json({ message: "Запрос на вывод не найден" });
      }
      
      return res.json(updatedWithdrawal);
    } catch (error) {
      handleError(res, error);
    }
  });

  
  app.get("/start", (req, res) => {
    res.sendFile("/app/dist/public/landing.html");
  });

  return httpServer;
}
