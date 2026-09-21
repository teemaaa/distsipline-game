import { db } from "../db.ts";
import { sql } from "drizzle-orm";
import telegramBot from "./bot.ts";
import { Context, Markup, Telegraf, session } from 'telegraf';
import { storage } from '../storage';
import { extractTelegramIdFromReferral, generateReferralCode, generateReferralLink } from '@shared/utils';
import { log } from '../vite';
import axios from 'axios';

// Определяем тип для контекста сессии
interface BotContext extends Context {
  session?: {
    referrerId?: string | null;
  };
}

// Константы для callback-данных
const COMPLETE_OUT_TASK_PREFIX = 'complete_out:';

class AdminTelegramBot {
  private bot: Telegraf<BotContext>;
  private botUsername: string = '';

  constructor() {
    if (!process.env.ADMIN_BOT_TOKEN) {
      throw new Error('ADMIN_BOT_TOKEN не указан в переменных окружения');
    }

    try {
      this.bot = new Telegraf<BotContext>(process.env.ADMIN_BOT_TOKEN);
      console.log('[TELEGRAM] Админ бот успешно инициализирован');
    } catch (error) {
      console.error('[TELEGRAM] Ошибка при инициализации админ бота:', error);
      throw error;
    }

    // Включаем сессию для хранения данных пользователя
    this.bot.use(session({
      defaultSession: () => ({referrerId: null})
    }));

    // Настраиваем команды и действия
    this.setupCommands();
    this.setupActions();
  }

  private setupCommands() {
    this.bot.start(async (ctx) => {
      try {
        console.log(`[TELEGRAM] Получена команда /start от пользователя ID: ${ctx.from.id}`);
        log(`[TELEGRAM] Получена команда /start от пользователя ID: ${ctx.from.id}`, 'telegram');

        // Проверяем возможность отправки сообщений
        try {
          console.log(`[TELEGRAM] Отправка тестового сообщения пользователю ${ctx.from.id}...`);
        } catch (replyError) {
          console.error('[TELEGRAM] Ошибка при отправке тестового сообщения:', replyError);
          log(`[TELEGRAM] Ошибка при отправке тестового сообщения: ${replyError}`, 'telegram');
        }

        const telegramId = ctx.from.id.toString();

        let user = await storage.getAdminByTelegramId(telegramId);
        console.log(`[TELEGRAM] Статус администратора: ${user ? 'Существующий' : 'Новый'}`);
        log(`[TELEGRAM] Статус администратора: ${user ? 'Существующий' : 'Новый'}`, 'telegram');

        // Проверяем, если в start-параметре есть секретный код
        let secretOK = false;
        const payload = ctx.payload || ctx.state.payload;
        if (payload) {
          secretOK = payload === process.env.ADMIN_BOT_SECRET;
        }
        if (!secretOK && !user) {
          await ctx.reply(
              `Вход запрещён.`
          );
          return;
        }

        // Если пользователь новый, регистрируем его
        if (!user) {
          try {
            // Check if user exists first
            const existingUser = await storage.getAdminByTelegramId(ctx.from.id.toString());
            if (existingUser) {
              user = existingUser;
            } else {
              // Создаем нового админа
              const userData = {
                telegram_id: telegramId,
                username: ctx.from.username || `user${Math.floor(Math.random() * 10000)}`,
              }
              try {
                console.log(`[TELEGRAM] Создаем нового администратора с данными:`, userData);
                user = await storage.createAdmin(userData);
                console.log(`[TELEGRAM] Админ успешно создан: ${JSON.stringify(user)}`);

              } catch (createError) {
                console.error(`[TELEGRAM] Ошибка при создании админа:`, createError);
                log(`Ошибка при создании админа: ${createError}`, 'telegram');
                // Отправляем уведомление о проблеме пользователю
                await ctx.reply(
                  `😕 Произошла ошибка при регистрации администратора.`
                );
                throw createError; // Пробрасываем ошибку выше для обработки
              }
            }

            // Отправляем сообщение о регистрации
            await ctx.reply(
              `Вы успешно зарегистрированы в системе как администратор.`
            );
          } catch (error) {
            console.error(`[TELEGRAM] Ошибка при регистрации администратора:`, error);
            log(`Ошибка при регистрации администратора: ${error}`, 'telegram');
            await ctx.reply('Произошла ошибка при регистрации администратора.');
            return;
          }
        }

        // Отправляем основное приветственное сообщение
        const firstName = ctx.from?.first_name || 'администратор';

        await ctx.reply(
          `👋 Привет, ${firstName}!
          Вы являетесь администратором игры БОГ ДИСЦИПЛИНЫ
          В этот бот будут приходить заявки на вывод средств и обращения пользователей к техподдержке`,
      );
      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при обработке команды /start:`, error);
        log(`[TELEGRAM] Ошибка при обработке команды /start: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке команды. Пожалуйста, попробуйте позже.');
      }
    });

        // Ловит: /approve47..., /approve_47..., /approve47, /approve_47_12345
    this.bot.hears(/\/approve_?(\d+)/, async (ctx) => {
      const paymentId = ctx.match[1];
      console.log(`[APPROVE] Обработка команды для ID заявки: ${paymentId}`);

      try {
        // 1. Ищем заявку в manual_payments (id приводим к числу)
        const res: any = await db.execute(
          sql`SELECT id, user_id, amount, tariff FROM manual_payments WHERE id = ${Number(paymentId)} LIMIT 1;`
        );
        const payment = res?.rows?.[0] || res?.[0];

        let targetUserId = payment?.user_id ? String(payment.user_id) : paymentId;
        let amount = payment?.amount ? Number(payment.amount) : 2999;
        let days = 30;

        // 2. Обновляем статус без несуществующей колонки updated_at!
        if (payment) {
          try {
            await db.execute(
              sql`UPDATE manual_payments SET status = 'completed' WHERE id = ${Number(paymentId)};`
            );
          } catch (e) {
            console.error("[APPROVE] Ошибка обновления manual_payments:", e);
          }
        }

        if (!targetUserId) {
          return await ctx.reply(`❌ Не удалось определить ID пользователя для заказа #${paymentId}`);
        }

        // 3. Выдаем доступ в users
        await db.execute(
          sql`UPDATE users 
              SET "allLevelsUnlocked" = true,
                  is_vip = true,
                  level = GREATEST(COALESCE(level, 0), 1)
              WHERE telegram_id = ${targetUserId};`
        );

        // 4. Считаем даты
        const startDate = new Date();
        const expDate = new Date();
        expDate.setDate(expDate.getDate() + days);
        const dateFormatted = expDate.toLocaleDateString('ru-RU', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric'
        });

        // 5. Записываем в full_game_purchases строго по схеме (с transaction_id и end_at)
        try {
          const txId = `manual_${paymentId}_${Date.now()}`;
          await db.execute(
            sql`INSERT INTO full_game_purchases ("userId", amount, transaction_id, purchased_at, start_at, end_at) 
                VALUES (${targetUserId}, ${amount}, ${txId}, ${startDate}, ${startDate}, ${expDate});`
          );
          console.log(`[APPROVE] Успешно добавлена запись в full_game_purchases для ${targetUserId}`);
        } catch (fgErr) {
          console.error("[APPROVE] Ошибка записи в full_game_purchases:", fgErr);
        }

        // 6. Отчет админу
        await ctx.reply(
          `✅ <b>Оплата #${paymentId} подтверждена!</b>\n\n` +
          `• Пользователь: <code>${targetUserId}</code>\n` +
          `• Тариф: <b>${days} дней</b>\n` +
          `• Доступ активен до: <b>${dateFormatted}</b>`,
          { parse_mode: 'HTML' }
        );

        // 7. Уведомление пользователю через основного бота
        const userMsg = 
          `🎉 <b>Поздравляем с покупкой!</b>\n\n` +
          `Ваша оплата проверена администратором, полный доступ к игре открыт!\n` +
          `📅 Подписка активна до: <b>${dateFormatted}</b>\n\n` +
          `Заходите в приложение и продуктивного прохождения!`;

        try {
          await telegramBot.bot.telegram.sendMessage(targetUserId, userMsg, { parse_mode: 'HTML' });
          console.log(`[APPROVE] Уведомление успешно доставлено юзеру ${targetUserId}`);
        } catch (sendErr) {
          console.error(`[APPROVE] Ошибка отправки юзеру ${targetUserId}:`, sendErr);
          await ctx.reply(`⚠️ Доступ в БД открыт, но бот не смог отправить сообщение пользователю в ЛС.`);
        }

      } catch (error) {
        console.error("[APPROVE CRITICAL ERROR]:", error);
        await ctx.reply(`❌ Ошибка базы данных при аппруве: ${error}`);
      }
    });
  }

  public async sendNotification(userIds: Array<string>, message: string): Promise<boolean> {
    for (let i = 0; i < userIds.length; i++) {
      try {
        await this.bot.telegram.sendMessage(userIds[i], message, {parse_mode: 'Markdown'});
      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при отправке уведомления пользователю ${userIds[i]}:`, error);
        return false;
      }
    }
    return true;
  }

  public async sendMessage(userId: string, message: string): Promise<boolean> {
    try {
      await this.bot.telegram.sendMessage(userId, message, { parse_mode: 'Markdown' });
      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке сообщения администратору ${userId}:`, error);
      return false;
    }
  }

  private setupActions() {
    // Обработчик действия "Выполнить задачу"
    this.bot.action(new RegExp(`^${COMPLETE_OUT_TASK_PREFIX}(\\d+)$`), async (ctx) => {
      try {
        // Получаем ID задачи из callback_data
        const taskId = parseInt(ctx.match[1]);

        // Получаем пользователя из контекста
        const telegramId = ctx.from.id.toString();

        // Проверяем, существует ли заявка
        const task = await storage.getWithdrawalById(taskId);

        if (!task) {
          await ctx.answerCbQuery('Заявка не найдена');
          return;
        }

        if (task.status === 'completed') {
          await ctx.answerCbQuery('Эта заявка уже выполнена');
          return;
        }

        // Обновляем статус заявки напрямую через storage вместо API-запроса
        try {
          console.log(`[TELEGRAM] Обновляем статус заявки ${taskId} на completed`);
          const updatedTask = await storage.updateWithdrawal(taskId, {
            status: 'completed',
          });

          // Обновляем сообщение, чтобы показать, что заявка выполнена
          const callbackMessage = ctx.callbackQuery?.message;
          if (callbackMessage && 'text' in callbackMessage) {
            await ctx.editMessageText(
                `${callbackMessage.text}\n\n✅ Заявка выполнена!`,
                { parse_mode: 'Markdown' }
            );
          }

          await ctx.answerCbQuery(`Заявка №${taskId} выполнена`);
        } catch (error) {
          console.error('[TELEGRAM] Ошибка при обновлении статуса задачи:', error);
          await ctx.answerCbQuery('Произошла ошибка при выполнении задачи. Попробуйте позже.');
        }
      } catch (error) {
        console.error('[TELEGRAM] Ошибка при обработке действия выполнения задачи:', error);
        await ctx.answerCbQuery('Произошла ошибка. Попробуйте позже.');
      }
    });
  }

  public async start(): Promise<boolean> {
    const maxRetries = 5;
    let retries = 0;

    while (retries < maxRetries) {
      try {
        const botInfo = await this.bot.telegram.getMe();
        this.botUsername = botInfo.username;
        console.log(`[TELEGRAM] Бот @${this.botUsername} готов к работе`);

        await this.bot.launch();
        console.log('[TELEGRAM] Бот успешно запущен');

        // Добавляем обработчик для graceful shutdown
        process.once('SIGINT', () => this.bot.stop('SIGINT'));
        process.once('SIGTERM', () => this.bot.stop('SIGTERM'));

        // Добавляем обработчик переподключения при ошибках
        this.bot.catch((err) => {
          console.error('[TELEGRAM] Ошибка в работе админ бота:', err);
          // Перезапуск бота в случае ошибки
          console.log('[TELEGRAM] Попытка перезапуска админ бота...');
          this.start();
        });

        return true;
      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при запуске админ бота (попытка ${retries + 1}/${maxRetries}):`, error);
        retries++;
        if (retries < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 5000)); // Ждем 5 секунд перед следующей попыткой
        }
      }
    }
    return false;
  }

  public async sendAdminNotificationWithCompleteButton(userIds: Array<string>, message: string, taskId: number): Promise<boolean> {
      for (let i = 0; i < userIds.length; i++) {
        try {
        const keyboard = Markup.inlineKeyboard([
          Markup.button.callback('✅ Отметить выполненной', `${COMPLETE_OUT_TASK_PREFIX}${taskId}`)
        ]);
        await this.bot.telegram.sendMessage(userIds[i], message, {
          parse_mode: 'Markdown',
          ...keyboard
        });
      }
        catch (error) {
          console.error(`[TELEGRAM] Ошибка при отправке уведомления с кнопкой пользователю ${userIds[i]}:`, error);
          return false;
        }
    }
    return true;
  }
}

// Create single instance
const adminTelegramBot = new AdminTelegramBot();

// Export the instance and startTelegramServices function
export default adminTelegramBot;

export async function startAdminTelegramServices() {
  try {
    if (!process.env.ADMIN_BOT_TOKEN) {
      log('ADMIN_BOT_TOKEN не найден. Telegram сервисы не будут запущены.', 'telegram');
      return;
    }

    console.log('Инициализация Admin Telegram сервисов...');
    log('Инициализация Admin Telegram сервисов...', 'telegram');

    await adminTelegramBot.start();

    return true;
  } catch (error) {
    console.error('Ошибка при запуске Admin Telegram сервисов:', error);
    log(`Ошибка при запуске Admin Telegram сервисов: ${error}`, 'telegram');
    return false;
  }
}
