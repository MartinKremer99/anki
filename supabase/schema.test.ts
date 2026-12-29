import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, it } from 'vitest'

const HER = '00000000-0000-0000-0000-000000000001'
const OTHER = '00000000-0000-0000-0000-000000000002'
const db = new PGlite()

/** Runs as a signed-in user, the way the Supabase API does. */
const as = <T>(user: string | null, sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [user ?? ''])
    await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, params)).rows
  })
const UPSERT = `insert into app_rows (kind, id, updated_at, data) values ('cards', $1, $2, $3) on conflict (user_id, kind, id) do update set updated_at = excluded.updated_at, data = excluded.data`

beforeAll(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${HER}'), ('${OTHER}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `)
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
  await db.exec(schema)
  await db.exec(schema) // running it twice must not fail
})

it('stores a row and keeps only the newest version', async () => {
  await as(HER, UPSERT, ['a', 10, { front: 'eins' }])
  await as(HER, UPSERT, ['a', 20, { front: 'zwei' }])
  const [newest] = await as<{ data: { front: string }; seq: number }>(HER, `select data, seq from app_rows where id = 'a'`)
  await as(HER, UPSERT, ['a', 15, { front: 'alt' }])
  await as(HER, UPSERT, ['a', 20, { front: 'gleich alt' }])
  expect(await as(HER, `select data, seq from app_rows where id = 'a'`)).toEqual([newest])
  expect(newest!.data.front).toBe('zwei')
})

it('gives every change a higher number, so other devices find it', async () => {
  await as(HER, UPSERT, ['b', 1, {}])
  const [b] = await as<{ seq: number }>(HER, `select seq from app_rows where id = 'b'`)
  await as(HER, UPSERT, ['a', 30, { front: 'drei' }])
  const [a] = await as<{ seq: number }>(HER, `select seq from app_rows where id = 'a'`)
  expect(Number(a!.seq)).toBeGreaterThan(Number(b!.seq))
})

it('shows nobody the rows of someone else', async () => {
  await as(OTHER, UPSERT, ['a', 5, { front: 'fremd' }])
  expect(await as(OTHER, 'select data from app_rows')).toEqual([{ data: { front: 'fremd' } }])
  expect(await as(HER, `select data from app_rows where id = 'a'`)).toEqual([{ data: { front: 'drei' } }])
  await expect(as(OTHER, `insert into app_rows (user_id, kind, id, updated_at, data) values ('${HER}', 'cards', 'x', 1, '{}')`)).rejects.toThrow(/row-level security/)
  await as(OTHER, `update app_rows set data = '{}', updated_at = 99 where user_id = '${HER}'`)
  expect(await as(HER, `select data from app_rows where id = 'a'`)).toEqual([{ data: { front: 'drei' } }])
})

it('refuses visitors without a sign-in, deleting, and unknown kinds', async () => {
  await expect(as(null, 'select * from app_rows')).rejects.toThrow(/permission denied/)
  await expect(as(null, UPSERT, ['a', 1, {}])).rejects.toThrow(/permission denied/)
  await expect(as(HER, 'delete from app_rows')).rejects.toThrow(/permission denied/)
  await expect(as(HER, `insert into app_rows (kind, id, updated_at, data) values ('other', 'x', 1, '{}')`)).rejects.toThrow(/check constraint/)
})

it('numbers a change only when it is about to be visible, so no device reads past it', async () => {
  // Every write takes the lock of its user before it gets a number.
  const locks = await db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [HER])
    await tx.exec('set local role authenticated')
    await tx.query(UPSERT, ['locked', 1, {}])
    return (await tx.query<{ n: number }>(`select count(*)::int as n from pg_locks where locktype = 'advisory'`)).rows[0]!.n
  })
  expect(locks).toBe(1)
})
