import { Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { databaseUrl } from './url.js'

export const pool = new Pool({
    connectionString: databaseUrl(process.env.DATABASE_URL).href,
    connectionTimeoutMillis: 6000
})
pool.on('error', () => console.error('An idle Neon connection was lost'))
export const db = drizzle(pool)
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
