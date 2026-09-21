import { db } from "../server/db.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    console.log("Начинаем обновление описаний достижений...");

    // 1. Переименуем достижение "Первые шаги" в "Первый уровень"
    await db.execute(sql`
      UPDATE achievements 
      SET name = 'Первый уровень', 
          description = 'Выполните 7 задач (+100 🪙)',
          "requiredCount" = 7
      WHERE name = 'Первые шаги'
    `);
    
    console.log("Достижение 'Первые шаги' переименовано в 'Первый уровень'");

    // 2. Обновим описания других достижений, добавив информацию о наградах
    const achievementsToUpdate = [
      { name: "Новичок", description: "Выполните 5 задач (+20 🪙)" },
      { name: "Трудолюбивый", description: "Выполните 20 задач (+20 🪙)" },
      { name: "Стабильность", description: "Выполняйте задачи 3 дня подряд (+20 🪙)" },
      { name: "Мастер задач", description: "Выполните 50 задач (+50 🪙)" },
      { name: "Сова", description: "Выполните 10 задач после 10 вечера (+20 🪙)" },
      { name: "Недельный спринт", description: "Выполняйте задачи 7 дней подряд (+30 🪙)" },
      { name: "Чемпион", description: "Выполните 100 задач (+75 🪙)" },
      { name: "Двухнедельный марафон", description: "Выполняйте задачи 14 дней подряд (+50 🪙)" },
      { name: "Планировщик", description: "Создайте 15 задач с уведомлениями (+20 🪙)" },
      { name: "Первая дуэль", description: "Примите участие в дуэли (+20 🪙)" },
      { name: "Социализация", description: "Пригласите 2 друзей (+30 🪙)" },
      { name: "Победитель", description: "Выиграйте 3 дуэли (+40 🪙)" },
      { name: "Социальная бабочка", description: "Пригласите 5 друзей (+50 🪙)" },
      { name: "Командный игрок", description: "Участвуйте в 3 командных дуэлях (+30 🪙)" },
      { name: "Месячный марафон", description: "Выполняйте задачи 30 дней подряд (+100 🪙)" },
      { name: "Лидер команды", description: "Выиграйте 5 командных дуэлей (+75 🪙)" },
      { name: "Магнат", description: "Заработайте 1000 монет (+200 🪙)" }
    ];

    // Обновляем каждое достижение
    for (const achievement of achievementsToUpdate) {
      await db.execute(sql`
        UPDATE achievements 
        SET description = ${achievement.description}
        WHERE name = ${achievement.name}
      `);
      console.log(`Обновлено описание достижения "${achievement.name}"`);
    }

    console.log("Обновление описаний достижений успешно завершено!");
  } catch (error) {
    console.error("Ошибка при обновлении описаний достижений:", error);
  } finally {
    process.exit(0);
  }
}

main();