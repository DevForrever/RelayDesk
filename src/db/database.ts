import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 6000 })
export const db = drizzle(pool)
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]
