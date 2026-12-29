import type { Id, Row } from '../domain/types'
import { TABLES, type TableName } from './db'
import { PARTIAL, type Repo } from './repo'

export interface RemoteRow {
  kind: TableName
  id: Id
  updated_at: number
  data: Row
}

/** What the app needs from a server. It keeps the newest version of each row and numbers every change. */
export interface Remote {
  push(rows: RemoteRow[]): Promise<void>
  pull(after: number): Promise<{ rows: RemoteRow[]; cursor: number; more: boolean }>
}

const CURSOR = 'sync-cursor'
const OWNER = 'owner'
const CHUNK = 400

/** The server is reachable but doesn't accept a row, for example because it is too large. */
export class RowRefused extends Error {}
/** Changes of another account are still waiting on this device. */
export class UnsentWork extends Error {}

export interface SyncResult {
  sent: number
  received: number
  refused: RemoteRow[]
}

/** Sends what is waiting, then fetches what is new. Safe to repeat at any time. */
export async function sync(repo: Repo, remote: Remote): Promise<SyncResult> {
  const { sent, refused } = await send(repo, remote)
  let received = 0
  let cursor = (await repo.getLocal<number>(CURSOR)) ?? 0
  for (;;) {
    const page = await remote.pull(cursor)
    if (page.more) await repo.setLocal(PARTIAL, true)
    received += await repo.takeOver(page.rows)
    cursor = page.cursor
    await repo.setLocal(CURSOR, cursor)
    if (!page.more) break
  }
  const wasPartial = await repo.getLocal(PARTIAL)
  await repo.setLocal(PARTIAL, undefined)
  if (received || wasPartial) await repo.settleRounds()
  return { sent, received, refused }
}

async function send({ db }: Repo, remote: Remote): Promise<{ sent: number; refused: RemoteRow[] }> {
  const entries = await db.outbox.orderBy('seq').toArray()
  const latest = new Map(entries.map((e) => [`${e.table}/${e.rowId}`, e]))
  const rows: RemoteRow[] = []
  for (const { table, rowId } of latest.values()) {
    const data = await db.rowsOf(table).get(rowId)
    if (data) rows.push({ kind: table, id: rowId, updated_at: data.updatedAt, data })
  }
  const refused: RemoteRow[] = []
  for (let i = 0; i < rows.length; i += CHUNK) refused.push(...(await pushAll(remote, rows.slice(i, i + CHUNK))))
  // Only what was read above is done. Changes made in the meantime have later numbers and stay.
  const stuck = new Set(refused.map((r) => `${r.kind}/${r.id}`))
  await db.outbox.bulkDelete(entries.filter((e) => !stuck.has(`${e.table}/${e.rowId}`)).map((e) => e.seq!))
  return { sent: rows.length - refused.length, refused }
}

/** One bad row must not hold up the others: a refused batch is halved until only the bad ones remain. */
async function pushAll(remote: Remote, rows: RemoteRow[]): Promise<RemoteRow[]> {
  try {
    await remote.push(rows)
    return []
  } catch (error) {
    if (!(error instanceof RowRefused)) throw error
    if (rows.length === 1) return pushDeletion(remote, rows[0]!)
    const half = Math.ceil(rows.length / 2)
    return [...(await pushAll(remote, rows.slice(0, half))), ...(await pushAll(remote, rows.slice(half)))]
  }
}

/** A deleted card doesn't need its text anymore. Without it even one that was too long can be sent. */
async function pushDeletion(remote: Remote, row: RemoteRow): Promise<RemoteRow[]> {
  if (row.data.deletedAt === null) return [row]
  const short = Object.fromEntries(Object.entries(row.data).map(([k, v]) => [k, Array.isArray(v) ? [] : typeof v === 'string' && v.length > 80 ? '' : v])) as unknown as Row
  try {
    await remote.push([{ ...row, data: short }])
    return []
  } catch (error) {
    if (!(error instanceof RowRefused)) throw error
    return [row]
  }
}

/** Ties the data on this device to one account. Returns true if data of another account was removed. */
export async function adoptOwner(repo: Repo, userId: Id): Promise<boolean> {
  const owner = await repo.getLocal<Id>(OWNER)
  const foreign = owner !== undefined && owner !== userId
  if (foreign && (await repo.db.outbox.count())) throw new UnsentWork()
  if (foreign) await clearDevice(repo)
  await repo.setLocal(OWNER, userId)
  return foreign
}

export const ownerOf = (repo: Repo) => repo.getLocal<Id>(OWNER)

export async function clearDevice(repo: Repo): Promise<void> {
  const { db } = repo
  await db.transaction('rw', [...TABLES, 'outbox', 'local'], async () => {
    for (const table of [...TABLES, 'outbox', 'local']) await db.table(table).clear()
  })
  await repo.seed()
}
