// Скрипт для обновления схемы достижений и добавления новых достижений
// с разными уровнями доступа

import { db } from "../server/db.js";
import { sql } from "drizzle-orm";

async function main() {
  try {
    console.log("Начинаем обновление схемы достижений...");

    // 1. Добавляем новые колонки в таблицу достижений, если их нет
    await db.execute(sql`
      DO $$ 
      BEGIN 
        BEGIN
          ALTER TABLE achievements 
          ADD COLUMN "requiredLevel" INTEGER NOT NULL DEFAULT 1;
        EXCEPTION
          WHEN duplicate_column THEN 
            RAISE NOTICE 'Колонка requiredLevel уже существует в таблице achievements';
        END;

        BEGIN
          ALTER TABLE achievements 
          ADD COLUMN "category" TEXT NOT NULL DEFAULT 'general';
        EXCEPTION
          WHEN duplicate_column THEN 
            RAISE NOTICE 'Колонка category уже существует в таблице achievements';
        END;
      END $$;
    `);

    console.log("Схема обновлена успешно");

    // 2. Удаляем все существующие достижения
    await db.execute(sql`TRUNCATE TABLE user_achievements CASCADE`);
    await db.execute(sql`TRUNCATE TABLE achievements CASCADE`);

    console.log("Старые достижения удалены");

    // 3. Добавляем новые достижения с разными уровнями доступа
    const achievements = [
      // Основные достижения (доступны с 1 уровня)
      {
        name: "Первый уровень",
        description: "Выполните 7 задач",
        icon: "task_alt",
        requiredCount: 7,
        requiredLevel: 1,
        category: "tasks",
        actype: "tasks_completed",
        updateTrigger: "task_completed",
        rewardCoins: 100 // Added specific coin reward
      },
      {
        name: "Трудолюбивый",
        description: "Выполните 20 задач",
        icon: "assignment_turned_in",
        requiredCount: 20,
        requiredLevel: 1,
        category: "tasks"
      },
      {
        name: "Ранняя пташка",
        description: "Выполните 5 задач до 9 утра",
        icon: "wb_sunny",
        requiredCount: 5,
        requiredLevel: 1,
        category: "tasks"
      },
      {
        name: "Стабильность",
        description: "Выполняйте задачи 3 дня подряд",
        icon: "calendar_today",
        requiredCount: 3,
        requiredLevel: 1,
        category: "streaks"
      },

      // Достижения 2 уровня
      {
        name: "Мастер задач",
        description: "Выполните 50 задач",
        icon: "fact_check",
        requiredCount: 50,
        requiredLevel: 2,
        category: "tasks"
      },
      {
        name: "Сова",
        description: "Выполните 10 задач после 10 вечера",
        icon: "dark_mode",
        requiredCount: 10,
        requiredLevel: 2,
        category: "tasks"
      },
      {
        name: "Недельный спринт",
        description: "Выполняйте задачи 7 дней подряд",
        icon: "event_available",
        requiredCount: 7,
        requiredLevel: 2,
        category: "streaks"
      },

      // Достижения 3 уровня
      {
        name: "Чемпион приоритетов",
        description: "Выполните 15 задач с высоким приоритетом",
        icon: "priority_high",
        requiredCount: 15,
        requiredLevel: 3,
        category: "tasks"
      },
      {
        name: "Капитан планирования",
        description: "Создайте 30 задач с дедлайнами",
        icon: "pending_actions",
        requiredCount: 30,
        requiredLevel: 3,
        category: "tasks"
      },
      {
        name: "Дуэлянт",
        description: "Участвуйте в 5 дуэлях",
        icon: "sports_kabaddi",
        requiredCount: 5,
        requiredLevel: 3,
        category: "duels"
      },

      // Достижения 4 уровня
      {
        name: "Профессионал",
        description: "Выполните 100 задач",
        icon: "military_tech",
        requiredCount: 100,
        requiredLevel: 4,
        category: "tasks"
      },
      {
        name: "Двухнедельный марафон",
        description: "Выполняйте задачи 14 дней подряд",
        icon: "run_circle",
        requiredCount: 14,
        requiredLevel: 4,
        category: "streaks"
      },
      {
        name: "Победитель",
        description: "Выиграйте 3 дуэли",
        icon: "emoji_events",
        requiredCount: 3,
        requiredLevel: 4,
        category: "duels"
      },

      // Достижения 5 уровня
      {
        name: "Социальная бабочка",
        description: "Пригласите 5 друзей",
        icon: "diversity_3",
        requiredCount: 5,
        requiredLevel: 5,
        category: "social"
      },
      {
        name: "Командный игрок",
        description: "Участвуйте в 3 командных дуэлях",
        icon: "groups",
        requiredCount: 3,
        requiredLevel: 5,
        category: "duels"
      },
      {
        name: "Месячный марафон",
        description: "Выполняйте задачи 30 дней подряд",
        icon: "marathon",
        requiredCount: 30,
        requiredLevel: 5,
        category: "streaks"
      },

      // Достижения 6-10 уровней
      {
        name: "Лидер команды",
        description: "Выиграйте 5 командных дуэлей",
        icon: "flag",
        requiredCount: 5,
        requiredLevel: 6,
        category: "duels"
      },
      {
        name: "Магнат",
        description: "Заработайте 1000 монет",
        icon: "savings",
        requiredCount: 1000,
        requiredLevel: 7,
        category: "economy"
      },
      {
        name: "Серийный победитель",
        description: "Выиграйте 10 дуэлей подряд",
        icon: "trending_up",
        requiredCount: 10,
        requiredLevel: 8,
        category: "duels"
      },
      {
        name: "Непобедимый",
        description: "Выиграйте 30 дуэлей",
        icon: "shield",
        requiredCount: 30,
        requiredLevel: 9,
        category: "duels"
      },
      {
        name: "Легенда продуктивности",
        description: "Выполните 500 задач",
        icon: "workspace_premium",
        requiredCount: 500,
        requiredLevel: 10,
        category: "tasks"
      }
    ];

    // Вставляем новые достижения
    for (const achievement of achievements) {
      await db.execute(sql`
        INSERT INTO achievements (
                                  name, 
                                  description, 
                                  icon, 
                                  "requiredCount", 
                                  "requiredLevel", 
                                  category, 
                                  actype, 
                                  "updateTrigger"
        )
        VALUES (${achievement.name}, ${achievement.description}, ${achievement.icon}, 
                ${achievement.requiredCount}, ${achievement.requiredLevel}, ${achievement.category}, ${achievement.actype || null}, ${achievement.updateTrigger || null});
      `);
    }

    console.log(`Добавлено ${achievements.length} новых достижений`);
    console.log("Миграция завершена успешно");

  } catch (error) {
    console.error("Ошибка при выполнении миграции:", error);
  }
}

main().then(() => process.exit(0));