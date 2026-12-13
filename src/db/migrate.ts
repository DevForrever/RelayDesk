import { Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { migrate } from 'drizzle-orm/neon-serverless/migrator'
import { directDatabaseUrl } from './url.js'

const url = directDatabaseUrl(process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL)
const pool = new Pool({ connectionString: url.href, max: 1 })
try {
    await migrate(drizzle(pool), { migrationsFolder: './drizzle' })
} finally {
    await pool.end()
}
