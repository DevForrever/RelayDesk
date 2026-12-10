import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL
if (!url) throw new Error('Database URL is required')
const pool = new pg.Pool({ connectionString: url, max: 1 })
try {
    await migrate(drizzle(pool), { migrationsFolder: './drizzle' })
} finally {
    await pool.end()
}
