import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { areaTimes, openCards, withKnownEpochs } from '../domain/learning'
import type { Session } from '../domain/session'
import { seeded } from '../domain/testing'
import { alive, BASICS, type Id } from '../domain/types'
import { AppDb, TABLES } from './db'
import { Repo } from './repo'
import { sync, type Remote, type RemoteRow } from './sync'

/** Runs per case. For a long search: RUNS=300 pnpm exec vitest run random */
const RUNS = Number(process.env.RUNS ?? 12)
const AREAS: Id[] = ['e-barock', 'e-klassik']
const meta = { question: 'main' as const, ticked: [], durationMs: 1 }

/** Loses connections before sending, after sending and in the middle of fetching. */
class ShakyServer implements Remote {
  rows = new Map<string, RemoteRow & { seq: number }>()
  seq = 0
  shaky = true
  constructor(private readonly random: () => number) {}
  private maybeFail(share: number) { if (this.shaky && this.random() < share) throw new Error('offline') }
  async push(rows: RemoteRow[]) {
    this.maybeFail(0.12)
    for (const r of rows) {
      const old = this.rows.get(`${r.kind}/${r.id}`)
      if (!old || r.updated_at > old.updated_at) this.rows.set(`${r.kind}/${r.id}`, { ...structuredClone(r), seq: ++this.seq })
    }
    this.maybeFail(0.12)
  }
  async pull(after: number) {
    this.maybeFail(0.15)
    const rows = [...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, 12)
    return { rows: structuredClone(rows), cursor: rows.at(-1)?.seq ?? after, more: rows.length === 12 }
  }
}

/** Three devices do random things and sync at random moments. In the end all must show the same, and nothing finished may be gone. */
async function run(seed: number, withUndo: boolean): Promise<string[]> {
  const random = seeded(seed * 7919)
  for (let i = 0; i < 5; i++) random()
  const pick = <T>(from: T[]) => from[Math.floor(random() * from.length)]!
  const server = new ShakyServer(random)
  let time = 1_000_000
  const devices = await Promise.all([0, 1, 2].map(async (i) => {
    const wrongClock = Math.floor((random() - 0.5) * 2000)
    const repo = new Repo(new AppDb(`random-${seed}-${withUndo}-${i}`), () => time + wrongClock)
    await repo.seed()
    return { repo, session: null as Session | null, undoDelete: null as (() => Promise<void>) | null }
  }))
  const card = (front: string, epochId: Id | null, id?: Id) => ({ id, type: 'begriff' as const, front, question: '', points: ['x'], observation: '', byHeart: false, workText: '', motifs: [], epochId })
  for (const front of ['A', 'B', 'C', 'D']) { time += 5; await devices[0]!.repo.saveCard(card(front, front === 'D' ? AREAS[1]! : AREAS[0]!)) }
  const completed = new Set<Id>()

  for (let step = 0; step < 50; step++) {
    time += 1 + Math.floor(random() * 50)
    const d = pick(devices)
    const { repo } = d
    const x = random()
    if (x < 0.55) {
      if (x < 0.14 || !d.session?.queue.length) d.session = await repo.startRound(pick(AREAS))
      else d.session = await repo.loadSession()
      if (d.session?.queue.length) {
        const y = random()
        const { session, end } = await repo.recordAnswer(d.session, { finished: y < 0.85, clean: y < 0.75 }, meta)
        d.session = session
        if (end && session.kind === 'round') for (const r of alive(await repo.db.rounds.toArray())) if (r.completedAt !== null) completed.add(r.id)
      }
    } else if (x < 0.62) { if (withUndo && d.session) d.session = (await repo.undoLast(d.session)) ?? d.session }
    else if (x < 0.68) await repo.saveCard(card(`N${step}`, pick([...AREAS, null])))
    else if (x < 0.73) { const cards = alive(await repo.db.cards.toArray()); if (cards.length > 2) d.undoDelete = await repo.deleteCard(pick(cards).id) }
    else if (x < 0.75) { if (withUndo) await d.undoDelete?.(); d.undoDelete = null }
    else if (x < 0.79) { const cards = alive(await repo.db.cards.toArray()); if (cards.length) { const c = pick(cards); await repo.saveCard(card(c.front, pick([...AREAS, null]), c.id)) } }
    else if (x < 0.81) d.session = await repo.startMixed(false)
    else await sync(repo, server).catch(() => {})
  }

  server.shaky = false
  for (let i = 0; i < 8; i++) for (const d of devices) { time += 10; await sync(d.repo, server) }
  const faults: string[] = []
  const all = await Promise.all(devices.map(async ({ repo }) => Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, (await repo.db.rowsOf(t).toArray()).sort((a, b) => (a.id < b.id ? -1 : 1))])))))
  for (const table of TABLES) if (all.some((d) => JSON.stringify(d[table]) !== JSON.stringify(all[0]![table]))) faults.push(`devices differ in ${table}`)
  const { repo } = devices[0]!
  const [cards, rounds, reviews, epochs] = [await repo.db.cards.toArray(), await repo.db.rounds.toArray(), await repo.db.reviews.toArray(), await repo.db.epochs.toArray()]
  if (!withUndo && rounds.some((r) => completed.has(r.id) && (r.completedAt === null || r.deletedAt !== null))) faults.push('a completed round is gone')
  const known = withKnownEpochs(alive(cards), epochs)
  for (const a of [...AREAS, BASICS]) if (known.some((c) => (c.epochId ?? BASICS) === a) && !openCards(a, known, rounds, reviews).length) faults.push(`${a} is stuck with nothing left to learn`)
  if (new Set(AREAS.map((a) => areaTimes(a, rounds) < 0)).has(true)) faults.push('negative counter')
  for (const d of devices) { d.repo.db.close(); await d.repo.db.delete() }
  return faults.map((f) => `seed ${seed}: ${f}`)
}

for (const withUndo of [false, true]) {
  it(`three devices end up equal after random work${withUndo ? ', also with undo' : ''}`, async () => {
    const faults: string[] = []
    for (let seed = 1; seed <= RUNS; seed++) faults.push(...(await run(seed, withUndo)))
    expect(faults).toEqual([])
  }, 60_000)
}
