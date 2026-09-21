import { db } from "../server/db.js";
import { sql } from "drizzle-orm";

async function main() {
  console.log('Начало обновления уровней игры...');

  try {
    // 1. Добавляем колонки tasks_per_day и coins_cost, если их нет
    await db.execute(sql`
      DO $$ 
      BEGIN 
        BEGIN
          ALTER TABLE game_levels 
          ADD COLUMN "tasks_per_day" INTEGER NOT NULL DEFAULT 1;
        EXCEPTION
          WHEN duplicate_column THEN 
            RAISE NOTICE 'Колонка tasks_per_day уже существует в таблице game_levels';
        END;

        BEGIN
          ALTER TABLE game_levels 
          ADD COLUMN "coins_cost" INTEGER NOT NULL DEFAULT 0;
        EXCEPTION
          WHEN duplicate_column THEN 
            RAISE NOTICE 'Колонка coins_cost уже существует в таблице game_levels';
        END;
      END $$;
    `);

    console.log('Схема уровней обновлена');

    // 2. Обновляем уровни
    const levelData = [];

    for (let i = 1; i <= 10; i++) {
      const days_required = i * 7; // Увеличиваем на 7 дней каждый уровень
      const tasks_per_day = i; // Увеличиваем на 1 задачу в день каждый уровень
      const coins_cost = i > 1 ? (i - 1) * 250 : 0; // Стоимость покупки, для первого уровня бесплатно

      // Названия и описания для уровней
      const levelNames = [
        'Новичок',
        'Исследователь',
        'Систематик',
        'Организатор',
        'Эффективный планировщик',
        'Мастер времени',
        'Супер-организатор',
        'Стратег продуктивности',
        'Лидер продуктивности',
        'Гуру продуктивности',
      ];

      const levelDescriptions = [
        'Начните свой путь к продуктивности. Выполняйте по 1 задаче каждый день в течение 7 дней.',
        'Исследуйте различные функции приложения. Выполняйте по 2 задачи каждый день в течение 14 дней.',
        'Создавайте и выполняйте по 3 задачи ежедневно в течение 21 дня. Освойте настройку приоритетов.',
        'Сформируйте привычку ежедневно выполнять по 4 задачи в течение 28 дней. Научитесь планировать.',
        'Выполняйте по 5 задач ежедневно в течение 35 дней. Освойте командные дуэли.',
        'Выполняйте по 6 задач каждый день в течение 42 дней. Научитесь завершать сложные задачи.',
        'Выполняйте по 7 задач ежедневно в течение 49 дней. Помогите другим улучшить продуктивность.',
        'Выполняйте по 8 задач каждый день в течение 56 дней. Поддерживайте высокую эффективность.',
        'Выполняйте по 9 задач ежедневно в течение 63 дней. Станьте примером для других пользователей.',
        'Длительность 10 недель (70 дней). Выполняйте по 10 задач каждый день. Достигните вершины ',
      ];

      const name = levelNames[i - 1] || `Уровень ${i}`;
      const description = levelDescriptions[i - 1] || `Выполняйте по ${i} задач каждый день в течение ${days_required} дней.`;
      const points_reward = i * 100; // Увеличиваем награду за уровень

      levelData.push({
        level: i,
        name,
        description,
        days_required,
        tasks_per_day,
        points_reward,
        coins_cost
      });
    }

    // Сначала проверяем, существуют ли уровни
    const existingLevels = await db.execute(sql`SELECT level FROM game_levels`);

    if (existingLevels.rows.length > 0) {
      // Обновляем существующие уровни
      for (const level of levelData) {
        await db.execute(sql`
          UPDATE game_levels
          SET 
            name = ${level.name},
            description = ${level.description},
            days_required = ${level.days_required},
            tasks_per_day = ${level.tasks_per_day},
            points_reward = ${level.points_reward},
            coins_cost = ${level.coins_cost}
          WHERE level = ${level.level}
        `);
        console.log(`Уровень ${level.level} обновлен: ${level.name}, ${level.days_required} дней, ${level.tasks_per_day} задач в день, стоимость ${level.coins_cost} монет`);
      }
    } else {
      // Вставляем новые уровни
      for (const level of levelData) {
        await db.execute(sql`
          INSERT INTO game_levels (level, name, description, days_required, tasks_per_day, points_reward, coins_cost, is_active)
          VALUES (
            ${level.level},
            ${level.name},
            ${level.description},
            ${level.days_required},
            ${level.tasks_per_day},
            ${level.points_reward},
            ${level.coins_cost},
            true
          )
        `);
        console.log(`Уровень ${level.level} создан: ${level.name}, ${level.days_required} дней, ${level.tasks_per_day} задач в день, стоимость ${level.coins_cost} монет`);
      }
    }

    console.log('Уровни игры успешно обновлены!');
  } catch (error) {
    console.error('Ошибка при обновлении уровней игры:', error);
  }
}

main().catch(console.error);