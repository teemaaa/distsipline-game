import { db } from "../db";
import { eq, and, not } from "drizzle-orm";
import { users, tasks, user_game_progress, activities } from "@shared/schema";
import { storage } from "../storage";
import notificationService from "../telegram/notifications";

/**
 * Проверка выполнения нормы задач за вчерашний день и механика спасения стрика
 */
export async function checkAndResetUserStreak(telegramId: string): Promise<{ wasReset: boolean; pendingRescue?: boolean; user?: any }> {
  try {
    const user = await storage.getUserByTelegramId(telegramId);
    if (!user || user.level === 0) {
      return { wasReset: false, user };
    }

    const currentLevel = user.level;
    const gameLevel = await storage.getGameLevelByLevel(currentLevel);
    const tasksRequiredPerDay = gameLevel?.tasks_per_day || currentLevel || 1;

    const userOffset = user.timezone_offset ?? -180; // смещение в минутах (МСК = -180)
    const now = new Date();
    const userLocalNow = new Date(now.getTime() - userOffset * 60 * 1000);
    const todayStr = userLocalNow.toISOString().slice(0, 10);

    const userLocalYesterday = new Date(userLocalNow.getTime() - 24 * 60 * 60 * 1000);
    const yesterdayStr = userLocalYesterday.toISOString().slice(0, 10);

    // Получаем текущий прогресс уровня
    const [progress] = await db
      .select()
      .from(user_game_progress)
      .where(
        and(
          eq(user_game_progress.userId, telegramId),
          eq(user_game_progress.levelId, currentLevel)
        )
      )
      .limit(1);

    const currentProgressDays = progress?.progress_days ?? user.days_completed ?? 0;
    const isAlreadyDayOne = currentProgressDays <= 1 && (user.days_completed ?? 0) <= 1;

    const levelStartDate = progress?.levelStartDate ? new Date(progress.levelStartDate) : null;
    if (levelStartDate) {
      const levelStartLocal = new Date(levelStartDate.getTime() - userOffset * 60 * 1000);
      const levelStartStr = levelStartLocal.toISOString().slice(0, 10);
      // Если уровень начат только сегодня, вчера не входит в текущий уровень
      if (levelStartStr > yesterdayStr) {
        return { wasReset: false, user };
      }
    }

    // Проверяем, была ли вчера применена защита от сброса (saved_day)
    const savedDay = progress?.saved_day ? new Date(progress.saved_day) : null;
    if (savedDay) {
      const savedDayLocal = new Date(savedDay.getTime() - userOffset * 60 * 1000);
      const savedDayStr = savedDayLocal.toISOString().slice(0, 10);
      if (savedDayStr >= yesterdayStr) {
        return { wasReset: false, user };
      }
    }

    // Получаем все задачи пользователя
    const allUserTasks = await db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.userId, telegramId),
          not(eq(tasks.status, "cancelled"))
        )
      );

    // Переводим незакрытые задачи за вчера и ранее в статус "overdue"
    for (const t of allUserTasks) {
      if (t.status === "pending" && t.deadline) {
        const tDeadlineLocal = new Date(new Date(t.deadline).getTime() - userOffset * 60 * 1000);
        if (tDeadlineLocal.toISOString().slice(0, 10) <= yesterdayStr) {
          await db.update(tasks).set({ status: "overdue" }).where(eq(tasks.id, t.id));
        }
      }
    }

    // Считаем выполненные задачи за вчерашнюю дату
    const completedYesterday = allUserTasks.filter(t => {
      if (t.status !== "completed") return false;
      let onYesterday = false;
      if (t.deadline) {
        const tDeadlineLocal = new Date(new Date(t.deadline).getTime() - userOffset * 60 * 1000);
        if (tDeadlineLocal.toISOString().slice(0, 10) === yesterdayStr) onYesterday = true;
      }
      if (!onYesterday && t.completedAt) {
        const tCompletedLocal = new Date(new Date(t.completedAt).getTime() - userOffset * 60 * 1000);
        if (tCompletedLocal.toISOString().slice(0, 10) === yesterdayStr) onYesterday = true;
      }
      return onYesterday;
    });

    // Проверяем, была ли вчера активность начисления прогресса дня (level_progress)
    const progressActivities = await db
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.userId, telegramId),
          eq(activities.type, "level_progress")
        )
      );
    const hadProgressYesterday = progressActivities.some(a => {
      if (!a.createdAt) return false;
      const aLocal = new Date(new Date(a.createdAt).getTime() - userOffset * 60 * 1000);
      return aLocal.toISOString().slice(0, 10) === yesterdayStr;
    });

    // Если норма за вчера выполнена — сброс не требуется
    if (completedYesterday.length >= tasksRequiredPerDay || hadProgressYesterday) {
      if (user.pending_streak_rescue || progress?.pending_streak_rescue) {
        await db.update(users).set({ pending_streak_rescue: false }).where(eq(users.telegram_id, telegramId));
        if (progress) {
          await db.update(user_game_progress).set({ pending_streak_rescue: false }).where(eq(user_game_progress.id, progress.id));
        }
      }
      return { wasReset: false, user };
    }

    // Если пользователь уже на Дне 1 — нет накопленных дней для спасения
    if (isAlreadyDayOne) {
      return { wasReset: false, user };
    }

    // Пользователь НЕ выполнил норму вчера, и у него есть накопленные дни (> 1)
    // Проверяем, использовалась ли уже защита на этом уровне (1 раз за уровень!)
    const shieldAlreadyUsed = !!(progress?.shield_used_in_level || user.shield_used_in_level);

    if (!shieldAlreadyUsed) {
      // Защита ЕЩЁ НЕ ИСПОЛЬЗОВАЛАСЬ на текущем уровне!
      // НЕ сбрасывать стрик сразу втихую!
      if (user.pending_streak_rescue || progress?.pending_streak_rescue) {
        return { wasReset: false, pendingRescue: true, user };
      }

      console.log(`[STREAK RESCUE] Пользователь ${telegramId} пропустил вчера (${yesterdayStr}), выставляем pending_streak_rescue`);

      // Выставляем флаг ожидания решения
      await db
        .update(users)
        .set({ pending_streak_rescue: true })
        .where(eq(users.telegram_id, telegramId));

      if (progress) {
        await db
          .update(user_game_progress)
          .set({ pending_streak_rescue: true })
          .where(eq(user_game_progress.id, progress.id));
      }

      // Отправляем уведомление в Telegram-бот БЕЗ блокировки по notifications_enabled!
      const rescueMessage =
        `⚠️ *Внимание! Вы пропустили выполнение задач за вчерашний день.*\n\n` +
        `Ваш стрик под угрозой сброса! У вас есть возможность 1 раз за уровень спасти стрик.\n\n` +
        `Откройте приложение, чтобы использовать защиту и сохранить накопленные дни.`;

      try {
        await notificationService.sendNotification(telegramId, rescueMessage);
        console.log(`[STREAK RESCUE] Уведомление о спасении стрика отправлено ${telegramId}`);
      } catch (notifErr) {
        console.error(`[STREAK RESCUE] Ошибка отправки уведомления для ${telegramId}:`, notifErr);
      }

      const updatedUser = await storage.getUserByTelegramId(telegramId);
      return { wasReset: false, pendingRescue: true, user: updatedUser };
    }

    // Защита на этом уровне УЖЕ была использована! Автоматический сброс на День 1:
    console.log(`[STREAK RESET] Защита на уровне ${currentLevel} уже была использована. Автосброс прогресса пользователя ${telegramId} с дня ${currentProgressDays} на День 1`);

    // 1. Сбрасываем счетчик days_completed в таблице users на 1
    await db
      .update(users)
      .set({ days_completed: 1, pending_streak_rescue: false })
      .where(eq(users.telegram_id, telegramId));

    // 2. Сбрасываем прогресс в таблице user_game_progress на 1 и обновляем дату старта уровня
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
    } else {
      await db.insert(user_game_progress).values({
        userId: telegramId,
        levelId: currentLevel,
        progress_days: 1,
        levelStartDate: now,
        completed: false,
        shield_used_in_level: true,
        pending_streak_rescue: false,
      });
    }

    // 3. Записываем активность о сбросе прогресса
    await db.insert(activities).values({
      userId: telegramId,
      type: "level_reset",
      description: `Прогресс уровня ${currentLevel} сброшен на День 1 из-за пропуска дневного плана (${completedYesterday.length} из ${tasksRequiredPerDay}). Защита на этом уровне уже была использована`,
      pointsEarned: 0,
      coinsEarned: 0,
      createdAt: now,
    });

    // 4. Отправляем уведомление о сбросе
    try {
      const resetMessage =
        `⚠️ *Ваш стрик прерван!*\n\n` +
        `Вчера не был выполнен дневной план задач на уровне ${currentLevel} (${completedYesterday.length} из ${tasksRequiredPerDay}).\n` +
        `Так как защита на этом уровне уже была использована, прогресс возвращён на 1-й день уровня.`;
      await notificationService.sendNotification(telegramId, resetMessage);
    } catch (notifErr) {
      console.error(`Ошибка отправки уведомления о сбросе ${telegramId}:`, notifErr);
    }

    const updatedUser = await storage.getUserByTelegramId(telegramId);
    return { wasReset: true, user: updatedUser };
  } catch (error) {
    console.error(`[STREAK CHECK ERROR] Ошибка при проверке стрика для ${telegramId}:`, error);
    return { wasReset: false };
  }
}
