// Миграция для добавления поля skipLevelReset в таблицу users
import { db } from '../server/db.js';
import { sql } from 'drizzle-orm';

async function main() {
  try {
    console.log('Начинаем миграцию: добавление поля skipLevelReset в таблицу users');
    
    // Проверяем существование столбца
    const columnExists = await db.execute(sql`
      SELECT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'users' AND column_name = 'skipLevelReset'
      ) as exists;
    `);
    
    // Если столбец не существует, добавляем его
    if (!columnExists[0]?.exists) {
      await db.execute(sql`
        ALTER TABLE users 
        ADD COLUMN "skipLevelReset" BOOLEAN NOT NULL DEFAULT FALSE;
      `);
      console.log('Столбец skipLevelReset успешно добавлен в таблицу users');
    } else {
      console.log('Столбец skipLevelReset уже существует в таблице users');
    }
    
    console.log('Миграция успешно завершена');
  } catch (error) {
    console.error('Ошибка при выполнении миграции:', error);
    throw error;
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Ошибка в скрипте миграции:', error);
    process.exit(1);
  });