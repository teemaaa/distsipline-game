import telegramBot from './bot';
import { log } from '../vite';
import { storage } from '../storage';

async function testNotificationWithButton() {
  try {
    // Получаем созданную тестовую задачу
    const task = await storage.getTaskById(97);
    
    if (!task) {
      console.error('Тестовая задача не найдена');
      return;
    }
    
    // Отправляем тестовое уведомление
    const message = `🧪 *Тестовое уведомление*\n\n` +
      `Задача: "${task.title}"\n` +
      `Приоритет: ${task.priority}\n` +
      `Дедлайн: ${new Date(task.deadline).toLocaleString('ru-RU')}\n\n` +
      `Нажмите кнопку ниже, чтобы отметить задачу как выполненную.`;
    
    // Используем ID 123456789 для тестирования
    const result = await telegramBot.sendNotificationWithCompleteButton('123456789', message, task.id);
    
    console.log(`Результат отправки тестового уведомления: ${result ? 'успешно' : 'неудачно'}`);
  } catch (error) {
    console.error('Ошибка при тестировании отправки уведомления:', error);
  }
}

// Запускаем тест
testNotificationWithButton();