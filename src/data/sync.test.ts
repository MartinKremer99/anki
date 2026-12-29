import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { allStats, areaTimes, withKnownEpochs, withKnownWorks } from '../domain/learning'
import { AppDb } from './db'
import { Repo, type CardInput } from './repo'
import { adoptOwner, RowRefused, sync, UnsentWork, type Remote, type RemoteRow } from './sync'

/** Behaves like the database: keeps the newest version of a row and numbers every accepted change. */
class FakeServer implements Remote {
  rows = new Map<string, RemoteRow & { seq: number }>()
  seq = 0
  offline = false
  refuses?: (row: RemoteRow) => boolean
  failAfterPage = Infinity
  pageSize = 40
  pushes = 0
  duringPush?: () => Promise<unknown>
  async push(rows: RemoteRow[]) {
    if (this.offline) throw new Error('offline')
    this.pushes++
    if (rows.some((r) => this.refuses?.(r))) throw new RowRefused('too large')
    await this.duringPush?.()
    for (const r of rows) {
      const key = `${r.kind}/${r.id}`
      const old = this.rows.get(key)
      if (!old || r.updated_at > old.updated_at) this.rows.set(key, { ...structuredClone(r), seq: ++this.seq })
    }
  }
  async pull(after: number) {
    if (this.offline || this.failAfterPage-- <= 0) throw new Error('offline')
    const rows = [...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, this.pageSize)
    return { rows: structuredClone(rows), cursor: rows.at(-1)?.seq ?? after, more: rows.length === this.pageSize }
  }
}

let n = 0
let clock = 1000
let server: FakeServer
let phone: Repo
let ipad: Repo
const device = async (name: string) => {
  const repo = new Repo(new AppDb(name), () => ++clock)
  await repo.seed()
  return repo
}
const input = (p: Partial<CardInput> = {}): CardInput => ({ type: 'begriff', front: 'Vanitas', question: '', points: ['Alles vergeht'], observation: '', byHeart: false, workText: '', motifs: [], epochId: 'e-barock', ...p })
const good = { finished: true, clean: true }
const meta = { question: 'main' as const, ticked: [], durationMs: 1 }
const waiting = (r: Repo) => r.db.outbox.count()
const learnOne = async (r: Repo) => r.recordAnswer(await r.startRound('e-barock'), good, meta)
const both = async () => { for (const r of [phone, ipad, phone]) await sync(r, server) }
const times = async (r: Repo) => areaTimes('e-barock', await r.db.rounds.toArray())

beforeEach(async () => {
  n++
  server = new FakeServer()
  phone = await device(`phone${n}`)
  ipad = await device(`ipad${n}`)
})

describe('sync', () => {
  it('brings a card to the other device', async () => {
    const card = await phone.saveCard(input({ workText: 'Gryphius, Es ist alles eitel' }))
    await both()
    expect(await ipad.db.cards.get(card.id)).toEqual(card)
    expect(await ipad.db.works.count()).toBe(1)
    expect(await waiting(phone)).toBe(0)
    expect(await waiting(ipad)).toBe(0)
  })
  it('keeps everything waiting while the server is away, and sends it later', async () => {
    server.offline = true
    await phone.saveCard(input())
    const before = await waiting(phone)
    await expect(sync(phone, server)).rejects.toThrow('offline')
    expect(await waiting(phone)).toBe(before)
    server.offline = false
    await both()
    expect(await ipad.db.cards.count()).toBe(1)
  })
  it('does nothing when there is nothing new', async () => {
    await phone.saveCard(input())
    await both()
    const seq = server.seq
    const pushes = server.pushes
    await both()
    expect(server.seq).toBe(seq)
    expect(server.pushes).toBe(pushes)
  })
  it('does not lose a change made while sending', async () => {
    const card = await phone.saveCard(input())
    server.duringPush = async () => { server.duringPush = undefined; await phone.saveCard(input({ id: card.id, front: 'Vanitas-Motiv' })) }
    await sync(phone, server)
    expect(await waiting(phone)).toBeGreaterThan(0)
    await both()
    expect((await ipad.db.cards.get(card.id))?.front).toBe('Vanitas-Motiv')
  })
  it('takes the newest version when both changed the same card', async () => {
    const card = await phone.saveCard(input())
    await both()
    await ipad.saveCard(input({ id: card.id, front: 'älter' }))
    await phone.saveCard(input({ id: card.id, front: 'neuer' }))
    await sync(phone, server)
    await sync(ipad, server)
    await sync(phone, server)
    expect((await phone.db.cards.get(card.id))?.front).toBe('neuer')
    expect((await ipad.db.cards.get(card.id))?.front).toBe('neuer')
  })
  it('brings a card back that was edited after being deleted elsewhere, and keeps a later deletion', async () => {
    const a = await phone.saveCard(input({ front: 'A' }))
    const b = await phone.saveCard(input({ front: 'B' }))
    await both()
    await ipad.deleteCard(a.id)
    await phone.saveCard(input({ id: a.id, front: 'A, verbessert' }))
    await phone.saveCard(input({ id: b.id, front: 'B, verbessert' }))
    await ipad.deleteCard(b.id)
    await both()
    for (const r of [phone, ipad]) {
      expect(await r.db.cards.get(a.id)).toMatchObject({ front: 'A, verbessert', deletedAt: null })
      expect((await r.db.cards.get(b.id))?.deletedAt).not.toBeNull()
    }
  })
  it('counts what was learned on both devices while offline', async () => {
    const card = await phone.saveCard(input())
    await both()
    for (const r of [phone, ipad]) await r.recordAnswer(await r.startRound('e-barock'), good, meta)
    await both()
    for (const r of [phone, ipad]) {
      expect(await times(r)).toBe(2)
      expect(allStats(await r.db.cards.toArray(), await r.db.reviews.toArray()).get(card.id)?.count).toBe(2)
    }
  })
  it('joins one round begun on two devices, and completes it when nothing is left', async () => {
    const cards = await Promise.all(['A', 'B'].map((front) => phone.saveCard(input({ front }))))
    await both()
    for (const [i, r] of [phone, ipad].entries()) {
      const s = await r.startRound('e-barock')
      await r.recordAnswer({ ...s, queue: [cards[i]!.id, cards[1 - i]!.id] }, good, meta)
    }
    await both()
    await both()
    for (const r of [phone, ipad]) expect(await times(r)).toBe(1)
    expect((await phone.db.rounds.toArray()).filter((r) => !r.deletedAt)).toHaveLength(1)
    expect((await phone.db.rounds.toArray()).find((r) => r.completedAt)).toMatchObject({ total: 2, firstGo: 2 })
  })
  it('never lets the starting set overwrite her own epochs', async () => {
    await phone.patch('epochs', 'e-barock', { name: 'Barockzeit' })
    await sync(phone, server)
    const laptop = await device(`laptop${n}`)
    await sync(laptop, server)
    await sync(phone, server)
    for (const r of [phone, laptop]) expect((await r.db.epochs.get('e-barock'))?.name).toBe('Barockzeit')
  })
})

describe('faults found in review', () => {
  const cards = async (n: number) => Promise.all(Array.from({ length: n }, (_, i) => phone.saveCard(input({ front: `Karte ${i}` }))))
  const learn = async (r: Repo, count: number) => {
    let session = await r.startRound('e-barock')
    let end = false
    for (let i = 0; i < count && !end; i++) ({ session, end } = await r.recordAnswer(session, good, meta))
    return { session, end }
  }

  it('goes on learning on the iPad while its round is joined with the one on the phone', async () => {
    await cards(6)
    await both()
    await learn(phone, 1)
    let { session, end } = await learn(ipad, 1)
    await both()
    await both()
    for (let i = 0; i < 6 && !end; i++) ({ session, end } = await ipad.recordAnswer(session, good, meta))
    expect(end).toBe(true)
    await both()
    for (const r of [phone, ipad]) expect(await times(r)).toBe(1)
  })
  it('never takes a finished round away, whatever another device did with it', async () => {
    await cards(3)
    await both()
    await learn(phone, 1)
    await learn(ipad, 1)
    await both()
    await learn(ipad, 3)
    await learn(phone, 3)
    const before = Math.max(await times(ipad), await times(phone))
    await both()
    await both()
    for (const r of [phone, ipad]) expect(await times(r)).toBeGreaterThanOrEqual(before)
    expect(await times(phone)).toBe(await times(ipad))
  })
  it('counts one round, not two, when one device finished it and the other had only begun', async () => {
    await cards(4)
    await both()
    await learn(phone, 1)
    await learn(ipad, 4)
    await both()
    await both()
    for (const r of [phone, ipad]) expect(await times(r)).toBe(1)
  })
  it('sends everything else when the server refuses one row, and names it', async () => {
    const [bad, ok] = await cards(2)
    server.refuses = (r) => r.id === bad!.id
    const result = await sync(phone, server)
    expect(result.refused.map((r) => r.id)).toEqual([bad!.id])
    expect(server.rows.has(`cards/${ok!.id}`)).toBe(true)
    expect(new Set((await phone.db.outbox.toArray()).map((e) => e.rowId))).toEqual(new Set([bad!.id]))
    server.refuses = undefined
    expect((await sync(phone, server)).refused).toEqual([])
    expect(await waiting(phone)).toBe(0)
  })
  it('does not close a round while the first sync is only half done', async () => {
    await cards(3)
    await learn(phone, 1)
    // The round and its answer arrive first, the other cards later.
    await sync(phone, server)
    const rank = (r: RemoteRow) => (r.kind === 'epochs' ? 0 : r.kind === 'cards' ? 2 : 1)
    const learned = (await phone.db.reviews.toArray())[0]!.cardId
    const sorted = [...server.rows.values()].sort((a, b) => (a.id === learned ? 1 : rank(a)) - (b.id === learned ? 1 : rank(b)))
    sorted.forEach((r, i) => { r.seq = i + 1 })
    server.pageSize = 24
    server.failAfterPage = 1
    const laptop = await device(`laptop${n}`)
    await expect(sync(laptop, server)).rejects.toThrow('offline')
    await laptop.saveCard(input({ epochId: 'e-klassik' }))
    expect(await times(laptop)).toBe(0)
    server.failAfterPage = Infinity
    await sync(laptop, server)
    await sync(phone, server)
    for (const r of [laptop, phone]) expect(await times(r)).toBe(0)
  })
  it('shows a card whose epoch was removed on another device among the basics', async () => {
    const card = await phone.saveCard(input())
    await both()
    await ipad.deleteEpoch('e-barock')
    await phone.saveCard(input({ id: card.id, front: 'später geändert' }))
    await both()
    for (const r of [phone, ipad]) {
      const epochs = await r.db.epochs.toArray()
      expect(withKnownEpochs(await r.db.cards.toArray(), epochs)[0]?.epochId).toBeNull()
      expect((await r.startRound('basics')).queue).toEqual([card.id])
    }
  })
})

describe('faults found in the second review', () => {
  it('sends the deletion of a card that is too long, so the queue gets free', async () => {
    const long = await phone.saveCard(input({ front: 'x'.repeat(500) }))
    server.refuses = (r) => JSON.stringify(r.data).length > 450
    expect((await sync(phone, server)).refused).toHaveLength(1)
    await phone.deleteCard(long.id)
    expect((await sync(phone, server)).refused).toEqual([])
    expect(await waiting(phone)).toBe(0)
    expect(server.rows.get(`cards/${long.id}`)?.data.deletedAt).not.toBeNull()
  })
  it('agrees on one version when two devices gave the same time', async () => {
    const card = await phone.saveCard(input())
    await both()
    const later = clock + 100
    for (const [r, front] of [[phone, 'vom iPhone'], [ipad, 'vom iPad']] as const) {
      const row = (await r.db.cards.get(card.id))!
      await r.db.cards.put({ ...row, front, updatedAt: later })
      await r.db.outbox.add({ table: 'cards', rowId: card.id })
    }
    await both()
    expect((await phone.db.cards.get(card.id))?.front).toBe((await ipad.db.cards.get(card.id))?.front)
  })
  it('follows a merged work when another device still used the old one', async () => {
    const a = await phone.saveCard(input({ workText: 'Goethe, Faust' }))
    const b = await phone.saveCard(input({ workText: 'Faust I', front: 'B' }))
    await both()
    const late = await ipad.saveCard(input({ type: 'werk', front: '', workText: 'Faust I' }))
    await phone.mergeWorks(b.workId!, a.workId!)
    await both()
    for (const r of [phone, ipad]) {
      const cards = withKnownWorks(await r.db.cards.toArray(), await r.db.works.toArray())
      expect(cards.find((c) => c.id === late.id)?.workId).toBe(a.workId)
    }
  })
  it('does not bring back a completion that was taken back', async () => {
    const card = await phone.saveCard(input())
    const { session } = await learnOne(phone)
    await both()
    expect(await times(ipad)).toBe(1)
    await phone.undoLast(session)
    await phone.deleteCard(card.id)
    await both()
    for (const r of [phone, ipad]) expect(await times(r)).toBe(0)
  })
  it('closes a round whose last card was deleted during an interrupted sync', async () => {
    const [a, b] = await Promise.all(['A', 'B'].map((front) => phone.saveCard(input({ front }))))
    const s = await phone.startRound('e-barock')
    await phone.recordAnswer({ ...s, queue: [a!.id, b!.id] }, good, meta)
    await phone.setLocal('sync-partial', true)
    await phone.deleteCard(b!.id)
    expect(await times(phone)).toBe(0)
    await sync(phone, server)
    await sync(phone, server)
    expect(await times(phone)).toBe(1)
  })
})

describe('accounts', () => {
  it('keeps cards written before signing in, but never mixes two accounts', async () => {
    await phone.saveCard(input())
    expect(await adoptOwner(phone, 'her')).toBe(false)
    expect(await phone.db.cards.count()).toBe(1)
    expect(await adoptOwner(phone, 'her')).toBe(false)
    await expect(adoptOwner(phone, 'test')).rejects.toThrow(UnsentWork)
    expect(await phone.db.cards.count()).toBe(1)
    await phone.db.outbox.clear()
    expect(await adoptOwner(phone, 'test')).toBe(true)
    expect(await phone.db.cards.count()).toBe(0)
    expect(await phone.db.epochs.count()).toBe(21)
    await sync(phone, server)
    expect([...server.rows.values()].filter((r) => r.kind === 'cards')).toHaveLength(0)
  })
})
