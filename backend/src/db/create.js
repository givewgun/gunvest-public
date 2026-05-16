/**
 * Create the 'gunvest' database in PostgreSQL if it doesn't exist.
 * Run: npm run db:create
 *
 * Connects to the default 'postgres' database to issue CREATE DATABASE.
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { Pool } = require('pg');

async function createDatabase() {
  const dbName = process.env.DB_NAME || 'gunvest';

  // Connect to default 'postgres' database
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: 'postgres',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
  });

  try {
    const { rows } = await pool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [dbName]
    );

    if (rows.length === 0) {
      // Database names can't be parameterized, but we control the input
      await pool.query(`CREATE DATABASE "${dbName}"`);
      console.log(`✅ Database '${dbName}' created`);
    } else {
      console.log(`✅ Database '${dbName}' already exists`);
    }
  } finally {
    await pool.end();
  }
}

createDatabase().catch((err) => {
  console.error('❌ Failed to create database:', err);
  process.exit(1);
});
