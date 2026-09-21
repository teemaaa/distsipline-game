import { Context, Markup, Telegraf, session } from 'telegraf';
import { storage } from '../storage';
import { log } from '../vite';
import { aiService } from '../services/ai';

// Интерфейс для сессии бота поддержки
interface SupportBotContext extends Context {
  session?: {
    userId?: string;
    lastMessageId?: number;
    history?: Array<{ role: string, content: string }>;
  };
}

class SupportBot {
  private bot: Telegraf<SupportBotContext> | null = null;
  private botUsername: string = '';
  private aiInitialized: boolean = false;

  constructor() {
    console.log('DEBUG: Конструктор SupportBot вызван');
    // Проверка наличия токена перенесена в метод start()
    try {
      if (process.env.SUPPORT_BOT_TOKEN) {
        console.log('DEBUG: SUPPORT_BOT_TOKEN найден в конструкторе');
        this.bot = new Telegraf<SupportBotContext>(process.env.SUPPORT_BOT_TOKEN);
        
        // Включаем сессию для хранения данных пользователя
        this.bot.use(session());
        
        // Инициализируем AI сервис
        this.aiInitialized = aiService.initialize();
        console.log(`DEBUG: AI сервис инициализирован: ${this.aiInitialized}`);
        
        // Настраиваем команды
        this.setupCommands();
        console.log('DEBUG: Команды бота настроены');
      } else {
        console.log('DEBUG: SUPPORT_BOT_TOKEN не найден в конструкторе');
      }
    } catch (error) {
      console.error('DEBUG: Ошибка в конструкторе SupportBot:', error);
    }
  }

  /**
   * Настройка команд бота
   */
  private setupCommands() {
    if (!this.bot) return;
    
    // Обработка команды /start
    this.bot.start(async (ctx) => {
      const telegramId = ctx.from.id.toString();
      let user = await storage.getUserByTelegramId(telegramId);

      // Сохраняем информацию о пользователе в сессии
      ctx.session = { 
        userId: telegramId,
        history: []
      };

      // Приветственное сообщение
      await ctx.reply(
        `👋 Здравствуйте! Я бот технической поддержки игры "БОГ ДИСЦИПЛИНЫ".\n\n` +
        `Чем могу помочь?\n\n` +
        `Вы можете задать мне вопрос о работе игры или воспользоваться командами:`,
        Markup.keyboard([
          ['💻 Техническая поддержка', '🎮 О функциях игры'],
          ['🔍 Помощь', '🔙 Вернуться в основного бота']
        ]).resize()
      );
    });

    // Обработка команды /help
    this.bot.command('help', async (ctx) => {
      await ctx.reply(
        `🔍 *Доступные команды:*\n\n` +
        `/start - Начать общение с ботом\n` +
        `/tech - Режим технической поддержки\n` +
        `/game - Узнать о функциях игры\n` +
        `/help - Вызвать это меню помощи\n` +
        `/clear - Очистить историю сообщений\n\n` +
        `Вы также можете просто задать свой вопрос в чате, и я постараюсь на него ответить.`,
        { parse_mode: 'Markdown' }
      );
    });

    // Режим технической поддержки
    this.bot.command('tech', async (ctx) => {
      await this.activateTechSupportMode(ctx);
    });

    // Режим информации об игре
    this.bot.command('game', async (ctx) => {
      await this.activateGameInfoMode(ctx);
    });

    // Очистка истории сообщений
    this.bot.command('clear', async (ctx) => {
      ctx.session = { 
        userId: ctx.from.id.toString(),
        history: []
      };
      await ctx.reply('✅ История сообщений очищена');
    });

    // Обработка кнопок
    this.bot.hears('💻 Техническая поддержка', async (ctx) => {
      await this.activateTechSupportMode(ctx);
    });

    this.bot.hears('🎮 О функциях игры', async (ctx) => {
      await this.activateGameInfoMode(ctx);
    });

    this.bot.hears('🔍 Помощь', async (ctx) => {
      await ctx.reply(
        `🔍 *Доступные команды:*\n\n` +
        `/start - Начать общение с ботом\n` +
        `/tech - Режим технической поддержки\n` +
        `/game - Узнать о функциях игры\n` +
        `/help - Вызвать это меню помощи\n` +
        `/clear - Очистить историю сообщений\n\n` +
        `Вы также можете просто задать свой вопрос в чате, и я постараюсь на него ответить.`,
        { parse_mode: 'Markdown' }
      );
    });

    this.bot.hears('🔙 Вернуться в основного бота', async (ctx) => {
      await ctx.reply(
        'Вы можете вернуться к основному боту, нажав /start в его чате.',
        Markup.keyboard([
          ['💻 Техническая поддержка', '🎮 О функциях игры'],
          ['🔍 Помощь']
        ]).resize()
      );
    });

    // Обработка обычных текстовых сообщений
    this.bot.on('text', async (ctx) => {
      const question = ctx.message.text;

      if (!this.aiInitialized) {
        return ctx.reply(
          'К сожалению, система ответов на вопросы временно недоступна. Пожалуйста, попробуйте позже или обратитесь к администратору.'
        );
      }

      // Сообщаем пользователю, что бот обрабатывает запрос
      const processingMessage = await ctx.reply('⏳ Обрабатываю ваш запрос...');

      try {
        // Если нет истории сообщений, создаем пустой массив
        if (!ctx.session?.history) {
          ctx.session = {
            ...ctx.session,
            history: []
          };
        }

        let response;
        // В зависимости от последнего режима, выбираем тип ответа
        const lastMessageInHistory = ctx.session.history && ctx.session.history.length > 0 
          ? ctx.session.history[ctx.session.history.length - 1] 
          : null;

        if (lastMessageInHistory && lastMessageInHistory.role === 'system' && lastMessageInHistory.content.includes('бот технической поддержки')) {
          response = await aiService.getTechnicalResponse(question);
        } else if (lastMessageInHistory && lastMessageInHistory.role === 'system' && lastMessageInHistory.content.includes('консультант по игре')) {
          response = await aiService.getGameInfoResponse(question);
        } else {
          // По умолчанию отвечаем как техподдержка
          response = await aiService.getTechnicalResponse(question);
        }

        // Добавляем сообщение пользователя и ответ бота в историю
        if (ctx.session && ctx.session.history) {
          ctx.session.history.push({ role: 'user', content: question });
          ctx.session.history.push({ role: 'assistant', content: response });

          // Ограничиваем длину истории до 10 сообщений (5 обменов)
          if (ctx.session.history.length > 10) {
            ctx.session.history = ctx.session.history.slice(ctx.session.history.length - 10);
          }
        }

        // Удаляем сообщение о обработке и отправляем ответ
        await ctx.telegram.deleteMessage(ctx.chat.id, processingMessage.message_id);
        await ctx.reply(response, { parse_mode: 'Markdown' });

        // Журналируем запрос
        log(`[SupportBot] Запрос от ${ctx.from.id}: ${question.substring(0, 50)}${question.length > 50 ? '...' : ''}`, 'telegram');

      } catch (error) {
        log(`Ошибка при обработке запроса поддержки: ${error}`, 'telegram');
        await ctx.telegram.deleteMessage(ctx.chat.id, processingMessage.message_id);
        await ctx.reply('Произошла ошибка при обработке вашего запроса. Пожалуйста, попробуйте позже.');
      }
    });
  }

  /**
   * Активирует режим технической поддержки
   */
  private async activateTechSupportMode(ctx: SupportBotContext) {
    if (!this.aiInitialized) {
      return ctx.reply(
        'К сожалению, система технической поддержки временно недоступна. Пожалуйста, попробуйте позже или обратитесь к администратору.'
      );
    }

    // Обновляем сессию
    ctx.session = {
      ...ctx.session,
      history: [
        {
          role: 'system',
          content: `Ты - бот технической поддержки игры "БОГ ДИСЦИПЛИНЫ". Эта игра - геймифицированная система управления задачами, которая помогает пользователям повышать продуктивность. 
          
          Основные функции игры:
          - Создание и управление задачами
          - Система достижений и наград
          - Дуэли между пользователями
          - Виртуальный кошелек с монетами
          - Реферальная система
          
          Отвечай на технические вопросы пользователей кратко, но информативно. Если не знаешь ответ на какой-то конкретный вопрос, предложи обратиться в поддержку.
          Общайся дружелюбно и грамотно на языке, на котором задан вопрос.`
        }
      ]
    };

    await ctx.reply(
      '💻 Режим технической поддержки активирован!\n\n' +
      'Вы можете задать мне любой технический вопрос о работе приложения, и я постараюсь помочь вам.\n\n' +
      'Например:\n' +
      '- Как исправить ошибку при создании задачи?\n' +
      '- Не отображается статистика\n' +
      '- Как настроить уведомления?'
    );
  }

  /**
   * Активирует режим информации об игре
   */
  private async activateGameInfoMode(ctx: SupportBotContext) {
    if (!this.aiInitialized) {
      return ctx.reply(
        'К сожалению, система информации об игре временно недоступна. Пожалуйста, попробуйте позже или обратитесь к администратору.'
      );
    }

    // Обновляем сессию
    ctx.session = {
      ...ctx.session,
      history: [
        {
          role: 'system',
          content: `Ты - консультант по игре "БОГ ДИСЦИПЛИНЫ". Твоя задача - объяснять правила и функции игры, помогать пользователям разобраться в механиках.
          
          Основные разделы игры:
          1. Задачи - создание, редактирование и выполнение задач для получения монет и опыта
          2. Достижения - система наград за выполнение различных условий
          3. Дуэли - соревнования между игроками
          4. Магазин - покупка виртуальных предметов за монеты
          5. Профиль - просмотр статистики и достижений
          6. Реферальная система - приглашение друзей
          
          Давай подробные объяснения о разделах и механиках игры. Помогай пользователям понять, как максимально эффективно использовать игру для повышения продуктивности.
          Общайся увлекательно, с энтузиазмом, но при этом информативно. Отвечай на языке, на котором задан вопрос.`
        }
      ]
    };

    await ctx.reply(
      '🎮 Режим информации об игре активирован!\n\n' +
      'Вы можете задать мне любой вопрос о функциях и механиках игры, и я подробно расскажу о них.\n\n' +
      'Например:\n' +
      '- Как работает система достижений?\n' +
      '- Как участвовать в дуэлях?\n' +
      '- Что можно купить в магазине?'
    );
  }

  /**
   * Запускает бота
   */
  public async start(): Promise<boolean> {
    // Проверяем, что токен бота определен и бот инициализирован
    if (!process.env.SUPPORT_BOT_TOKEN || !this.bot) {
      console.log('SUPPORT_BOT_TOKEN не найден. Бот поддержки не будет запущен.');
      log('SUPPORT_BOT_TOKEN не найден. Бот поддержки не будет запущен.', 'telegram');
      return false;
    }

    try {
      console.log('DEBUG: Попытка запуска бота поддержки...');
      log('DEBUG: Попытка запуска бота поддержки...', 'telegram');

      // Получаем информацию о боте
      if (!this.bot || !this.bot.telegram) {
        console.log('DEBUG: Бот или его telegram API не инициализирован');
        log('DEBUG: Бот или его telegram API не инициализирован', 'telegram');
        return false;
      }

      try {
        console.log('DEBUG: Вызываем this.bot.telegram.getMe()');
        log('DEBUG: Вызываем this.bot.telegram.getMe()', 'telegram');
        const botInfo = await this.bot.telegram.getMe();
        this.botUsername = botInfo.username;
        
        console.log(`DEBUG: Получена информация о боте: @${botInfo.username}`);
        log(`DEBUG: Получена информация о боте поддержки: @${botInfo.username}`, 'telegram');

        // Запускаем бота
        console.log('DEBUG: Запуск бота поддержки в режиме long polling...');
        log('DEBUG: Запуск бота поддержки в режиме long polling...', 'telegram');
        
        await this.bot.launch();

        console.log(`DEBUG: Бот поддержки @${botInfo.username} успешно запущен!`);
        log(`DEBUG: Бот поддержки @${botInfo.username} успешно запущен!`, 'telegram');
        return true;
      } catch (innerError) {
        console.error('DEBUG: Ошибка при получении информации о боте или его запуске:', innerError);
        log(`DEBUG: Ошибка при получении информации о боте или его запуске: ${innerError}`, 'telegram');
        return false;
      }
    } catch (error) {
      console.error('Ошибка при запуске бота поддержки:', error);
      log(`Ошибка при запуске бота поддержки: ${error}`, 'telegram');
      return false;
    }
  }

  /**
   * Останавливает бота
   */
  public stop(): void {
    if (this.bot) {
      this.bot.stop();
      console.log('Бот поддержки остановлен');
      log('Бот поддержки остановлен', 'telegram');
    }
  }
}

// Создаем и экспортируем экземпляр бота
const supportBot = new SupportBot();
export default supportBot;