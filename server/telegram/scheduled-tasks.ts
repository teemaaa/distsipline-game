import cron from 'node-cron';
import { db } from '../db';
import {eq, and, lte, gte, inArray, or, isNull} from 'drizzle-orm';
import { users, tasks, mailings, user_mailings, mailing_messages } from '@shared/schema';
import { log } from '../vite';
import notificationService from './notifications';
import {storage} from "../storage.ts";
import {getStartForClientDay} from "../utils/timezone.ts";
import telegramBot from "./bot.ts";

// Get users with enabled notifications
async function getUsersWithNotificationsEnabled() {
  return await db
    .select()
    .from(users)
    .where(eq(users.notifications_enabled, true));
}

// Get users with enabled notifications
async function getUsersWithDemoFirstLevel() {
  return db
      .select()
      .from(users)
      .where(and(
          gte(users.level, 1),
          gte(users.first_level_demo_days, 1),
          eq(users.allLevelsUnlocked, false),
      ));
}

// Get today's tasks for user
async function getTodayTasksForUser(userId: string) {
  const user = await storage.getUserByTelegramId(userId);

  // Получаем текущую дату (начало дня)
  const today = getStartForClientDay(user);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return db
      .select()
      .from(tasks)
      .where(
          and(
              eq(tasks.userId, userId),
              gte(tasks.deadline, today.toISOString()),
              lte(tasks.deadline, tomorrow.toISOString()),
              eq(tasks.status, 'pending')
          )
      );
}

// Get tasks to remind about
async function getTasksToRemind(now: Date) {
  const taskList = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.status, 'pending'),
        eq(tasks.notification_sent, false)
      )
    );

  return taskList.filter(task => {
    if (!task.deadline || task.notify_before === null || task.notify_before === undefined) return false;
    const deadline = new Date(task.deadline);
    const minutesUntil = Math.round((deadline.getTime() - now.getTime()) / 60000);
    
    // Для notify_before = 0 (ВО ВРЕМЯ СОБЫТИЯ), отправляем уведомление точно в момент начала события
    if (task.notify_before === 0) {
      // Для "ВО ВРЕМЯ ВЫПОЛНЕНИЯ" используем диапазон от -1 до +1 минуты от события, 
      // чтобы не пропустить точный момент из-за разницы в секундах
      return minutesUntil <= 1 && minutesUntil >= -1;
    }
    
    // Для обычных уведомлений: проверяем, что до события осталось не больше, чем notify_before минут
    // и при этом уведомление еще не отправлено (это проверяется в SQL запросе выше)
    const notifyAt = new Date(deadline.getTime() - task.notify_before * 60 * 1000);
    return now >= notifyAt;
  });
}

async function getOverdueTasks(now: Date) {
  const taskList = await db
      .select()
      .from(tasks)
      .where(
          and(
              eq(tasks.status, 'pending'),
          )
      );

  return taskList.filter(task => {
    if (!task.deadline) return false;
    const deadline = new Date(task.deadline);
    const minutesUntil = Math.round((deadline.getTime() - now.getTime()) / 60000);
    return minutesUntil < -1 && minutesUntil >= -10;
  });
}

// Mark task as reminded
async function markTaskAsReminded(taskId: number) {
  await db
    .update(tasks)
    .set({ notification_sent: true })
    .where(eq(tasks.id, taskId));
}

// Initialize cron jobs
export function initializeScheduledTasks() {
  // Утреннее напоминание о задачах дня в 09:00 по Москве
  cron.schedule('0 9 * * *', async () => {
    try {
      log('Запуск утреннего уведомления о задачах', 'cron');
      const users = await getUsersWithNotificationsEnabled();

      for (const user of users) {
        const todayTasks = await getTodayTasksForUser(user.telegram_id);
        if (todayTasks.length > 0) {
          await notificationService.sendDailyTasksNotification(user.telegram_id, todayTasks);
        }
      }
    } catch (error) {
      log(`Ошибка при отправке утренних уведомлений: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });

  // Вечернее напоминание о незакрытых задачах в 20:30 по Москве
  cron.schedule('30 20 * * *', async () => {
    try {
      log('Запуск вечерней проверки незакрытых задач', 'cron');
      const users = await getUsersWithNotificationsEnabled();

      for (const user of users) {
        const pendingTasks = await getTodayTasksForUser(user.telegram_id);
        if (pendingTasks.length > 0) {
          const count = pendingTasks.length;
          const msg = 
            `🔥 <b>Вечерняя проверка дисциплины!</b>\n\n` +
            `У вас осталось невыполненных задач на сегодня: <b>${count}</b>.\n` +
            `Завершите их до полуночи, чтобы сохранить серию выполненных дней и уровень!`;
          
          await notificationService.sendNotification(user.telegram_id, msg);
        }
      }
    } catch (error) {
      log(`Ошибка при отправке вечерних уведомлений: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });

  // Ежедневная проверка оставшихся дней пробного семидневного доступа к 1 уровню
  cron.schedule('0 0 * * *', async () => {
    try {
      log('Запуск ежедневной проверки остатка дней доступа к 1 уровню', 'cron');
      const users_ = await getUsersWithDemoFirstLevel();

      for (const user of users_) {
        const newDays = (user.first_level_demo_days || 1) - 1;
        if (newDays === 0) {
          await db.update(users).set({
            first_level_demo_days: newDays,
          }).where(eq(users.telegram_id, user.telegram_id));
          if (user.notifications_enabled && +user.first_level_demo_days === 1) {
            notificationService.sendNotification(user.telegram_id,
                `⚠️ Закончился пробный период доступа к первому уровню игры.\n` +
                `Для продолжения игры приобретите её полную версию`
            )
          }
        } else {
          await db.update(users).set({
            first_level_demo_days: newDays,
          }).where(eq(users.telegram_id, user.telegram_id));
          if (user.notifications_enabled && +user.first_level_demo_days === 1) {
            notificationService.sendNotification(user.telegram_id,
                `⚠️ Сегодня последний день пробного доступа к первому уровню.\n` +
                `Для продолжения игры не забудьте приобрести её полную версию`)
          }
        }
      }
    } catch (error) {
      log(`Ошибка при отправке ежедневных уведомлений: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });

  // Check for task reminders every 10 minutes
  cron.schedule('*/10 * * * *', async () => {
    try {
      const now = new Date();
      log(`Проверка просроченных задач для в ${now.toISOString()}`, 'cron');
      const tasksOverdue = await getOverdueTasks(now);

      for (const task of tasksOverdue) {
        const success = await notificationService.sendOverdueTasksNotification(
            task.userId,
            task,
        );
        if (success) {
          await markTaskAsReminded(task.id);
          log(`Отправлено оповещение о просроченной задаче ${task.id}`, 'cron');
        }
      }
    } catch (error) {
      log(`Ошибка при отправке напоминаний: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });

  // Check for task reminders every 1 minutes
  cron.schedule('*/1 * * * *', async () => {
    try {
      const now = new Date();
      log(`Проверка задач для напоминаний в ${now.toISOString()}`, 'cron');
      const tasksToRemind = await getTasksToRemind(now);

      for (const task of tasksToRemind) {

        if (task.deadline && (task.notify_before !== null && task.notify_before !== undefined)) {
          const deadline = new Date(task.deadline);
          const minutesUntil = Math.round((deadline.getTime() - now.getTime()) / 60000);

          // Особое сообщение для напоминания "ВО ВРЕМЯ СОБЫТИЯ"
          const message = task.notify_before === 0
              ? `🔔 *Событие началось*\n\n` +
              `Сейчас время выполнения задачи "${task.title}"!`
              : `⏰ *Напоминание о задаче*\n\n` +
              `До выполнения задачи "${task.title}" осталось ${minutesUntil} мин.\n` +
              `Не забудьте выполнить её вовремя!`;

          const success = await notificationService.sendNotificationWithCompleteButton(
              task.userId,
              message,
              task.id
          );

          if (success) {
            await markTaskAsReminded(task.id);
            log(`Отправлено напоминание для задачи ${task.id}`, 'cron');

          }
        }
      }
    } catch (error) {
      log(`Ошибка при отправке напоминаний: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });

  // Проверка рассылок для отправки (каждый час).
  cron.schedule('0 * * * *', async () => {
    try {
      const now = new Date();
      log(`Проверка рассылок в ${now.toISOString()}`, 'cron');
      const today = new Date();
      const activeMailings = await db.select().from(mailings).where(and(eq(mailings.is_active, true), or(isNull(mailings.start_date),lte(mailings.start_date, today))));
      if (!activeMailings || activeMailings.length === 0) return;
      const activeMailingsIDs = activeMailings.map(m => m.id);
      const userMailings = await db.select().from(user_mailings).where(inArray(user_mailings.mailing_id, activeMailingsIDs));
      const messages = await db.select().from(mailing_messages).where(inArray(mailing_messages.mailing_id, activeMailingsIDs));
      for (let i = 0; i < userMailings.length; i++) {
        const mailing = activeMailings.find(m => m.id === userMailings[i].mailing_id);
        const lastSentTime = userMailings[i].last_sent_time ?
          new Date(userMailings[i].last_sent_time) : null;
        if (!lastSentTime || new Date().getTime() >= lastSentTime.getTime() + mailing.period * 60 * 60 * 1000) {
          const message = messages.find(
            m => m.mailing_id === mailing.id && m.order === userMailings[i].count_of_sent + 1
          )
          if (message) {
            if (message.video_link) {
              const success = await telegramBot.sendMessageWithVideo(userMailings[i].user_id, message.text, message.video_link);
              if (success) {
                await db.update(user_mailings).set({
                  count_of_sent: userMailings[i].count_of_sent + 1,
                  last_sent_time: today
                }).where(and(
                  eq(user_mailings.user_id, userMailings[i].user_id),
                  eq(user_mailings.mailing_id, userMailings[i].mailing_id))
                )
                log(`Отправлено сообщение с видео пользователю ${userMailings[i].user_id}`, 'cron');
              }
            } else if (message.image_link) {
              const success = await telegramBot.sendMessageWithImage(userMailings[i].user_id, message.text, message.image_link);
              if (success) {
                await db.update(user_mailings).set({
                  count_of_sent: userMailings[i].count_of_sent + 1,
                  last_sent_time: today
                }).where(and(
                  eq(user_mailings.user_id, userMailings[i].user_id),
                  eq(user_mailings.mailing_id, userMailings[i].mailing_id))
                )
                log(`Отправлено сообщение с изображением пользователю ${userMailings[i].user_id}`, 'cron');
              }
            } else {
              const success = await telegramBot.sendMessage(userMailings[i].user_id, message.text);
              if (success) {
                await db.update(user_mailings).set({
                  count_of_sent: userMailings[i].count_of_sent + 1,
                  last_sent_time: today
                }).where(and(
                  eq(user_mailings.user_id, userMailings[i].user_id),
                  eq(user_mailings.mailing_id, userMailings[i].mailing_id))
                )
                log(`Отправлено сообщение пользователю ${userMailings[i].user_id}`, 'cron');
              }
            }
          }
        }
      }

    } catch (error) {
      log(`Ошибка при отправке сообщений: ${error}`, 'cron');
    }
  }, {
    timezone: 'Europe/Moscow'
  });
}
