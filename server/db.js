import './env.js'
import pg from 'pg'

const { Pool } = pg
const pool = new Pool({
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
})

pool.on('error', error => {
  console.error('Unexpected PostgreSQL connection error:', error.message)
})

function assertDatabaseConfigured() {
  if (!process.env.DATABASE_URL && !process.env.PGHOST) {
    const error = new Error('Set DATABASE_URL or PGHOST in .env before using accounts.')
    error.code = 'BOARDWISE_DB_CONFIG'
    throw error
  }
}

export async function connectDatabase() {
  assertDatabaseConfigured()
  return pool.connect()
}

export async function queryDatabase(sql, values = []) {
  assertDatabaseConfigured()
  return pool.query(sql, values)
}

export async function closeDatabase() {
  await pool.end()
}
