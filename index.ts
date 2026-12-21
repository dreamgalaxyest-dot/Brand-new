import { drizzle } from 'drizzle-orm/node-postgres'
import type { Pool } from 'pg'
import { createPool } from './connection'
import * as schema from './schema'

const globalForDb = globalThis as unknown as { pgPool?: Pool }

export const pool = globalForDb.pgPool ?? createPool({ max: 10 })
if (process.env.NODE_ENV !== 'production') globalForDb.pgPool = pool

export const db = drizzle(pool, { schema })
