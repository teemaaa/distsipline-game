import pg from 'pg';
import dotenv from 'dotenv';

const { Pool } = pg;
dotenv.config();

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    // Проверяем, существует ли уже колонка allLevelsUnlocked в таблице users
    const checkColumnQuery = `
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'users' 
      AND column_name = 'allLevelsUnlocked';
    `;
    
    const columnCheck = await pool.query(checkColumnQuery);
    
    // Если колонка еще не существует, добавляем ее
    if (columnCheck.rows.length === 0) {
      console.log('Добавление колонки allLevelsUnlocked в таблицу users...');
      
      const addColumnQuery = `
        ALTER TABLE users 
        ADD COLUMN "allLevelsUnlocked" BOOLEAN NOT NULL DEFAULT FALSE;
      `;
      
      await pool.query(addColumnQuery);
      console.log('Колонка allLevelsUnlocked успешно добавлена.');
    } else {
      console.log('Колонка allLevelsUnlocked уже существует в таблице users.');
    }

    console.log('Миграция успешно выполнена!');
  } catch (error) {
    console.error('Ошибка при выполнении миграции:', error);
  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error('Неперехваченная ошибка:', err);
  process.exit(1);
});