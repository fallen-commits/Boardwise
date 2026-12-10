import './env.js'
import { readdir, readFile } from 'node:fs/promises'
import { connectDatabase, closeDatabase } from './db.js'

const migrationDirectory = new URL('./migrations/', import.meta.url)

async function migrate() {
  const client = await connectDatabase()

  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())',
    )

    const files = (await readdir(migrationDirectory))
      .filter(name => name.endsWith('.sql'))
      .sort()

    for (const name of files) {
      const applied = await client.query(
        'SELECT 1 FROM schema_migrations WHERE name = $1',
        [name],
      )

      if (applied.rowCount) {
        console.log('already applied:', name)
        continue
      }

      const sql = await readFile(new URL(name, migrationDirectory), 'utf8')
      await client.query('BEGIN')
      try {
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
        await client.query('COMMIT')
        console.log('applied:', name)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      }
    }

    console.log('database migrations complete')
  } finally {
    client.release()
    await closeDatabase()
  }
}

migrate().catch(error => {
  console.error('database migration failed:', error.message)
  process.exitCode = 1
})
