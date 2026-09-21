import { db } from '../server/db.js';
import { users } from '../shared/schema.js';

async function main() {
  try {
    console.log('Начало обновления балансов пользователей...');
    
    // Получаем всех пользователей
    const allUsers = await db.select().from(users);
    console.log(`Найдено ${allUsers.length} пользователей`);
    
    // Создаем общую транзакцию для обновления
    for (const user of allUsers) {
      // Обновляем баланс каждого пользователя, добавляя 100 рублей
      await db.update(users)
        .set({ rubles: (user.rubles || 0) + 100 })
        .where(users.telegram_id.equals(user.telegram_id));
      
      console.log(`Пользователю ${user.username} (ID: ${user.telegram_id}) добавлено 100 рублей. Новый баланс: ${(user.rubles || 0) + 100} ₽`);
    }
    
    console.log('Обновление балансов пользователей успешно завершено!');
  } catch (error) {
    console.error('Ошибка при обновлении балансов пользователей:', error);
  } finally {
    process.exit(0);
  }
}

main();