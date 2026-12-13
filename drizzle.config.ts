import { defineConfig } from 'drizzle-kit'
import { directDatabaseUrl } from './src/db/url.js'

const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL
export default defineConfig({
    dialect: 'postgresql',
    schema: './src/db/schema.ts',
    out: './drizzle',
    dbCredentials: { url: url ? directDatabaseUrl(url).href : '' }
})
