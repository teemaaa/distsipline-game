// Migration script to add is_blocked field to users table
import { pool } from '../server/db.js';

async function main() {
  try {
    console.log('Starting migration to add is_blocked field to users table...');
    
    // Add is_blocked column to users table if it doesn't exist
    await pool.query(`
      ALTER TABLE users 
      ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE
    `);
    
    console.log('Migration completed successfully!');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

main().then(() => process.exit(0));