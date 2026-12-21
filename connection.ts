import { Pool, type PoolConfig } from 'pg'

const CONNECTION_VARS = ['DATABASE_URL', 'POSTGRES_URL', 'POSTGRES_URL_NON_POOLING', 'DATABASE_URL_UNPOOLED'] as const

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super('Database is not configured: DATABASE_URL (or POSTGRES_URL) is missing from this deployment environment.')
    this.name = 'DatabaseNotConfiguredError'
  }
}

function fromParts(): string | undefined {
  const { PGHOST, PGUSER, PGPASSWORD, PGDATABASE } = process.env
  if (!PGHOST || !PGUSER || !PGPASSWORD || !PGDATABASE) return undefined
  return `postgresql://${encodeURIComponent(PGUSER)}:${encodeURIComponent(PGPASSWORD)}@${PGHOST}/${PGDATABASE}?sslmode=verify-full`
}

// Returns the first usable Postgres URL. An empty or whitespace value counts as missing, because pg
// silently falls back to 127.0.0.1:5432 when it receives no connection string.
export function resolveConnectionString(): string | undefined {
  for (const name of CONNECTION_VARS) {
    const value = process.env[name]?.trim()
    if (value) {
      // pg currently treats sslmode=require as verify-full and warns about the upcoming libpq change.
      return value.replace('sslmode=require', 'sslmode=verify-full')
    }
  }
  return fromParts()
}

// A pool that never touches localhost: every checkout rejects with an actionable message.
class UnconfiguredPool extends Pool {
  override connect(callback?: unknown): never {
    const error = new DatabaseNotConfiguredError()
    if (typeof callback === 'function') {
      ;(callback as (err: Error) => void)(error)
      return undefined as never
    }
    return Promise.reject(error) as never
  }
}

export function createPool(config: Omit<PoolConfig, 'connectionString'> = {}): Pool {
  const connectionString = resolveConnectionString()
  if (!connectionString) {
    console.error('[db]', new DatabaseNotConfiguredError().message)
    return new UnconfiguredPool(config)
  }
  const pool = new Pool({ connectionString, ...config })
  pool.on('error', (error) => console.error('[db] idle client error', error))
  return pool
}
