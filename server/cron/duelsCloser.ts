import cron from 'node-cron';
import { db } from '../db';
import { duels } from '@shared/schema';
import { and, lte, inArray } from 'drizzle-orm';
import { log } from '../vite';
import { storage } from '../storage';

/**
 * Автоматически закрывает дуэли, у которых истек срок (ends_at <= NOW)
 * Запускается каждые 10 минут
 */
export function scheduleDuelClosingTask() {
  cron.schedule('*/10 * * * *', async () => {
    try {
      log('Запуск автоматической проверки закрытия дуэлей', 'cron');
      await closeExpiredDuels();
    } catch (error) {
      log(`Ошибка при автоматическом закрытии дуэлей: ${error}`, 'cron');
    }
  });
}

/**
 * Находит все активные дуэли с истекшим сроком и закрывает их
 */
export async function closeExpiredDuels() {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  
  // Находим все активные дуэли с истекшим сроком
  const expiredDuels = await db
    .select()
    .from(duels)
    .where(
      and(
        // Дуэли со статусом 'open' или 'in_progress'
        inArray(duels.status, ['open', 'in_progress']),
        // Где срок окончания меньше или равен текущему моменту
        lte(duels.ends_at, now)
      )
    );

  if (expiredDuels.length === 0) {
    log('Нет дуэлей для автоматического закрытия', 'cron');
    return;
  }

  log(`Найдено ${expiredDuels.length} дуэлей для автоматического закрытия`, 'cron');

  // Закрываем каждую просроченную дуэль
  for (const duel of expiredDuels) {
    try {
      log(`Автоматическое закрытие дуэли ID=${duel.id} по истечению времени (${duel.ends_at})`, 'cron');
      await storage.completeDuel(duel.id);
      log(`Дуэль ID=${duel.id} успешно закрыта автоматически`, 'cron');
    } catch (error) {
      log(`Ошибка при закрытии дуэли ID=${duel.id}: ${error}`, 'cron');
    }
  }
}