import { Context, Markup, Telegraf, session } from 'telegraf';
import { storage } from '../storage';
import { extractTelegramIdFromReferral, generateReferralCode, generateReferralLink } from '@shared/utils';
import { log } from '../vite';
import axios from 'axios';
import {message} from "telegraf/filters";
import fs from "fs";
import path from "path";
import {fileURLToPath} from "url";
import { Readable } from 'stream';
import { finished } from 'stream/promises';

// Определяем тип для контекста сессии
interface BotContext extends Context {
  session?: {
    referrerId?: string | null;
    editingPostId?: number | null;
  };
}

// Константы для callback-данных
const POST_ID_PREFIX_DEL = 'post_id_del:';
const POST_ID_PREFIX_PIN = 'post_id_pin:';
const POST_ID_PREFIX_EDIT = 'post_id_edit:';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (!fs.existsSync(path.join(__dirname, 'uploads'))) {
  fs.mkdirSync(path.join(__dirname, 'uploads'), { recursive: true });
}

class BlogTelegramBot {
  private bot: Telegraf<BotContext>;
  private botUsername: string = '';

  constructor() {
    if (!process.env.BLOG_BOT_TOKEN) {
      throw new Error('BLOG_BOT_TOKEN не указан в переменных окружения');
    }

    try {
      this.bot = new Telegraf<BotContext>(process.env.BLOG_BOT_TOKEN);
      console.log('[TELEGRAM] Админ бот успешно инициализирован');
    } catch (error) {
      console.error('[TELEGRAM] Ошибка при инициализации админ бота:', error);
      throw error;
    }

    // Включаем сессию для хранения данных пользователя
    this.bot.use(session({
      defaultSession: () => ({referrerId: null, editingPostId: null})
    }));

    // Настраиваем команды и действия
    this.setupCommands();
    this.setupActions();
  }

  private async downloadFile(url, fileName) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Ошибка: ${response.statusText}`);

    const destination = `${__dirname}/uploads/${fileName}`;
    const fileStream = fs.createWriteStream(destination);

    // Превращаем тело ответа в поток и записываем в файл
    await finished(Readable.fromWeb(response.body).pipe(fileStream));
    console.log('Файл успешно сохранен!');
  }

  private getFormattedText(entities, messageText) {
    let formattedText = '';
    let lastIndex = 0;
    if (!entities) {
      formattedText = messageText;
    } else {
      entities.forEach(entity => {
        formattedText += messageText.substring(lastIndex, entity.offset);
        const entityText = messageText.substring(entity.offset, entity.offset + entity.length);
        switch (entity.type) {
          case 'bold':
            formattedText += `**${entityText.trim()}**`; // MarkdownV2
            break;
          case 'italic':
            formattedText += `_${entityText.trim()}_`; // MarkdownV2
            break;
          case 'strikethrough':
            formattedText += `~~${entityText.trim()}~~`; // MarkdownV2
            break;
          case 'underline':
            formattedText += `__${entityText.trim()}__`; // MarkdownV2 (иногда _ _ вместо __)
            break;
          case 'code':
            formattedText += ``` ${entityText.trim()} `` `; // Однострочный код (MarkdownV2)
            break;
          case 'pre': // Для моноширинных блоков с языком
            // Для 'pre' нужно извлечь и язык, если он есть
            formattedText += `\`\`\`${entity.language || ''}\n${entityText}\n\`\`\``;
            break;
          case 'text_link':
            // Для ссылок нужно специальное форматирование
            formattedText += `[${entityText.trim()}](${entity.url})`;
            break;
          case 'url':
            // Для ссылок нужно специальное форматирование
            formattedText += `[${entityText.trim()}](${entityText.trim()})`;
            break;
          case 'phone_number':
            // Для ссылок нужно специальное форматирование
            formattedText += `[${entityText.trim()}](tel:${entityText.trim()})`;
            break;
          // Добавьте другие типы по мере необходимости (mention, hashtag, etc.)
          default:
            formattedText += entityText;
        }
        lastIndex = entity.offset + entity.length;
      })
    }
    formattedText = formattedText.replaceAll("\n", "  \n");
    return formattedText;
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
          Используйте этот бот для публикации постов блога создателя игры "Бог дисциплины"`,
      );
      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при обработке команды /start:`, error);
        log(`[TELEGRAM] Ошибка при обработке команды /start: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке команды. Пожалуйста, попробуйте позже.');
      }
    });

        this.bot.command('cancel', async (ctx) => {
      if (ctx.session) {
        ctx.session.editingPostId = null;
      }
      await ctx.reply('Редактирование отменено.');
    });

    this.bot.on(message('text'), async (ctx) => {
      try {
        console.log(`[TELEGRAM] Получено текстовое сообщение от пользователя ID: ${ctx.from.id}`);
        log(`[TELEGRAM] Получено текстовое сообщение от пользователя ID: ${ctx.from.id}`, 'telegram');

        const telegramId = ctx.from.id.toString();

        let user = await storage.getAdminByTelegramId(telegramId);
        if (!user) {
          await ctx.reply('У вас нет статуса администратора. Публикация запрещена');
          return;
        }

        const text = ctx.message.text;
        const entities = ctx.message.entities;
        const formattedText = this.getFormattedText(entities, text);

        // Режим редактирования существующего поста
        if (ctx.session?.editingPostId) {
          const editPostId = ctx.session.editingPostId;
          ctx.session.editingPostId = null;

          const updatingMsg = await ctx.reply("Обновление текста поста...");
          await (storage as any).updateBlogPostText(editPostId, formattedText);
          await ctx.deleteMessage(updatingMsg.message_id);

          await ctx.reply(`✅ Текст поста #${editPostId} успешно обновлен!`);
          return;
        }

        const message_id = ctx.message.message_id;
        const date = new Date();

        const sentLoadingMessage = await ctx.reply("Текст загружается для публикации. Пожалуйста подождите...");

        await storage.publicBlogPost({message_id, text: formattedText, date});

        await ctx.deleteMessage(sentLoadingMessage.message_id);

        await this.sendAdminNotificationWithCompleteButton([telegramId], `Пост "${text.slice(0, 20) + '...'}" успешно опубликован`, message_id);

      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при получении текстового сообщения в блог:`, error);
        log(`[TELEGRAM] Ошибка при получении текстового сообщения в блог: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке сообщения. Пожалуйста, попробуйте позже.');
      }
    });

    this.bot.on(message('photo'), async (ctx) => {
      try {
        console.log(`[TELEGRAM] Получено изображение от пользователя ID: ${ctx.from.id}`);
        log(`[TELEGRAM] Получено изображение от пользователя ID: ${ctx.from.id}`, 'telegram');

        const telegramId = ctx.from.id.toString();

        let user = await storage.getAdminByTelegramId(telegramId);
        if (!user) {
          await ctx.reply(
            `У вас нет статуса администратора. Публикация запрещена`
          );
          return;
        }
        const text = ctx.message.caption;
        const entities = ctx.message.caption_entities;
        const fileId = ctx.message.photo.pop().file_id;
        const message_id = ctx.message.message_id;
        const date = new Date();
        const media_group_id = ctx.message.media_group_id;

        const formattedText = this.getFormattedText(entities, text);

        const sentLoadingMessage = await ctx.reply("Изображение загружается для публикации. Пожалуйста подождите...");


        const fileTemplateLink = await ctx.telegram.getFileLink(fileId);
        const image = `${fileId}.${fileTemplateLink.href.split('.').reverse()[0]}`;

        await this.downloadFile(fileTemplateLink, image);

        await storage.publicBlogPost({message_id, text: formattedText, media_group_id, image, date});

        await ctx.deleteMessage(sentLoadingMessage.message_id);

        await this.sendAdminNotificationWithCompleteButton([telegramId], `Пост "${text.slice(0, 20) + '...'}" с изображением успешно опубликован`, message_id);


      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при получении изображения в блог:`, error);
        log(`[TELEGRAM] Ошибка при получении изображения в блог: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке сообщения. Пожалуйста, попробуйте позже.');
      }
    });

    this.bot.on(message('video'), async (ctx) => {
      try {
        console.log(`[TELEGRAM] Получено видео от пользователя ID: ${ctx.from.id}`);
        log(`[TELEGRAM] Получено видео от пользователя ID: ${ctx.from.id}`, 'telegram');

        const telegramId = ctx.from.id.toString();

        let user = await storage.getAdminByTelegramId(telegramId);
        if (!user) {
          await ctx.reply(
            `У вас нет статуса администратора. Публикация запрещена`
          );
          return;
        }
        const text = ctx.message.caption;
        const entities = ctx.message.caption_entities;
        const fileId = ctx.message.video.file_id;
        const message_id = ctx.message.message_id;
        const date = new Date();
        const media_group_id = ctx.message.media_group_id;

        const formattedText = this.getFormattedText(entities, text);

        const sentLoadingMessage = await ctx.reply("Видео загружается для публикации. Пожалуйста подождите...");


        const fileTemplateLink = await ctx.telegram.getFileLink(fileId);
        const video = `${fileId}.${fileTemplateLink.href.split('.').reverse()[0]}`;

        await this.downloadFile(fileTemplateLink, video);

        await storage.publicBlogPost({message_id, text: formattedText, media_group_id, video, date});

        await ctx.deleteMessage(sentLoadingMessage.message_id);

        await this.sendAdminNotificationWithCompleteButton([telegramId], `Пост "${text.slice(0, 20) + '...'}" с видео успешно опубликован`, message_id);


      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при получении видео в блог:`, error);
        log(`[TELEGRAM] Ошибка при получении видео в блог: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке сообщения. Пожалуйста, попробуйте позже.');
      }
    });

    this.bot.on(message('video_note'), async (ctx) => {
      try {
        console.log(`[TELEGRAM] Получен кружочек от пользователя ID: ${ctx.from.id}`);
        log(`[TELEGRAM] Получен кружочек от пользователя ID: ${ctx.from.id}`, 'telegram');

        const telegramId = ctx.from.id.toString();

        let user = await storage.getAdminByTelegramId(telegramId);
        if (!user) {
          await ctx.reply(
            `У вас нет статуса администратора. Публикация запрещена`
          );
          return;
        }

        const fileId = ctx.message.video_note.file_id;
        const message_id = ctx.message.message_id;
        const date = new Date();

        const sentLoadingMessage = await ctx.reply("Пост загружается для публикации. Пожалуйста подождите...");


        const fileTemplateLink = await ctx.telegram.getFileLink(fileId);
        const video_note = `${fileId}.${fileTemplateLink.href.split('.').reverse()[0]}`;

        await this.downloadFile(fileTemplateLink, video_note);

        await storage.publicBlogPost({message_id, video_note, date});

        await ctx.deleteMessage(sentLoadingMessage.message_id);

        await this.sendAdminNotificationWithCompleteButton([telegramId], `Пост с кружочком успешно опубликован`, message_id);


      } catch (error) {
        console.error(`[TELEGRAM] Ошибка при получении кружочка в блог:`, error);
        log(`[TELEGRAM] Ошибка при получении кружочка в блог: ${error}`, 'telegram');
        await ctx.reply('Произошла ошибка при обработке сообщения. Пожалуйста, попробуйте позже.');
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

  private setupActions() {
    // Обработчик действия "Удалить"
    this.bot.action(new RegExp(`^${POST_ID_PREFIX_DEL}(\\d+)$`), async (ctx) => {
      try {
        const postId = parseInt(ctx.match[1]);
        const sentLoadingMessage = await ctx.reply("Пост удаляется. Пожалуйста подождите...");
        await storage.deleteBlogPost(postId);
        await ctx.deleteMessage( sentLoadingMessage.message_id);
        await this.bot.telegram.deleteMessage(sentLoadingMessage.chat.id, postId);
        const callbackMessage = ctx.callbackQuery.message;
        await this.bot.telegram.deleteMessage(callbackMessage.chat.id, callbackMessage.message_id);

      } catch (error) {
        console.error('[TELEGRAM] Ошибка при обработке удаления поста:', error);
        await ctx.answerCbQuery('Произошла ошибка при обработке удаления поста. Пожалуйста, попробуйте позже.');
        await ctx.reply('Произошла ошибка при обработке удаления поста. Пожалуйста, попробуйте позже.');
        return false;
      }
      return true;
    });

    // Обработчик действия "Редактировать"
    this.bot.action(new RegExp(`^${POST_ID_PREFIX_EDIT}(\\d+)$`), async (ctx) => {
      try {
        const postId = parseInt(ctx.match[1]);
        if (!ctx.session) {
          ctx.session = {};
        }
        ctx.session.editingPostId = postId;
        await ctx.answerCbQuery();
        await ctx.reply(
          `✏️ Вы выбрали редактирование поста #${postId}.\n\nОтправьте в ответ новый текст сообщения (со всеми нужными выделениями и форматированием).\n\nДля отмены введите /cancel.`
        );
      } catch (error) {
        console.error('[TELEGRAM] Ошибка при переходе в режим редактирования:', error);
        await ctx.answerCbQuery('Произошла ошибка при запуске редактирования.');
      }
      return true;
    });

    // Обработчик действия "Закрепить"
    this.bot.action(new RegExp(`^${POST_ID_PREFIX_PIN}(\\d+)$`), async (ctx) => {
      try {
        const postId = parseInt(ctx.match[1]);
        const sentLoadingMessage = await ctx.reply("Пост закрепляется. Пожалуйста подождите...");
        const pinned = await storage.pinBlogPost(postId);
        await ctx.deleteMessage( sentLoadingMessage.message_id);
        const callbackMessage = ctx.callbackQuery.message;
        const keyboard = Markup.inlineKeyboard([
          [
            Markup.button.callback('❌ Удалить', `${POST_ID_PREFIX_DEL}${postId}`),
            Markup.button.callback(pinned ? '📌 Открепить' : '📌 Закрепить', `${POST_ID_PREFIX_PIN}${postId}`)
          ],
          [
            Markup.button.callback('✏️ Редактировать', `${POST_ID_PREFIX_EDIT}${postId}`)
          ]
        ]);
        await ctx.editMessageText(
          callbackMessage.text,
          { parse_mode: 'Markdown', ...keyboard }
        );

      } catch (error) {
        console.error('[TELEGRAM] Ошибка при обработке закрепления поста:', error);
        await ctx.answerCbQuery('Произошла ошибка при обработке закрепления поста. Пожалуйста, попробуйте позже.');
        await ctx.reply('Произошла ошибка при обработке закрепления поста. Пожалуйста, попробуйте позже.');
        return false;
      }
      return true;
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

  public async sendAdminNotificationWithCompleteButton(userIds: Array<string>, message: string, postId: number): Promise<boolean> {
      for (let i = 0; i < userIds.length; i++) {
        try {
        const keyboard = Markup.inlineKeyboard([
          [
            Markup.button.callback('❌ Удалить', `${POST_ID_PREFIX_DEL}${postId}`),
            Markup.button.callback('📌 Закрепить', `${POST_ID_PREFIX_PIN}${postId}`)
          ],
          [
            Markup.button.callback('✏️ Редактировать', `${POST_ID_PREFIX_EDIT}${postId}`)
          ]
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
const blogTelegramBot = new BlogTelegramBot();

// Export the instance and startTelegramServices function
export default blogTelegramBot;

export async function startBlogTelegramServices() {
  try {
    if (!process.env.BLOG_BOT_TOKEN) {
      log('BLOG_BOT_TOKEN не найден. Telegram сервисы не будут запущены.', 'telegram');
      return;
    }

    console.log('Инициализация Blog Telegram сервисов...');
    log('Инициализация Blog Telegram сервисов...', 'telegram');

    await blogTelegramBot.start();

    return true;
  } catch (error) {
    console.error('Ошибка при запуске Blog Telegram сервисов:', error);
    log(`Ошибка при запуске Blog Telegram сервисов: ${error}`, 'telegram');
    return false;
  }
}