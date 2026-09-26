import adminBot from "./admin-bot.ts";
import { Context, Markup, Telegraf, session } from 'telegraf';
import { storage } from '../storage';
import { extractTelegramIdFromReferral, generateReferralCode, generateReferralLink } from '@shared/utils';
import { log } from '../vite';
import axios from 'axios';
import {db} from "../db.ts";
import {activities, full_game_purchases, tasks} from "@shared/schema.ts";
import {and, desc, eq, gte, lte, sql} from "drizzle-orm";
import {getStartForClientDay} from "../utils/timezone.ts";
import * as process from "process";
import {string} from "zod";

// Определяем тип для контекста сессии
interface BotContext extends Context {
  session?: {
    referrerId?: string | null;
  };
}

// Константы для callback-данных
const COMPLETE_TASK_PREFIX = 'complete_task:';

class TelegramBot {
  private bot: Telegraf<BotContext>;
  private botUsername: string = '';

  constructor() {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      throw new Error('TELEGRAM_BOT_TOKEN не указан в переменных окружения');
    }

    try {
      this.bot = new Telegraf<BotContext>(process.env.TELEGRAM_BOT_TOKEN);
      console.log('[TELEGRAM] Бот успешно инициализирован');
    } catch (error) {
      console.error('[TELEGRAM] Ошибка при инициализации бота:', error);
      throw error;
    }

    // Включаем сессию для хранения данных пользователя
    this.bot.use(session({
      defaultSession: () => ({referrerId: null})
    }));

    // Настраиваем команды и действия
    this.setupCommands();
    this.setupActions();
    this.setupBottomBarHandlers();
    this.setupReceiptHandler();
  }

  private async getVipCode(value: string) {
    // Проверка одноразовых токенов в обход оплаты
    if (value && value.startsWith("vip_pass_")) {
      const tokenRes = await db.execute(
        sql`SELECT * FROM access_tokens WHERE token = ${value} AND is_used = false LIMIT 1`
      );
      if (tokenRes.rows && tokenRes.rows.length > 0) {
        return value;
      }
    }

    const valueList = value.split("_");
    if (valueList[0] === "promo" && valueList[1]) {
      const promo = await storage.getPromo(valueList[1])
      if (promo && promo.type === 'vip') {
        return valueList[1];
      }
    }
    return null;
  }

  private setupReceiptHandler() {
    this.bot.action(/^paid_(.+)$/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        await ctx.reply("📸 Пожалуйста, отправьте фото или файл чека ответным сообщением в этот чат.");
      } catch (e) {
        console.error("Ошибка callback кнопки оплаты:", e);
      }
    });

    this.bot.on(['photo', 'document'], async (ctx) => {
      try {
        const userId = ctx.from?.id ? String(ctx.from.id) : null;
        if (!userId) return;

        const username = ctx.from?.username ? `@${ctx.from.username}` : (ctx.from?.first_name || 'Пользователь');

        let approveCmd = `/approve_manual_${userId}`;
        try {
          const res: any = await db.execute(
            sql`SELECT id FROM manual_payments WHERE user_id = ${userId} AND status = 'pending' ORDER BY id DESC LIMIT 1;`
          );
          const lastPayment = res?.rows?.[0] || res?.[0];
          if (lastPayment?.id) {
            approveCmd = `/approve_${lastPayment.id}`;
          }
        } catch (e) {}

        await ctx.reply("✅ Спасибо! Ваш чек получен и передан администраторам на проверку.");

        const adminChatId = process.env.ADMIN_CHAT_ID || "7058187955";
        const caption = `🧾 *Получен чек об оплате!*\nОт: ${username} (\`${userId}\`)`;

        // 1. Шлем текст команды админу через Telegram API основного бота
        try {
          await ctx.telegram.sendMessage(adminChatId, caption, { parse_mode: 'Markdown' });
        } catch (e) {
          console.error("Не удалось отправить сообщение админу через основной бот:", e);
        }

        // 2. Пересылаем чек админу (forward работает для любого типа медиа)
        try {
          await ctx.forwardMessage(adminChatId);
        } catch (e) {
          console.error("Не удалось форварднуть чек админу:", e);
        }

      } catch (error) {
        console.error("Ошибка обработки чека:", error);
      }
    });
  }

  private getMainMenu = (telegramId: string, variant?: number) => variant === 1 ? [
    [
      {
        text: `🎮 ЗАХОДИ В ИГРУ`,
        web_app: {
          url: `${process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game'}/?telegram_id=${telegramId}`
        }
      },
    ],
    [{
      text: `🌐 Ссылка на стартовую страницу`,
      url: `${process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game'}/start`
    }]
  ] : [
    [
      {
        text: `🎮 ЗАХОДИ В ИГРУ`,
        web_app: {
          url: `${process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game'}/?telegram_id=${telegramId}`
        }
      },
    ]
  ];

  private setupCommands() {

    // Обработка кнопки "🌐 Открыть в браузере" из меню
    this.bot.hears('🌐 Открыть в браузере', async (ctx) => {
      try {
        const userId = ctx.from?.id;
        const username = ctx.from?.username || '';
        if (!userId) return;

        const webUrl = 'https://bog-distsipliny.ru/game?auth_tg_id=' + userId + '&username=' + encodeURIComponent(username);

        await ctx.reply(
          '🎮 *Веб-версия «Бог Дисциплины»*\n\nНажмите кнопку ниже, чтобы открыть игру в браузере под вашим аккаунтом:',
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [Markup.button.url('🌐 Открыть в браузере', webUrl)]
            ])
          }
        );
      } catch (err) {
        console.error('Ошибка кнопки веб-версии:', err);
      }
    });

    // Команда для входа в веб-версию
    this.bot.command('web', async (ctx) => {
      try {
        console.log('[TELEGRAM] Запрос /web от ID:', ctx.from?.id);
        const userId = ctx.from?.id;
        const username = ctx.from?.username || '';
        if (!userId) return;

        const webUrl = 'https://bog-distsipliny.ru/game?auth_tg_id=' + userId + '&username=' + encodeURIComponent(username);

        await ctx.reply(
          '🎮 *Веб-версия «Бог Дисциплины»*\n\nНажмите кнопку ниже, чтобы открыть игру в браузере под вашим аккаунтом:',
          {
            parse_mode: 'Markdown',
            ...Markup.inlineKeyboard([
              [Markup.button.url('🌐 Открыть в браузере', webUrl)]
            ])
          }
        );
      } catch (err) {
        console.error('Ошибка в /web:', err);
      }
    });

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
        let user = await storage.getUserByTelegramId(telegramId);
        console.log(`[TELEGRAM] Статус пользователя: ${user ? 'Существующий' : 'Новый'}`);
        log(`[TELEGRAM] Статус пользователя: ${user ? 'Существующий' : 'Новый'}`, 'telegram');

        // Проверяем, если в start-параметре есть реферальный код
        let referrerId = null;
        let vipCode = null;
        const payload = ctx.payload || ctx.state.payload;
        if (payload) {
          vipCode = await this.getVipCode(payload);
          if (!vipCode) {
            referrerId = extractTelegramIdFromReferral(payload);
            // Проверяем валидность referrerId и что пользователь не является сам себе рефералом
            if (referrerId && referrerId !== telegramId) {
              const referrer = await storage.getUserByTelegramId(referrerId);
              if (referrer) {
                // Сохраняем referrerId в сессии
                if (!user && ctx.session) {
                  ctx.session.referrerId = referrerId;
                  log(`Новый пользователь ${telegramId} пришел по реферальной ссылке от ${referrerId}`, 'telegram');
                }
              } else {
                referrerId = null;
              }
            }
          } else {
            ctx.session.vipCode = vipCode;
          }
        }

        // Если это существующий пользователь, и он зашёл по ссылке Vip
        if (user && !!vipCode) {
          await storage.updateUser(telegramId, {
            is_vip: true,
            first_level_demo_days: 7,
            level: user.level === 0 ? 1 : user.level
          });


          if (vipCode.startsWith("vip_pass_")) {
            await db.execute(
              sql`UPDATE access_tokens SET is_used = true, used_by = ${telegramId} WHERE token = ${vipCode}`
            );
          } else {
            await storage.activatePromo(vipCode, user?.telegram_id);
          }
        }

        // Если пользователь новый, регистрируем его
        if (!user) {
          try {
            // Check if user exists first
            const existingUser = await storage.getUserByTelegramId(ctx.from.id.toString());
            if (existingUser) {
              user = existingUser;
            } else {
              // Генерируем уникальный реферальный код для пользователя
              const referralCode = generateReferralCode(telegramId);

              // Создаем нового пользователя с реферальным кодом
              const userData = {
                telegram_id: telegramId,
                username: ctx.from.username || `user${Math.floor(Math.random() * 10000)}`,
                nickname: ctx.from.first_name || `Пользователь ${Math.floor(Math.random() * 10000)}`,
                level: 0,
                days_completed: 0,
                coins: 0,  // Стартовые монеты здесь не начисляем. Это делает специальная активность
                language: ctx.from.language_code || 'ru',
                earned_points: 10,
                rubles: 0,
                medals: [],
                consecutive_days: 0,
                referral_code: generateReferralCode(telegramId),
                skipLevelReset: false,
                notifications_enabled: false,
                is_great: false,
                allLevelsUnlocked: false,
                referred_by: referrerId || null,
                custom_wallpaper: null,
                is_vip: !!vipCode,
              };

              // Создаем нового пользователя
              try {
                console.log(`[TELEGRAM] Создаем нового пользователя с данными:`, userData);
                user = await storage.createUser(userData);
                console.log(`[TELEGRAM] Пользователь успешно создан: ${JSON.stringify(user)}`);

                // Активируем промокод ВИП доступа, если есть
                if (vipCode) {
                  if (vipCode.startsWith("vip_pass_")) {
                    await db.execute(
                      sql`UPDATE access_tokens SET is_used = true, used_by = ${telegramId} WHERE token = ${vipCode}`
                    );
                    await storage.updateUser(telegramId, {
                      first_level_demo_days: 7,
                      level: 1
                    });
                  } else {
                    await storage.activatePromo(vipCode, user?.telegram_id);
                  }
                }  

                // Создаем активность о регистрации
                await storage.createActivity({
                  userId: telegramId,
                  type: 'registration',
                  description: 'Регистрация через Telegram бота',
                  pointsEarned: 10,
                  coinsEarned: 50,
                });
                console.log(`[TELEGRAM] Активность о регистрации создана для пользователя: ${telegramId}`);
              } catch (createError) {
                console.error(`[TELEGRAM] Ошибка при создании пользователя:`, createError);
                log(`Ошибка при создании пользователя: ${createError}`, 'telegram');
                // Отправляем уведомление о проблеме пользователю
                await ctx.reply(
                  `😕 Произошла ошибка при регистрации. Пожалуйста, попробуйте позже или свяжитесь с поддержкой.`
                );
                throw createError; // Пробрасываем ошибку выше для обработки
              }
            }

            // Если пользователь пришел по реферальной ссылке
            if (ctx.session?.referrerId) {
              const referrer = await storage.getUserByTelegramId(ctx.session.referrerId);
              if (referrer) {
                // Добавляем связь реферала
                await storage.addReferral(ctx.session.referrerId, telegramId);

                // Добавляем активность о реферале
                await storage.createActivity({
                  userId: ctx.session.referrerId,
                  type: 'referral_added',
                  description: `Новый реферал: ${user.username}`,
                  pointsEarned: 10,
                  coinsEarned: 5,
                });

                // Уведомляем реферера о новом реферале
                this.bot.telegram.sendMessage(
                  ctx.session.referrerId,
                  `🎉 У вас новый реферал: ${user.username}! Вы получили +10 очков опыта и 5 монет.`
                );
              }
            }

            // Отправляем сообщение о регистрации
            // await ctx.reply(
            //   `👋 Добро пожаловать, ${user.nickname || user.username}!\n\n` +
            //   `Вы успешно зарегистрированы в системе.\n` +
            //   `Вам начислено 50 монет и 10 очков опыта за регистрацию.`
            // );
          } catch (error) {
            console.error(`[TELEGRAM] Ошибка при регистрации пользователя:`, error);
            log(`Ошибка при регистрации пользователя: ${error}`, 'telegram');
            //await ctx.reply('Произошла ошибка при регистрации. Пожалуйста, попробуйте позже.');
            return;
          }
        }

        // Отправляем основное приветственное сообщение
        const firstName = ctx.from?.first_name || 'друг';

        await ctx.reply(
          `👋 Привет, ${firstName}!

🔥 "БОГ ДИСЦИПЛИНЫ" – ИГРА, КОТОРАЯ ВСТРОИТ САМОДИСЦИПЛИНУ В ТВОЮ ЖИЗНЬ

🚀 Это не марафон и не курс. Это ИГРА, где ты либо побеждаешь свою слабость, либо она побеждает тебя.

📌 Ты начнёшь с 1 минуты в день и дойдёшь до уровня "Бог дисциплины".
📌 Ты либо выполняешь задание, либо обнуляешься.
📌 Ты не один – есть сообщество, челленджи и соревнования.

🔥 Готов проверить себя?`,
          {
          reply_markup: {
            inline_keyboard: this.getMainMenu(telegramId, 1)
          }
        }
      );

        // await this.sendMainMenu(telegramId)

      const webAppUrl = process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game';

      const bottomBar = Markup.keyboard([
        [Markup.button.webApp('🎮 Войти в игру', webAppUrl)],
        ['👤 Мой профиль', '⚔️ Мои дуэли'],
        ['🌐 Открыть в браузере']
      ]).resize();

        await ctx.reply('Меню быстрого доступа готово к работе ⬇️', bottomBar);

      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при обработке команды /start:`, error);
        log(`[TELEGRAM] Ошибка при обработке команды /start: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке команды. Пожалуйста, попробуйте позже.');
      }
    });
  }

  /**
   * Отправляет главное меню пользователю
   */
  private async sendMainMenu(telegramId: string) {
    try {
      if (!telegramId) {
        console.error('[TELEGRAM] Ошибка: ctx.from не определен при отправке главного меню');
        return;
      }

      const user = await storage.getUserByTelegramId(telegramId);

      if (!user) {
        return;
      }

      // Формируем клавиатуру с основными действиями

      const keyboard = Markup.inlineKeyboard(this.getMainMenu(telegramId).map(row => row.map(el => {
        if ((el['web_app'])) return Markup.button.webApp(el['text'], el['web_app']['url']);
        return Markup.button.url(el['text'], el['url']);
      })));

      const bottomBar = Markup.keyboard([
        ['👤 Мой профиль', '⚔️ Мои дуэли']
      ]).resize();

      await this.bot.telegram.sendMessage(telegramId, `⬇️ Вход в игру - кнопка ниже ⬇️\n`, {
        parse_mode: 'Markdown',
        ...bottomBar,
        ...keyboard,
      });


      // await ctx.reply(
      //   `🎮 *Главное меню*\n` +
      //   `Уровень: ${user.level === 0 ? 1 : user.level}`,
      //   {
      //     parse_mode: 'Markdown',
      //     reply_markup: {
      //       inline_keyboard: this.getMainMenu(telegramId)
      //     },
      //   }
      // );
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке главного меню:`, error);
      log(`Ошибка при отправке главного меню: ${error}`, 'telegram');
    }
  }

  private setupBottomBarHandlers() {
    // Обработка кнопки: "👤 Мой профиль"
    this.bot.hears('👤 Мой профиль', async (ctx) => {
      try {
        const telegramId = ctx.from.id.toString();
        const user = await storage.getUserByTelegramId(telegramId);

        if (!user) {
          return ctx.reply('Сначала запустите игру через /start');
        }

        const currentLevel = user.level === 0 ? 1 : user.level;
        const tariffStatus = (user.allLevelsUnlocked || user.is_vip)
          ? '💎 Полная версия (365 дней)'
          : '🆓 Ознакомительный доступ (1 уровень)';

        const profileText =
          `👤 <b>Профиль игрока:</b> ${ctx.from.first_name || user.nickname || 'Герой'}\n\n` +
          `🎖 <b>Текущий уровень:</b> ${currentLevel}\n` +
          `💰 <b>Монеты:</b> ${user.coins || 0}\n` +
          `💵 <b>Реферальный баланс:</b> ${user.rubles || 0} ₽\n` +
          `🛡 <b>Тариф:</b> ${tariffStatus}\n` +
          `🔥 <b>Дней подряд:</b> ${user.consecutive_days || 0}\n\n` +
          `<i>Выполняйте задания вовремя, чтобы не сбросить прогресс!</i>`;

        await ctx.reply(profileText, { parse_mode: 'HTML' });
      } catch (err) {
        console.error('[TELEGRAM] Ошибка при выводе профиля:', err);
      }
    });

    // Кнопка в полоске: "⚔️ Мои дуэли"
    this.bot.hears('⚔️ Мои дуэли', async (ctx) => {
      try {
        const telegramId = ctx.from.id.toString();
        const duels = await storage.getDuels(telegramId);
        const webAppUrl = process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game';

        // Исключаем только завершенные, отмененные и удаленные
        const activeDuels = (duels || []).filter(d => 
          d.status !== 'completed' && d.status !== 'cancelled' && d.status !== 'deleted'
        );

        if (!activeDuels || activeDuels.length === 0) {
          const emptyKeyboard = Markup.inlineKeyboard([
            [Markup.button.webApp('🔥 Найти дуэль в игре', `${webAppUrl}/duels`)]
          ]);

          return ctx.reply(
            `⚔️ <b>У вас пока нет активных дуэлей.</b>\n\n` +
            `Бросьте вызов другому игроку в Mini App, чтобы соревноваться в дисциплине и забрать банк!`,
            { parse_mode: 'HTML', ...emptyKeyboard }
          );
        }

        // Берем самую свежую дуэль
        const currentDuel = activeDuels[0];

        // Собираем всех соперников (исключая себя) из challenger_id, opponent_id и participants
        const participantsList: string[] = Array.isArray(currentDuel.participants) ? currentDuel.participants : [];
        const allMemberIds = Array.from(new Set([
          currentDuel.challenger_id,
          currentDuel.opponent_id,
          ...participantsList
        ])).filter(id => id && id.toString() !== telegramId) as string[];

        // Находим первого соперника
        const opponentId = allMemberIds.length > 0 ? allMemberIds[0] : null;
        let opponentName = 'Ожидание соперника...';

        if (opponentId) {
          const opponent = await storage.getUserByTelegramId(opponentId);
          if (opponent) {
            opponentName = opponent.nickname || opponent.username || `ID: ${opponentId}`;
          }
        }

        const statusMap: Record<string, string> = {
          open: 'Открыта 🟢',
          pending: 'Ожидание соперника ⏳',
          accepted: 'Принята, скоро старт 🚀',
          in_progress: 'В процессе битвы ⚔️',
        };

        const totalParticipants = Array.isArray(currentDuel.participants) && currentDuel.participants.length > 0
          ? currentDuel.participants.length
          : (currentDuel.opponent_id ? 2 : 1);

        const duelMsg =
          `⚔️ <b>Дуэль:</b> ${currentDuel.title}\n\n` +
          `👥 <b>Участники:</b> ${totalParticipants} чел.\n` +
          `👤 <b>Соперник:</b> ${opponentName}\n` +
          `💰 <b>Банк:</b> ${currentDuel.prize_pool || (currentDuel.stake * totalParticipants) || 0} монет\n` +
          `🎯 <b>Цель:</b> ${currentDuel.condition_value} ${currentDuel.condition_type === 'tasks' ? 'задач' : 'дней'}\n` +
          `📊 <b>Статус:</b> ${statusMap[currentDuel.status] || currentDuel.status}\n`;

        const buttons = [];
        if (opponentId) {
          buttons.push([
            Markup.button.callback('💬 Написать сопернику', `duel_chat_${opponentId}`),
            Markup.button.callback('📊 Стата соперника', `duel_stats_${opponentId}`)
          ]);
        }
        buttons.push([Markup.button.webApp('🎮 Открыть дуэли в игре', `${webAppUrl}/duels`)]);

        await ctx.reply(duelMsg, {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard(buttons)
        });
      } catch (err) {
        console.error('[TELEGRAM] Ошибка в меню дуэлей:', err);
        await ctx.reply('Не удалось загрузить данные по дуэлям.');
      }
    });
  }

  private setupActions() {
  
  // Хелпер нижней клавиатуры
    const getBottomBar = () => {
      const webAppUrl = process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game';
      return Markup.keyboard([
        [Markup.button.webApp('🎮 Войти в игру', webAppUrl)],
        ['👤 Мой профиль', '⚔️ Мои дуэли']
      ]).resize();
    };

    // Хелпер сборки карточки дуэли (3 кнопки)
    const renderDuelCard = async (telegramId: string) => {
      const duels = await storage.getDuels(telegramId);
      const webAppUrl = process.env.WEB_APP_URL || 'https://bog-distsipliny.ru/game';

      const activeDuels = (duels || []).filter(d => 
        d.status !== 'completed' && d.status !== 'cancelled' && d.status !== 'deleted'
      );

      if (!activeDuels || activeDuels.length === 0) {
        return {
          text: `⚔️ <b>У вас пока нет активных дуэлей.</b>\n\nСоздайте вызов в игре, чтобы соревноваться в дисциплине!`,
          keyboard: Markup.inlineKeyboard([
            [Markup.button.webApp('🎮 Открыть дуэли в игре', `${webAppUrl}/duels`)]
          ])
        };
      }

      const currentDuel = activeDuels[0];
      const participantsList: string[] = Array.isArray(currentDuel.participants) ? currentDuel.participants : [];
      const allOpponentIds = Array.from(new Set([
        currentDuel.challenger_id,
        currentDuel.opponent_id,
        ...participantsList
      ])).filter(id => id && id.toString() !== telegramId) as string[];

      const totalParticipants = Array.isArray(currentDuel.participants) && currentDuel.participants.length > 0
        ? currentDuel.participants.length
        : (currentDuel.opponent_id ? 2 : 1);

      let opponentDisplayName = 'Ожидание соперника...';
      if (allOpponentIds.length === 1) {
        const opp = await storage.getUserByTelegramId(allOpponentIds[0]);
        if (opp) opponentDisplayName = opp.nickname || opp.username || `Боец #${allOpponentIds[0]}`;
      } else if (allOpponentIds.length > 1) {
        opponentDisplayName = `Несколько участников (${allOpponentIds.length})`;
      }

      const statusMap: Record<string, string> = {
        open: 'Открыта 🟢',
        pending: 'Ожидание соперника ⏳',
        accepted: 'Принята, скоро старт 🚀',
        in_progress: 'В процессе битвы ⚔️',
      };

      const text =
        `⚔️ <b>Дуэль:</b> ${currentDuel.title}\n\n` +
        `👥 <b>Участники:</b> ${totalParticipants} чел.\n` +
        `👤 <b>Соперник:</b> ${opponentDisplayName}\n` +
        `💰 <b>Банк:</b> ${currentDuel.prize_pool || (currentDuel.stake * totalParticipants) || 0} монет\n` +
        `🎯 <b>Цель:</b> ${currentDuel.condition_value} ${currentDuel.condition_type === 'tasks' ? 'задач' : 'дней'}\n` +
        `📊 <b>Статус:</b> ${statusMap[currentDuel.status] || currentDuel.status}\n`;

      const buttons = [];
      if (allOpponentIds.length > 0) {
        buttons.push([
          Markup.button.callback('💬 Написать сопернику', 'duel_pick_write'),
          Markup.button.callback('📊 Стата участников', 'duel_pick_stats')
        ]);
      }
      // Третья постоянная кнопка входа в дуэли Mini App
      buttons.push([Markup.button.webApp('🎮 Открыть дуэли в игре', `${webAppUrl}/duels`)]);

      return { text, keyboard: Markup.inlineKeyboard(buttons) };
    };

    // Нажатие кнопки в нижней полосе: "⚔️ Мои дуэли"
    this.bot.hears('⚔️ Мои дуэли', async (ctx) => {
      try {
        const card = await renderDuelCard(ctx.from.id.toString());
        await ctx.reply(card.text, { parse_mode: 'HTML', ...card.keyboard });
      } catch (err) {
        console.error('[TELEGRAM] Ошибка дуэлей:', err);
      }
    });

    // Возврат назад к карточке дуэли: редактируем карточку и возвращаем нижний бар
    this.bot.action('back_to_duels', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = ctx.from.id.toString();
        const card = await renderDuelCard(telegramId);
        
        await ctx.editMessageText(card.text, { parse_mode: 'HTML', ...card.keyboard });
        // Возвращаем постоянную нижнюю полосу, если Telegram свернул её
        await ctx.reply('Меню активно ⬇️', getBottomBar());
      } catch (err) {
        console.error('[TELEGRAM] Ошибка back_to_duels:', err);
      }
    });

    // Выбор адресата для отправки сообщения (без показа ID)
    this.bot.action('duel_pick_write', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = ctx.from.id.toString();
        const duels = await storage.getDuels(telegramId);
        const activeDuels = (duels || []).filter(d => 
          d.status !== 'completed' && d.status !== 'cancelled' && d.status !== 'deleted'
        );

        if (!activeDuels || activeDuels.length === 0) {
          return ctx.editMessageText('Активных дуэлей нет.', Markup.inlineKeyboard([[Markup.button.callback('« Назад', 'back_to_duels')]]));
        }

        const currentDuel = activeDuels[0];
        const participantsList: string[] = Array.isArray(currentDuel.participants) ? currentDuel.participants : [];
        const opponents = Array.from(new Set([
          currentDuel.challenger_id,
          currentDuel.opponent_id,
          ...participantsList
        ])).filter(id => id && id.toString() !== telegramId) as string[];

        // Если соперник ровно один
        if (opponents.length === 1) {
          const oppUser = await storage.getUserByTelegramId(opponents[0]);
          const oppName = oppUser?.nickname || oppUser?.username || 'сопернику';

          await ctx.editMessageText(
            `✉️ <b>Диалог с соперником (${oppName})</b>\nНапишите текст в поле ввода ниже:`,
            {
              parse_mode: 'HTML',
              ...Markup.inlineKeyboard([[Markup.button.callback('« Назад к дуэли', 'back_to_duels')]])
            }
          );

          return ctx.reply(
            `✉️ Напишите ответным сообщением текст для ${oppName}:`,
            {
              reply_markup: {
                force_reply: true,
                selective: true,
                input_field_placeholder: `Сообщение для ${oppName}...`
              }
            }
          );
        }

        // Если участников несколько
        const buttons = [];
        for (const oppId of opponents) {
          const u = await storage.getUserByTelegramId(oppId);
          const name = u?.nickname || u?.username || 'Боец';
          buttons.push([Markup.button.callback(`👤 ${name}`, `duel_target_write_${oppId}`)]);
        }
        buttons.push([Markup.button.callback('« Назад к дуэли', 'back_to_duels')]);

        await ctx.editMessageText(
          '👥 <b>Выберите участника дуэли для отправки сообщения:</b>',
          { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
        );
      } catch (err) {
        console.error('[TELEGRAM] Ошибка duel_pick_write:', err);
      }
    });

    // Клик по конкретному сопернику для ввода сообщения (без показа ID)
    this.bot.action(/^duel_target_write_(.+)$/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const opponentId = ctx.match[1];
        const opponent = await storage.getUserByTelegramId(opponentId);
        const name = opponent?.nickname || opponent?.username || 'сопернику';

        await ctx.editMessageText(
          `✉️ <b>Диалог с соперником (${name})</b>\nНапишите текст в поле ввода ниже:`,
          {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([[Markup.button.callback('« Назад к дуэли', 'back_to_duels')]])
          }
        );

        await ctx.reply(
          `✉️ Напишите ответным сообщением текст для ${name}:`,
          {
            reply_markup: {
              force_reply: true,
              selective: true,
              input_field_placeholder: `Сообщение для ${name}...`
            }
          }
        );
      } catch (err) {
        console.error('[TELEGRAM] Ошибка duel_target_write:', err);
      }
    });

    // Выбор участника для статистики
    this.bot.action('duel_pick_stats', async (ctx) => {
      try {
        await ctx.answerCbQuery();
        const telegramId = ctx.from.id.toString();
        const duels = await storage.getDuels(telegramId);
        const activeDuels = (duels || []).filter(d => 
          d.status !== 'completed' && d.status !== 'cancelled' && d.status !== 'deleted'
        );

        if (!activeDuels || activeDuels.length === 0) return;

        const currentDuel = activeDuels[0];
        const participantsList: string[] = Array.isArray(currentDuel.participants) ? currentDuel.participants : [];
        const opponents = Array.from(new Set([
          currentDuel.challenger_id,
          currentDuel.opponent_id,
          ...participantsList
        ])).filter(id => id && id.toString() !== telegramId) as string[];

        if (opponents.length === 1) {
          return showOpponentStats(ctx, opponents[0]);
        }

        const buttons = [];
        for (const oppId of opponents) {
          const u = await storage.getUserByTelegramId(oppId);
          const name = u?.nickname || u?.username || 'Боец';
          buttons.push([Markup.button.callback(`📊 ${name}`, `duel_target_stats_${oppId}`)]);
        }
        buttons.push([Markup.button.callback('« Назад к дуэли', 'back_to_duels')]);

        await ctx.editMessageText(
          '📊 <b>Чью статистику вы хотите посмотреть?</b>',
          { parse_mode: 'HTML', ...Markup.inlineKeyboard(buttons) }
        );
      } catch (err) {
        console.error('[TELEGRAM] Ошибка duel_pick_stats:', err);
      }
    });

    // Показ статистики без ID
    const showOpponentStats = async (ctx: any, opponentId: string) => {
      const opponent = await storage.getUserByTelegramId(opponentId);
      if (!opponent) {
        return ctx.editMessageText('Данные временно недоступны.', Markup.inlineKeyboard([[Markup.button.callback('« Назад к дуэли', 'back_to_duels')]]));
      }

      const currentLevel = opponent.level === 0 ? 1 : opponent.level;
      const statsText =
        `📊 <b>Досье участника:</b> ${opponent.nickname || opponent.username || 'Боец'}\n\n` +
        `🎖 <b>Текущий уровень:</b> ${currentLevel}\n` +
        `💰 <b>Баланс монет:</b> ${opponent.coins || 0}\n` +
        `🔥 <b>Серия дней без сбоев:</b> ${opponent.consecutive_days || 0}\n` +
        `🏆 <b>Выполнено заданий:</b> ${opponent.days_completed || 0}\n\n` +
        `<i>Следите за его активностью в дуэли!</i>`;

      const keyboard = Markup.inlineKeyboard([
        [
          Markup.button.callback('💬 Написать ему', `duel_target_write_${opponentId}`),
          Markup.button.callback('« Назад к дуэли', 'back_to_duels')
        ]
      ]);

      await ctx.editMessageText(statsText, { parse_mode: 'HTML', ...keyboard });
    };

    this.bot.action(/^duel_target_stats_(.+)$/, async (ctx) => {
      try {
        await ctx.answerCbQuery();
        await showOpponentStats(ctx, ctx.match[1]);
      } catch (err) {
        console.error('[TELEGRAM] Ошибка duel_target_stats:', err);
      }
    });

    // Обработка отправки ответа: без показа ID + сразу выводим карточку дуэли и нижние кнопки
    this.bot.on('message', async (ctx, next) => {
      try {
        const msg = ctx.message as any;
        if (msg?.reply_to_message?.text && msg.reply_to_message.from?.is_bot) {
          const replyText = msg.reply_to_message.text;

          if (replyText.includes('Напишите ответным сообщением текст для') || replyText.includes('Сообщение от соперника')) {
            const senderId = ctx.from.id.toString();

            const duels = await storage.getDuels(senderId);
            const activeDuels = (duels || []).filter(d => 
              d.status !== 'completed' && d.status !== 'cancelled' && d.status !== 'deleted'
            );

            if (!activeDuels || activeDuels.length === 0) {
              return ctx.reply('Активная дуэль не найдена.', getBottomBar());
            }

            const currentDuel = activeDuels[0];
            const list: string[] = Array.isArray(currentDuel.participants) ? currentDuel.participants : [];
            const opponents = Array.from(new Set([
              currentDuel.challenger_id,
              currentDuel.opponent_id,
              ...list
            ])).filter(id => id && id.toString() !== senderId) as string[];

            const targetId = opponents[0];
            if (!targetId) {
              return ctx.reply('Соперник не найден.', getBottomBar());
            }

            const senderUser = await storage.getUserByTelegramId(senderId);
            const senderName = senderUser?.nickname || ctx.from.first_name || 'Соперник';

            // Отправляем сопернику (без вывода каких-либо ID)
            await ctx.telegram.sendMessage(
              targetId,
              `⚔️ <b>Сообщение от соперника (${senderName}):</b>\n\n«${msg.text}»`,
              {
                parse_mode: 'HTML',
                reply_markup: {
                  inline_keyboard: [
                    [
                      Markup.button.callback('💬 Ответить', `duel_target_write_${senderId}`),
                      Markup.button.callback('📊 Стата соперника', `duel_target_stats_${senderId}`)
                    ]
                  ]
                }
              }
            );

            // 1. Короткое уведомление + гарантированный возврат нижней клавиатуры
            await ctx.reply('✅ Сообщение доставлено!', getBottomBar());

            // 2. Полноценная карточка дуэли со всеми инлайн-кнопками
            const duelCard = await renderDuelCard(senderId);
            return ctx.reply(duelCard.text, {
              parse_mode: 'HTML',
              ...duelCard.keyboard
            });
          }
        }
      } catch (error) {
        console.error('[TELEGRAM] Ошибка авто-пересылки сообщения:', error);
      }
      return next();
    });

  // Обработчик действия "Выполнить задачу"
    this.bot.action(new RegExp(`^${COMPLETE_TASK_PREFIX}(\\d+)$`), async (ctx) => {
      try {
        // Получаем ID задачи из callback_data
        const taskId = parseInt(ctx.match[1]);

        // Получаем пользователя из контекста
        const telegramId = ctx.from.id.toString();

        // Проверяем, существует ли задача и принадлежит ли она пользователю
        const task = await storage.getTaskById(taskId);

        if (!task) {
          await ctx.answerCbQuery('Задача не найдена');
          return;
        }

        if (task.userId !== telegramId) {
          await ctx.answerCbQuery('Эта задача не принадлежит вам');
          return;
        }

        if (task.status === 'completed') {
          await ctx.answerCbQuery('Эта задача уже выполнена');
          return;
        }

        let startDate = new Date();

        const userData = await storage.getUserByTelegramId(telegramId);



        // Проверяем, не закончилась ли у пользователя подписка

        // if ((userData?.level === 1 && userData?.first_level_demo_days === 0 && (!userData?.allLevelsUnlocked || new Date(userData?.fullGameEndDate) < new Date()))
        //   || (userData?.level > 1 && (!userData?.allLevelsUnlocked || new Date(userData?.fullGameEndDate) < new Date()))) {
        //   await ctx.answerCbQuery('Игра не оплачена');
        //   // Обновляем сообщение, чтобы показать, что уведомление просрочено
        //   const callbackMessage = ctx.callbackQuery?.message;
        //   if (callbackMessage && 'text' in callbackMessage) {
        //     await ctx.editMessageText(
        //       `${callbackMessage.text}\n\n❌ Срок действия оплаченного тарифа закончился.\nЧтобы продолжить выполнять задачи, войдите в игру и ${userData?.allLevelsUnlocked ? 'продлите действие тарифа' : 'приобретите полную версию'}.`,
        //       { parse_mode: 'Markdown' }
        //     );
        //     await this.sendMainMenu(ctx);
        //   }
        //   return;
        // }

        const dateNow = new Date();
        const deadline = new Date(task.deadline);
        deadline.setMinutes(deadline.getMinutes() + 10);
        if (deadline < dateNow) {
          await ctx.answerCbQuery('Задача просрочена');
          // Обновляем сообщение, чтобы показать, что уведомление просрочено
          const callbackMessage = ctx.callbackQuery?.message;
          if (callbackMessage && 'text' in callbackMessage) {
            await ctx.editMessageText(
                `${callbackMessage.text}\n\n❌ Срок выполнения этой задачи прошёл.\nНо если день ещё не окончен, вы можете выполнить задачу, войдя в игру.`,
                { parse_mode: 'Markdown' }
            );
            await this.sendMainMenu(ctx);
          }
          return;
        }

        // Обновляем статус задачи напрямую через storage вместо API-запроса
        try {

          const dateNow = new Date();

          console.log(`[TELEGRAM] Обновляем статус задачи ${taskId} на completed`);
          const updatedTask = await storage.updateTask(taskId, {
            status: 'completed',
            completedAt: dateNow,
          });

          const updates = {completedAt: dateNow.toISOString()}

          // Обновляем прогресс пользователя
          const userId = task.userId;
          const user = await storage.getUserByTelegramId(userId);

          // Get current game level
          const currentGameLevel = await storage.getGameLevelByLevel(
            user.level === 0 ? 1 : user.level,
          );

          // Если уровень нулевой, то начинаем первый уровень
          if (user?.level === 0) {
            await storage.updateUser(userId, {
              level: 1,
            });
          }

          if (currentGameLevel) {
            // Get or create progress for current level
            let progress = await storage.getUserLevelProgress(
                userId,
                currentGameLevel.id,
            );
            if (!progress) {
              progress = await storage.updateUserGameProgress(
                  userId,
                  currentGameLevel.id,
                  0,
              );
            } else {
              // Increment progress if this is the first task completed today

              // Получаем текущую дату (начало дня)
              const today = getStartForClientDay(user);

              const completedTasksToday = await db
                  .select()
                  .from(tasks)
                  .where(
                      and(
                          eq(tasks.userId, userId),
                          eq(tasks.status, "completed"),
                          gte(tasks.completedAt, today),
                      ),
                  );

              // Проверяем, было ли обновление прогресса сегодня
              const progressUpdatedToday = await db
                  .select()
                  .from(activities)
                  .where(
                      and(
                          eq(activities.userId, userId),
                          eq(activities.type, "level_progress"),
                          // Проверяем, что активность создана сегодня
                          gte(activities.createdAt, today),
                      ),
                  );

              // Если прогресс сегодня еще не был обновлен, обновляем его
              if (
                  completedTasksToday.length >= currentGameLevel.tasks_per_day &&
                  !progress.completed &&
                  progressUpdatedToday.length === 0
              ) {
                console.log(
                    `Обновляем прогресс уровня, выполнено задач сегодня: ${completedTasksToday.length}/${currentGameLevel.tasks_per_day}`,
                );

                await storage.updateUserGameProgress(
                    userId,
                    currentGameLevel.id,
                    progress.progress_days + 1,
                );

                // Обновляем days_completed в таблице пользователя для синхронизации с progress_days
                await storage.updateUser(userId, {
                  days_completed: progress.progress_days + 1,
                  coins: (user?.coins || 0) + 10,
                });

                // Добавляем запись в активность
                await db.insert(activities).values({
                  userId,
                  type: "level_progress",
                  description: `Прогресс уровня ${user.level} увеличен на 1 день`,
                  pointsEarned: 5,
                  coinsEarned: 10,
                  createdAt: new Date(),
                });
              }
            }
          }

          // Award stars (earned_points) for completing a task
          const starsToAward = 5; // Base stars for completing a task
          await storage.updateUser(userId, {
            earned_points: (user.earned_points || 0) + starsToAward,
          });

          // Add activity for earning stars
          await storage.createActivity({
            userId: userId,
            type: "stars_earned",
            description: `Получено ${starsToAward} звезд за выполнение задачи`,
            pointsEarned: starsToAward,
            coinsEarned: 0,
          });

          // Получаем текущую дату (начало дня)
          const today = getStartForClientDay(user);

          // const taskCompletedDate = new Date(updates.completedAt);
          // taskCompletedDate.setHours(0, 0, 0, 0);

          // Get current level progress to check if this is the first task
          const currentLevel = await storage.getGameLevelByLevel(user.level);
          if (currentLevel) {
            const currentProgress = await storage.getUserLevelProgress(
                userId,
                currentLevel.id,
            );
            // const taskCompletedDate = new Date(updates.completedAt);
            // taskCompletedDate.setHours(0, 0, 0, 0);

            // If this is the first completed task for this level (progress_days is 0)
            if (currentProgress && currentProgress.progress_days === 0) {
              // Start counting days from the first task completion
              await storage.updateUserGameProgress(
                  userId,
                  currentLevel.id,
                (user?.level === 1 || user?.level === 0) ? 1 : 0,  // Для первого уровня завершаем 1 день, так как это первая задача
              );

              // Обновляем days_completed в таблице пользователя для синхронизации с progress_days
              await storage.updateUser(userId, {
                days_completed: (user?.level === 1 || user?.level === 0) ? 1 : 0, // Для первого уровня завершаем 1 день, так как это первая задача
              });
            } else if (currentProgress) {
              // Получаем все выполненные задачи пользователя за текущий день
              const completedTasksToday = await db
                  .select()
                  .from(tasks)
                  .where(
                      and(
                          eq(tasks.userId, userId),
                          eq(tasks.status, "completed"),
                          // Проверяем, что задача выполнена сегодня
                          gte(tasks.completedAt, today),
                      ),
                  );

              // Проверяем, выполнено ли необходимое количество задач для текущего уровня
              // tasks_per_day - сколько задач нужно выполнять в день на этом уровне
              // Если счетчик выполненных задач за сегодня >= требуемому количеству,
              // и это первая задача, достигающая необходимого порога
              if (completedTasksToday.length >= currentLevel.tasks_per_day) {
                // Получаем самую последнюю дату завершенной задачи до сегодняшнего дня
                const previousDayTasks = await db
                    .select()
                    .from(tasks)
                    .where(
                        and(
                            eq(tasks.userId, userId),
                            eq(tasks.status, "completed"),
                            // Задача выполнена до сегодняшнего дня
                            lte(tasks.completedAt, today)
                        ),
                    )
                    .orderBy(desc(tasks.completedAt))
                    .limit(1);

                // Проверяем, было ли обновление прогресса сегодня
                // Это нужно чтобы не обновлять прогресс несколько раз за день
                const progressUpdatedToday = await db
                    .select()
                    .from(activities)
                    .where(
                        and(
                            eq(activities.userId, userId),
                            eq(activities.type, "level_progress"),
                            // Проверяем, что активность создана сегодня
                            gte(activities.createdAt, today)
                        ),
                    );

                // Если прогресс сегодня еще не обновлялся
                if (progressUpdatedToday.length === 0) {
                  if (previousDayTasks.length > 0) {
                    const lastTaskDate = new Date(
                        previousDayTasks[0].completedAt,
                    );
                    // lastTaskDate.setHours(0, 0, 0, 0);

                    // Если предыдущая задача выполнена вчера (без пропуска дней)
                    const oneDayInMs = 24 * 60 * 60 * 1000;
                    if (
                        today.getTime() - lastTaskDate.getTime() <=
                        oneDayInMs
                    ) {
                      // Увеличиваем счетчик дней прогресса
                      await storage.updateUserGameProgress(
                          userId,
                          currentLevel.id,
                          currentProgress.progress_days + 1,
                      );

                      // Обновляем days_completed в таблице пользователя для синхронизации с progress_days
                      await storage.updateUser(userId, {
                        days_completed: currentProgress.progress_days + 1,
                        coins: (user?.coins || 0) + 10,
                      });

                      // Добавляем запись в активность для отслеживания обновлений прогресса
                      await db.insert(activities).values({
                        userId,
                        type: "level_progress",
                        description: `Прогресс уровня ${user.level} увеличен на 1 день`,
                        pointsEarned: 5,
                        coinsEarned: 10,
                        createdAt: new Date(),
                      });
                    } else {
                      // Пропущен день, но есть защита от сброса
                      if (user.skipLevelReset) {
                        // Используем защиту и увеличиваем счетчик прогресса
                        await storage.updateUserGameProgress(
                            userId,
                            currentLevel.id,
                            currentProgress.progress_days + 1,
                            today,
                        );

                        // Обновляем days_completed в таблице пользователя для синхронизации с progress_days
                        // и отключаем защиту от сброса после использования
                        await storage.updateUser(userId, {
                          skipLevelReset: false,
                          days_completed: currentProgress.progress_days + 1
                        });

                        // Добавляем запись в активность
                        await db.insert(activities).values({
                          userId,
                          type: "level_protection_used",
                          description:
                              "Использована защита от сброса прогресса",
                          pointsEarned: 0,
                          coinsEarned: 0,
                        });
                      }
                      // Если защиты нет, прогресс будет сброшен через отдельный эндпоинт
                    }
                  } else {
                    // Если это первая завершенная задача после начала отсчета и уровень первый,
                    // то увеличиваем прогресс на день
                    if (user?.level === 1 || user?.level === 0) {
                      await storage.updateUserGameProgress(
                          userId,
                          currentLevel.id,
                          currentProgress.progress_days + 1,
                      );

                      // Обновляем days_completed в таблице пользователя для синхронизации с progress_days
                      await storage.updateUser(userId, {
                        days_completed: currentProgress.progress_days + 1,
                        coins: (user?.coins || 0) + 10,
                      });

                      // Добавляем запись в активность
                      await db.insert(activities).values({
                        userId,
                        type: "level_progress",
                        description: `Прогресс уровня ${user.level} увеличен на 1 день`,
                        pointsEarned: 5,
                        coinsEarned: 10,
                        createdAt: new Date(),
                      });
                    }
                  }
                }
              }
            }
          }

          // Get tasks completed today for daily rewards
          const tasksCompletedToday = await db
              .select()
              .from(tasks)
              .where(
                  and(
                      eq(tasks.userId, userId),
                      eq(tasks.status, "completed"),
                      gte(tasks.completedAt, today)
                  ),
              );

          console.log(
              `Tasks completed today: ${tasksCompletedToday.length}, Current task ID: ${updatedTask.id}`,
          );

          // Проверяем, является ли эта задача первой выполненной сегодня
          // Это первая задача, если других задач нет или если в списке только текущая задача
          const isFirstTaskToday =
              tasksCompletedToday.length === 0 ||
              (tasksCompletedToday.length === 1 &&
                  tasksCompletedToday[0].id === updatedTask.id);

          // Если это первая задача, выполненная сегодня, увеличиваем счетчик дней
          if (isFirstTaskToday) {
            console.log(
                `This is the first task completed today by user ${userId}`,
            );

            // if (user?.level === 1) {
            //   // Увеличиваем счетчик дней активности пользователя
            //   const newDaysCompleted = (user.days_completed || 0) + 1;
            //
            //   const updatedUser = await storage.updateUser(userId, {
            //     days_completed: newDaysCompleted,
            //   });
            //
            //   console.log(
            //       `Updated user days completed to ${newDaysCompleted}`,
            //   );
            // }

            // Начисляем 20 монет за выполнение первой задачи за день
            const currentCoins = user.coins || 0;
            const newCoins = currentCoins + 20;

            // Создаем запись о получении монет
            await storage.createActivity({
              userId: userId,
              type: "daily_reward",
              description: "Ежедневная награда за выполнение задач",
              pointsEarned: 0,
              coinsEarned: 20,
            });

            console.log(
                `Added 20 coins. New balance: ${newCoins}`,
            );

            // Обновляем достижения, связанные со стабильностью выполнения задач
            await storage.updateStreaksAchievements(userId);
          }

          // Убираем дублирующую логику, так как мы уже обновили прогресс выше
          // Для отладки добавим в лог текущее состояние
          const userGameLevel = await storage.getGameLevelByLevel(user.level);
          if (userGameLevel) {
            const currentProgress = await storage.getUserLevelProgress(
                userId,
                userGameLevel.id,
            );
            console.log(
                `Current level ${user.level} progress: ${currentProgress?.progress_days} / ${userGameLevel.days_required} days`,
            );
          }


          // Обновляем сообщение, чтобы показать, что задача выполнена
          const callbackMessage = ctx.callbackQuery?.message;
          if (callbackMessage && 'text' in callbackMessage) {
            await ctx.editMessageText(
              `${callbackMessage.text}\n\n✅ Задача выполнена!`,
              { parse_mode: 'Markdown' }
            );
          }

          await ctx.answerCbQuery('Задача успешно выполнена! +20 монет за первую задачу дня.');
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
          console.error('[TELEGRAM] Ошибка в работе бота:', err);
          // Перезапуск бота в случае ошибки
          console.log('[TELEGRAM] Попытка перезапуска бота...');
          this.start();
        });

        return true;
      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при запуске бота (попытка ${retries + 1}/${maxRetries}):`, error);
        retries++;
        if (retries < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 5000)); // Ждем 5 секунд перед следующей попыткой
        }
      }
    }
    return false;
  }

  public async sendMessage(userId: string, message: string):
    Promise<boolean> {
    try {
      await this.bot.telegram.sendMessage(userId, message, { parse_mode: 'Markdown' });
      await this.sendMainMenu(userId);
      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке сообщения пользователю ${userId}:`, error);
      return false;
    }
  }

  public async sendMessageWithImage(userId: string, message: string, image: string):
    Promise<boolean> {
    try {
      const imageURL = process.env.WEB_APP_URL + '/uploads/' + image;
      await this.bot.telegram.sendPhoto(userId, {url: imageURL},
        { caption: message, parse_mode: 'Markdown' });
      await this.sendMainMenu(userId);
      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке сообщения с изображением пользователю ${userId}:`, error);
      return false;
    }
  }

  public async sendMessageWithVideo(userId: string, message: string, video: string):
    Promise<boolean> {
    try {
      const videoURL = process.env.WEB_APP_URL + '/uploads/' + video;
      await this.bot.telegram.sendVideo(userId, {url: videoURL},
        { caption: message, parse_mode: 'Markdown', supports_streaming: true });
      await this.sendMainMenu(userId);
      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке сообщения с видео пользователю ${userId}:`, error);
      return false;
    }
  }

  public async sendNotification(userId: string, message: string): Promise<boolean> {
    try {
      await this.bot.telegram.sendMessage(userId, message, { parse_mode: 'Markdown' });
      await this.sendMainMenu(userId);
      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке уведомления пользователю ${userId}:`, error);
      return false;
    }
  }

  public async sendNotificationWithPaymentLink(userId: string, amount: number, link: string): Promise<boolean> {
    try {
      const keyboard = Markup.inlineKeyboard([
        Markup.button.url(`💳 Оплатить ${amount}₽`, link)
      ]);

      const messageText = `💳 Если переадресация на страницу оплаты не произошла автоматически, пожалуйста, перейдите по следующей ссылке:`

      const message = await this.bot.telegram.sendMessage(userId, messageText, {
        parse_mode: 'Markdown',
        ...keyboard
      });

      const chatId = message.chat.id;
      const messageId = message.message_id;

      setTimeout(async () => {
        try {
          await this.bot.telegram.deleteMessage(chatId, messageId);
        } catch (error) {
          console.error(`Не удалось удалить сообщение ${messageId}:`, error.message);
        }
      }, 30 * 60 * 1000);
      //
      // await this.sendMainMenu(userId);

      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке уведомления с кнопкой пользователю ${userId}:`, error);
      return false;
    }
  }

  public async sendNotificationWithCompleteButton(userId: string, message: string, taskId: number): Promise<boolean> {
    try {
      const keyboard = Markup.inlineKeyboard([
        Markup.button.callback('✅ Выполнить', `${COMPLETE_TASK_PREFIX}${taskId}`)
      ]);

      await this.bot.telegram.sendMessage(userId, message, {
        parse_mode: 'Markdown',
        ...keyboard
      });

      await this.sendMainMenu(userId);

      return true;
    } catch (error) {
      console.error(`[TELEGRAM] Ошибка при отправке уведомления с кнопкой пользователю ${userId}:`, error);
      return false;
    }
  }
}

// Create single instance
const telegramBot = new TelegramBot();

// Export the instance and startTelegramServices function
export default telegramBot;

export async function startTelegramServices() {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) {
      log('TELEGRAM_BOT_TOKEN не найден. Telegram сервисы не будут запущены.', 'telegram');
      return;
    }

    console.log('Инициализация Telegram сервисов...');
    log('Инициализация Telegram сервисов...', 'telegram');

    await telegramBot.start();

    return true;
  } catch (error) {
    console.error('Ошибка при запуске Telegram сервисов:', error);
    log(`Ошибка при запуске Telegram сервисов: ${error}`, 'telegram');
    return false;
  }
}
