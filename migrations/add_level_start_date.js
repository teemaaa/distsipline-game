// Миграция для добавления поля levelStartDate в таблицу user_game_progress
import { db } from '../server/db.js';
import { sql } from 'drizzle-orm';

async function main() {
  console.log('Запуск миграции: добавление поля levelStartDate в таблицу user_game_progress');

  try {
    // Проверяем, существует ли уже поле
    const checkResult = await db.execute(sql`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'user_game_progress' AND column_name = 'levelStartDate'
    `);

    if (checkResult.rows.length === 0) {
      // Добавляем поле levelStartDate в таблицу user_game_progress
      await db.execute(sql`
        ALTER TABLE user_game_progress 
        ADD COLUMN "levelStartDate" TIMESTAMP
      `);
      
      // Устанавливаем значение по умолчанию для существующих записей (дата создания)
      await db.execute(sql`
        UPDATE user_game_progress 
        SET "levelStartDate" = created_at 
        WHERE "levelStartDate" IS NULL
      `);

      console.log('Миграция успешно выполнена: поле levelStartDate добавлено в таблицу user_game_progress');
    } else {
      console.log('Поле levelStartDate уже существует в таблице user_game_progress');
    }
  } catch (error) {
    console.error('Ошибка при выполнении миграции:', error);
    throw error;
  }
}

main()
  .then(() => {
    console.log('Миграция завершена успешно');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Произошла ошибка при выполнении миграции:', error);
    process.exit(1);
  });