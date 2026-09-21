
import telegramBot from './bot';
import { Task } from '@shared/schema';
import { log } from '../vite';

class NotificationService {
  async sendNotification(userId: string, message: string): Promise<boolean> {
    try {
      return await telegramBot.sendNotification(userId, message);
    } catch (error) {
      log(`Ошибка при отправке уведомления пользователю ${userId}: ${error}`, 'notifications');
      return false;
    }
  }

  async sendNotificationWithCompleteButton(userId: string, message: string, taskId: number): Promise<boolean> {
    try {
      return await telegramBot.sendNotificationWithCompleteButton(userId, message, taskId);
    } catch (error) {
      log(`Ошибка при отправке уведомления с кнопкой пользователю ${userId}: ${error}`, 'notifications');
      return false;
    }
  }

  async sendOverdueTasksNotification(userId: string, task: Task): Promise<boolean> {
    const message = `⚠️ *Просрочена задача*\n\n` +
      `Задача "${task.title}" не была выполнена вовремя.\n` +
      `Не забудьте её выполнить до конца дня.\n\n`;

    return this.sendNotification(userId, message);
  }

  async sendTaskReminderNotification(userId: string, task: Task, minutesUntil: number): Promise<boolean> {
    const message = `⏰ *Напоминание о задаче*\n\n` +
      `До выполнения задачи "${task.title}" осталось ${minutesUntil} мин.\n` +
      `Не забудьте выполнить её вовремя!`;

    // Отправляем уведомление с кнопкой "Выполнить"
    return this.sendNotificationWithCompleteButton(userId, message, task.id);
  }

  async sendDailyTasksNotification(userId: string, tasks: Task[]): Promise<boolean> {
    // Для ежедневных уведомлений отправляем каждую задачу отдельным сообщением с кнопкой
    try {
      for (const task of tasks) {
        const message = `📋 *Ваша задача на сегодня:*\n\n` +
          `• ${task.title}${task.deadline ? ` (${new Date(task.deadline).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })})` : ''}`;
        
        await this.sendNotificationWithCompleteButton(userId, message, task.id);
        
        // Делаем небольшую паузу между сообщениями, чтобы не превысить лимиты Telegram
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      return true;
    } catch (error) {
      log(`Ошибка при отправке ежедневных уведомлений о задачах пользователю ${userId}: ${error}`, 'notifications');
      return false;
    }
  }
}

export default new NotificationService();
