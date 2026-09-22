import fs from 'fs';
import pg from 'pg';

const envContent = fs.readFileSync('/var/www/TelegramProfileSync/.env', 'utf8');
const match = envContent.match(/DATABASE_URL=["']?([^"'\n\r]+)["']?/);

if (!match) {
  console.error('DATABASE_URL не найден в .env');
  process.exit(1);
}

const connectionString = match[1];
const pool = new pg.Pool({ connectionString });

async function findUser() {
  try {
    const res = await pool.query(`
      SELECT u.telegram_id, u.username, u.first_name, u.level, u.first_level_demo_days, u.all_levels_unlocked, u.created_at,
             COUNT(t.id) as task_count,
             COUNT(CASE WHEN t.completed = true THEN 1 END) as completed_count,
             COUNT(CASE WHEN t.completed = false OR t.completed IS NULL THEN 1 END) as active_count
      FROM users u
      LEFT JOIN tasks t ON t.user_id = u.telegram_id
      WHERE u.level = 1
      GROUP BY u.telegram_id, u.username, u.first_name, u.level, u.first_level_demo_days, u.all_levels_unlocked, u.created_at
      HAVING COUNT(t.id) BETWEEN 4 AND 8
      ORDER BY u.created_at DESC;
    `);

    console.log('Найденные кандидаты со скриншота:');
    console.table(res.rows);
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('Ошибка запроса:', err.message);
    await pool.end();
    process.exit(1);
  }
}

findUser();
