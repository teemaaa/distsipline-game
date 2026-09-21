import pg from 'pg';
const { Pool } = pg;
import dotenv from "dotenv";

dotenv.config();

async function main() {
  try {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    
    console.log("Успешное подключение к базе данных");

    // Список достижений, которые нужно удалить
    const achievementsToRemove = [
      "Первое знакомство",
      "Вечерняя сова", 
      "Ранняя пташка",
      "Трудолюбивый"
    ];

    const achievementsPlaceholders = achievementsToRemove.map((_, i) => `$${i + 1}`).join(', ');

    // Удаляем связанные записи из user_achievements
    const deleteUserAchievementsQuery = `
      DELETE FROM user_achievements 
      WHERE "achievementId" IN (
        SELECT id FROM achievements WHERE name IN (${achievementsPlaceholders})
      )
    `;
    await pool.query(deleteUserAchievementsQuery, achievementsToRemove);
    console.log("Удалены записи из user_achievements для указанных достижений");

    // Удаляем сами достижения
    const deleteAchievementsQuery = `
      DELETE FROM achievements 
      WHERE name IN (${achievementsPlaceholders})
    `;
    await pool.query(deleteAchievementsQuery, achievementsToRemove);
    console.log("Достижения успешно удалены из таблицы achievements");

    await pool.end();
    console.log("Миграция успешно завершена");
  } catch (error) {
    console.error("Ошибка при выполнении миграции:", error);
    process.exit(1);
  }
}

// Запуск скрипта
main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Критическая ошибка:", error);
    process.exit(1);
  });