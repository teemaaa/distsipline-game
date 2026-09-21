
import { db } from '../server/db.js';
import { sql } from 'drizzle-orm';

async function main() {
  try {
    console.log('Starting achievement columns migration...');

    // First check if the old column exists
    const checkOldColumn = await db.execute(sql`
      SELECT EXISTS (
        SELECT 1 
        FROM information_schema.columns 
        WHERE table_name = 'user_achievements' 
        AND column_name = 'coins_collected'
      );
    `);

    if (checkOldColumn.rows[0]?.exists) {
      // If old column exists, rename it
      await db.execute(sql`
        ALTER TABLE user_achievements 
        RENAME COLUMN "coins_collected" TO "coinscollected";
      `);
      console.log('Successfully renamed coins_collected to coinscollected');
    } else {
      // Check if the new column exists
      const checkNewColumn = await db.execute(sql`
        SELECT EXISTS (
          SELECT 1 
          FROM information_schema.columns 
          WHERE table_name = 'user_achievements' 
          AND column_name = 'coinscollected'
        );
      `);

      if (!checkNewColumn.rows[0]?.exists) {
        // If neither column exists, create the new one
        await db.execute(sql`
          ALTER TABLE user_achievements 
          ADD COLUMN "coinscollected" BOOLEAN NOT NULL DEFAULT FALSE;
        `);
        console.log('Created new coinscollected column');
      } else {
        console.log('Column coinscollected already exists');
      }
    }

    console.log('Migration completed successfully');
  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  }
}

main()
  .catch(console.error)
  .finally(() => process.exit());
