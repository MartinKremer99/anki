import type { Id } from '../domain/types'
import { TABLES, type AppDb, type TableName, type Tables } from './db'
import type { Repo } from './repo'

export interface Backup {
  app: 'karteikarten'
  version: 1
  exportedAt: string
  tables: { [T in TableName]: Tables[T][] }
}

export async function exportAll(db: AppDb): Promise<Backup> {
  const rows = await Promise.all(TABLES.map(async (t) => [t, await db.rowsOf(t).toArray()] as const))
  return { app: 'karteikarten', version: 1, exportedAt: new Date().toISOString(), tables: Object.fromEntries(rows) as unknown as Backup['tables'] }
}

export const isBackup = (data: unknown): data is Backup =>
  typeof data === 'object' && data !== null && (data as Backup).app === 'karteikarten' && typeof (data as Backup).tables === 'object'

export interface ImportResult {
  changed: number
  /** Cards that the backup still has but that were deleted here later. */
  deletedHere: { table: TableName; id: Id }[]
  bringBack: () => Promise<void>
}

/** Adds what is missing and replaces what is older. Nothing newer is overwritten, and deleted things return only when asked. */
export async function importAll(repo: Repo, data: unknown): Promise<ImportResult> {
  if (!isBackup(data)) throw new Error('Das ist keine Sicherung dieser App.')
  const { db } = repo
  let changed = 0
  const deletedHere: ImportResult['deletedHere'] = []
  await db.transaction('rw', [...TABLES, 'outbox', 'local'], async () => {
    for (const table of TABLES) {
      for (const row of data.tables[table] ?? []) {
        const old = await db.rowsOf(table).get(row.id)
        if (old && old.updatedAt >= row.updatedAt) {
          if (old.deletedAt !== null && row.deletedAt === null && table === 'cards') deletedHere.push({ table, id: row.id })
          continue
        }
        await db.table(table).put(row)
        await db.outbox.add({ table, rowId: row.id })
        changed++
      }
    }
    await db.local.put({ key: 'seeded', value: true })
  })
  return { changed, deletedHere, bringBack: async () => { for (const { table, id } of deletedHere) await repo.restore(table, id) } }
}
