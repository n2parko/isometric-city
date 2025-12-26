// Database migration script
// Run with: npm run db:migrate

import { initializeDatabase, closeDatabase } from './database.js';

console.log('Running database migrations...');

try {
  initializeDatabase();
  console.log('Migrations complete!');
} catch (error) {
  console.error('Migration failed:', error);
  process.exit(1);
} finally {
  closeDatabase();
}
