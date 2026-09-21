import axios from 'axios';
import { log } from '../vite';

class AIService {
  private apiKey: string | undefined;
  private baseURL: string = 'https://openrouter.ai/api/v1';

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY;
  }

  /**
   * Инициализирует сервис AI, проверяя наличие API ключа
   */
  public initialize(): boolean {
    if (!this.apiKey) {
      log('OPENROUTER_API_KEY не найден. Функции AI не будут доступны.', 'ai');
      console.log('OPENROUTER_API_KEY не найден. Функции AI не будут доступны.');
      return false;
    }
    
    log('AI сервис инициализирован с OpenRouter API', 'ai');
    console.log('AI сервис инициализирован с OpenRouter API');
    return true;
  }

  /**
   * Отправляет запрос к OpenRouter API для получения ответа на вопрос
   * @param question Вопрос пользователя
   * @param history История сообщений
   * @returns Ответ от AI или сообщение об ошибке
   */
  public async getResponse(question: string, history: Array<{ role: string, content: string }> = []): Promise<string> {
    if (!this.apiKey) {
      return 'AI сервис не инициализирован. Обратитесь к администратору.';
    }

    try {
      const messages = [
        ...history,
        { role: 'user', content: question }
      ];
      
      const response = await axios.post(
        `${this.baseURL}/chat/completions`,
        {
          model: 'anthropic/claude-3-haiku-20240307',
          messages: messages,
          temperature: 0.7,
          max_tokens: 1000
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${this.apiKey}`,
            'HTTP-Referer': 'https://telegram-profile-sync-kramivan20.replit.app/'
          }
        }
      );

      if (response.data.choices && response.data.choices.length > 0) {
        return response.data.choices[0].message.content;
      } else {
        log('Пустой ответ от OpenRouter API', 'ai');
        return 'Извините, но я не смог получить ответ на ваш вопрос. Попробуйте позднее.';
      }
    } catch (error: any) {
      log(`Ошибка при запросе к OpenRouter API: ${error.message}`, 'ai');
      console.error('Ошибка при запросе к OpenRouter API:', error);
      return 'Извините, произошла ошибка при обработке вашего запроса. Попробуйте позднее.';
    }
  }

  /**
   * Отвечает на технический вопрос
   * @param question Технический вопрос
   * @returns Ответ на технический вопрос
   */
  public async getTechnicalResponse(question: string): Promise<string> {
    const systemPrompt = {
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
    };

    return this.getResponse(question, [systemPrompt as any]);
  }

  /**
   * Отвечает на вопрос о функциях и разделах игры
   * @param question Вопрос о функциях игры
   * @returns Ответ с объяснением функций игры
   */
  public async getGameInfoResponse(question: string): Promise<string> {
    const systemPrompt = {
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
    };

    return this.getResponse(question, [systemPrompt as any]);
  }
}

export const aiService = new AIService();
export default aiService;