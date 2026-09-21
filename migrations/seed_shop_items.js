import 'dotenv/config';
import pg from 'pg';
const { Pool } = pg;

async function main() {
  try {
    console.log('Начинаем заполнение таблиц магазина...');
    
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    
    // Проверка существования таблиц
    const tablesResult = await pool.query(`
      SELECT EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'emojis') as emojis_exist,
             EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public' AND tablename = 'badges') as badges_exist
    `);
    
    const { emojis_exist, badges_exist } = tablesResult.rows[0];
    
    if (!emojis_exist) {
      console.log('Таблица emojis не существует. Запускаем миграцию схемы...');
      // Выполните необходимую миграцию схемы здесь
      await pool.query(`
        CREATE TABLE IF NOT EXISTS emojis (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          symbol TEXT NOT NULL,
          description TEXT,
          price INTEGER NOT NULL DEFAULT 3,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        )
      `);
      console.log('Таблица emojis создана');
    }
    
    if (!badges_exist) {
      console.log('Таблица badges не существует. Запускаем миграцию схемы...');
      // Выполните необходимую миграцию схемы здесь
      await pool.query(`
        CREATE TABLE IF NOT EXISTS badges (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          icon TEXT NOT NULL,
          description TEXT,
          price INTEGER NOT NULL DEFAULT 5,
          created_at TIMESTAMP NOT NULL DEFAULT NOW()
        )
      `);
      console.log('Таблица badges создана');
    }
    
    // Создаем таблицы для пользовательских эмодзи и значков, если их еще нет
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_emojis (
        id SERIAL PRIMARY KEY,
        "userId" TEXT REFERENCES users(telegram_id),
        "emojiId" INTEGER REFERENCES emojis(id),
        purchased_at TIMESTAMP NOT NULL DEFAULT NOW(),
        is_active BOOLEAN NOT NULL DEFAULT FALSE
      )
    `);
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_badges (
        id SERIAL PRIMARY KEY,
        "userId" TEXT REFERENCES users(telegram_id),
        "badgeId" INTEGER REFERENCES badges(id),
        purchased_at TIMESTAMP NOT NULL DEFAULT NOW(),
        is_active BOOLEAN NOT NULL DEFAULT FALSE
      )
    `);
    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS full_game_purchases (
        id SERIAL PRIMARY KEY,
        "userId" TEXT REFERENCES users(telegram_id),
        amount INTEGER NOT NULL DEFAULT 10000,
        transaction_id TEXT NOT NULL,
        purchased_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);
    
    // Проверяем, есть ли данные в таблице эмодзи
    const emojisCountResult = await pool.query('SELECT COUNT(*) FROM emojis');
    const emojisCount = parseInt(emojisCountResult.rows[0].count);
    
    // Если нет записей, добавляем эмодзи
    if (emojisCount === 0) {
      console.log('Добавляем эмодзи в таблицу...');
      
      const emojis = [
        { name: "Звезда", symbol: "⭐", price: 3 },
        { name: "Огонь", symbol: "🔥", price: 3 },
        { name: "Ракета", symbol: "🚀", price: 5 },
        { name: "Трофей", symbol: "🏆", price: 10 },
        { name: "Алмаз", symbol: "💎", price: 15 },
        { name: "Корона", symbol: "👑", price: 20 },
        { name: "Мозг", symbol: "🧠", price: 5 },
        { name: "Книга", symbol: "📚", price: 3 },
        { name: "Молния", symbol: "⚡", price: 5 },
        { name: "Мускул", symbol: "💪", price: 3 },
        { name: "Часы", symbol: "⏰", price: 3 },
        { name: "Сердце", symbol: "❤️", price: 3 }
      ];
      
      for (const emoji of emojis) {
        await pool.query(
          'INSERT INTO emojis(name, symbol, price) VALUES($1, $2, $3)',
          [emoji.name, emoji.symbol, emoji.price]
        );
      }
      
      console.log(`Добавлено ${emojis.length} эмодзи в таблицу`);
    } else {
      console.log(`В таблице emojis уже есть ${emojisCount} записей. Пропускаем добавление.`);
    }
    
    // Проверяем, есть ли данные в таблице значков
    const badgesCountResult = await pool.query('SELECT COUNT(*) FROM badges');
    const badgesCount = parseInt(badgesCountResult.rows[0].count);
    
    // Если нет записей, добавляем значки
    if (badgesCount === 0) {
      console.log('Добавляем значки в таблицу...');
      
      const badges = [
        { name: "Продуктивный", icon: "award", description: "Значок для самых продуктивных", price: 15 },
        { name: "Дисциплина", icon: "shield", description: "Значок дисциплинированности", price: 20 },
        { name: "Мастер", icon: "star", description: "Значок для мастеров своего дела", price: 30 },
        { name: "Чемпион", icon: "trophy", description: "Значок для чемпионов", price: 40 },
        { name: "Гений", icon: "brain", description: "Для настоящих интеллектуалов", price: 25 },
        { name: "Лидер", icon: "crown", description: "Значок для лидеров", price: 35 },
        { name: "Premium", icon: "premium", description: "Значок выдаётся при покупке полной версии игры", price: 0 },
        { name: "Великий", icon: "award-star", description: "Эксклюзивный значок для пользователей, собравших все предметы в магазине", price: 0 },
      ];
      
      for (const badge of badges) {
        await pool.query(
          'INSERT INTO badges(name, icon, description, price) VALUES($1, $2, $3, $4)',
          [badge.name, badge.icon, badge.description, badge.price]
        );
      }
      
      console.log(`Добавлено ${badges.length} значков в таблицу`);
    } else {
      console.log(`В таблице badges уже есть ${badgesCount} записей. Пропускаем добавление.`);
    }
    
    console.log('Таблицы магазина успешно заполнены!');
    await pool.end();
    
  } catch (error) {
    console.error('Ошибка при заполнении таблиц магазина:', error);
    process.exit(1);
  }
}

main();