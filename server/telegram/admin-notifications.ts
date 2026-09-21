
import telegramBot from './admin-bot.ts';
import { Task } from '@shared/schema';
import { log } from '../vite';

class AdminNotificationService {

  async sendAdminNotificationWithCompleteButton(userIds: Array<string>, message: string, taskId: number): Promise<boolean> {
    try {
      return await telegramBot.sendAdminNotificationWithCompleteButton(userIds, message, taskId);
    } catch (error) {
      log(`Ошибка при отправке уведомления с кнопкой администраторам ${userIds}: ${error}`, 'notifications');
      return false;
    }
  }

  async sendNotification(userIds: Array<string>, message: string): Promise<boolean> {
    try {
      return await telegramBot.sendNotification(userIds, message);
    } catch (error) {
      log(`Ошибка при отправке уведомления администраторам ${userIds}: ${error}`, 'notifications');
      return false;
    }
  }

}

export default new AdminNotificationService();
