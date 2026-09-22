const { db } = require('./server/db');
const { users, tasks } = require('./shared/schema');
const { eq, sql } = require('drizzle-orm');

async function findUser() {
  try {
    // Ищем пользователей на 1 уровне, у которых в районе 5-7 задач
    const res = await db.execute(sql`
      SELECT u.telegram_id, u.username, u.first_name, u.level, u.first_level_demo_days, u.all_levels_unlocked, u.created_at,
             COUNT(t.id) as task_count,
             COUNT(CASE WHEN t.completed = true THEN 1 END) as completed_count
      FROM users u
      LEFT JOIN tasks t ON t.user_id = u.telegram_id
      WHERE u.level = 1
      GROUP BY u.telegram_id, u.username, u.first_name, u.level, u.first_level_demo_days, u.all_levels_unlocked, u.created_at
      HAVING COUNT(t.id) BETWEEN 4 AND 8
      ORDER BY u.created_at DESC;
    `);

    console.log('Найденные кандидаты со скриншота:');
    console.table(res.rows || res);
    process.exit(0);
  } catch (err) {
    console.error('Ошибка поиска:', err.message);
    process.exit(1);
  }
}

findUser();
