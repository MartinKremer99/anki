import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { areaTimes, openCards } from '../domain/learning'
import { parseCards } from '../domain/cardText'
import { exportAll, importAll } from './backup'
import { AppDb } from './db'
import { Repo, type CardInput } from './repo'
import { EPOCHS } from './seed'

const good = { finished: true, clean: true }
const miss = { finished: false, clean: false }
let n = 0
let clock = 0
let db: AppDb
let repo: Repo
const open = (name: string) => new Repo(new AppDb(name), () => ++clock)
const input = (p: Partial<CardInput> = {}): CardInput => ({ type: 'begriff', front: 'Vanitas', question: '', points: ['Alles vergeht'], observation: '', byHeart: false, workText: '', motifs: [], epochId: 'e-barock', ...p })
const meta = { question: 'main' as const, ticked: [], durationMs: 10 }
const rows = async () => ({ cards: await db.cards.toArray(), rounds: await db.rounds.toArray(), reviews: await db.reviews.toArray() })

beforeEach(async () => {
  clock = 1000
  repo = open(`test${++n}`)
  db = repo.db
  await repo.seed()
})

describe('seed', () => {
  it('creates the 21 epochs once, with the same ids on every device', async () => {
    await repo.seed()
    expect(await db.epochs.count()).toBe(21)
    expect((await db.epochs.get('e-barock'))?.name).toBe('Barock')
    expect(new Set(EPOCHS.map((e) => e.color)).size).toBe(21)
  })
})

describe('cards and works', () => {
  it('creates a work once and takes over its epoch', async () => {
    const a = await repo.saveCard(input({ type: 'werk', front: '', workText: 'Lessing, Nathan der Weise (1779)', epochId: 'e-aufklaerung' }))
    const b = await repo.saveCard(input({ type: 'zitat', front: 'Vor grauen Jahren', points: [], workText: 'nathan der weise', epochId: null }))
    expect(await db.works.count()).toBe(1)
    expect(b.workId).toBe(a.workId)
    expect(b.epochId).toBe('e-aufklaerung')
  })
  it('keeps the correction note and creation time when a card is edited', async () => {
    const a = await repo.saveCard(input({ note: 'Jahr berichtigt.' }))
    const b = await repo.saveCard(input({ id: a.id, front: 'Vanitas-Motiv' }))
    expect(b).toMatchObject({ id: a.id, createdAt: a.createdAt, front: 'Vanitas-Motiv', note: 'Jahr berichtigt.' })
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt)
  })
  it('merges two works with their cards and theses', async () => {
    const a = await repo.saveCard(input({ workText: 'Lessing, Nathan der Weise' }))
    const b = await repo.saveCard(input({ workText: 'Nathan' }))
    await repo.put('theses', { topicKey: 't', workId: b.workId, workText: '', text: 'x' })
    await repo.mergeWorks(b.workId!, a.workId!)
    expect((await db.cards.get(b.id))?.workId).toBe(a.workId)
    expect((await db.theses.toArray())[0]?.workId).toBe(a.workId)
    expect((await db.works.get(b.workId!))?.deletedAt).not.toBeNull()
  })
  it('moves the cards of a deleted epoch to the basics', async () => {
    const a = await repo.saveCard(input())
    await repo.deleteEpoch('e-barock')
    expect((await db.cards.get(a.id))?.epochId).toBeNull()
  })
  it('renames a motif everywhere without doubling it', async () => {
    const a = await repo.saveCard(input({ motifs: ['Tod', 'Sterben'] }))
    await repo.renameMotif('Sterben', 'Tod')
    expect((await db.cards.get(a.id))?.motifs).toEqual(['Tod'])
  })
  it('imports drafts once and leaves out what is already there', async () => {
    const text = 'Begriff: Vanitas\nWissen: Alles vergeht\nEpoche: Barock\n---\nThema: Tod\nMotive: Tod\nThese: Gryphius, Es ist alles eitel | Alles vergeht'
    const { cards, topics } = parseCards(text, ['Barock'])
    expect(await repo.importDrafts(cards, topics)).toEqual({ added: 1, skipped: 0, topics: 1 })
    expect(await repo.importDrafts(cards, topics)).toEqual({ added: 0, skipped: 1, topics: 0 })
    expect(await db.cards.toArray()).toMatchObject([{ epochId: 'e-barock', imported: true }])
    expect(await db.works.count()).toBe(1)
  })
})

describe('rounds', () => {
  const three = async () => Promise.all(['A', 'B', 'C'].map((front) => repo.saveCard(input({ front }))))

  it('creates the round with the first answer and completes it with the last', async () => {
    await three()
    let s = await repo.startRound('e-barock')
    expect(await db.rounds.count()).toBe(0)
    let r = await repo.recordAnswer(s, miss, meta)
    expect(await db.rounds.count()).toBe(1)
    for (let i = 0; i < 2; i++) r = await repo.recordAnswer(r.session, good, meta)
    expect(r.end).toBe(false)
    r = await repo.recordAnswer(r.session, good, meta)
    expect(r.end).toBe(true)
    const [round] = await db.rounds.toArray()
    expect(round).toMatchObject({ firstGo: 2, total: 3 })
    expect(round!.completedAt).not.toBeNull()
    s = await repo.startRound('e-barock')
    expect(s.roundId).not.toBe(round!.id)
  })

  it('continues at the same place after the app was closed', async () => {
    await three()
    const s = await repo.startRound('e-barock')
    const missed = s.queue[0]!
    let r = await repo.recordAnswer(s, miss, meta)
    r = await repo.recordAnswer(r.session, good, meta)
    const again = open(`test${n}`)
    expect(await again.loadSession()).toEqual(r.session)
    const resumed = await again.startRound('e-barock')
    expect(resumed.roundId).toBe(s.roundId)
    expect(new Set(resumed.queue)).toEqual(new Set(r.session.queue))
    expect(resumed.missed).toEqual([missed])
    expect(resumed.total).toBe(3)
  })

  it('takes back an answer, also across the end of the round', async () => {
    await repo.saveCard(input())
    const s = await repo.startRound('e-barock')
    const r = await repo.recordAnswer(s, good, meta)
    expect(areaTimes('e-barock', await db.rounds.toArray())).toBe(1)
    const back = await repo.undoLast(r.session)
    expect(back?.queue).toEqual(s.queue)
    expect(back?.finished).toEqual([])
    const now = await rows()
    expect(areaTimes('e-barock', now.rounds)).toBe(0)
    expect(openCards('e-barock', now.cards, now.rounds, now.reviews)).toHaveLength(1)
    expect(await repo.undoLast(back!)).toBeNull()
  })

  it('undoes several steps and remembers earlier misses', async () => {
    await three()
    const s0 = await repo.startRound('e-barock')
    const s1 = (await repo.recordAnswer(s0, miss, meta)).session
    const s2 = (await repo.recordAnswer(s1, good, meta)).session
    const b1 = (await repo.undoLast(s2))!
    expect(b1.queue[0]).toBe(s1.queue[0])
    expect(b1.missed).toEqual(s1.missed)
    const b0 = (await repo.undoLast(b1))!
    expect(b0.queue[0]).toBe(s0.queue[0])
    expect(b0.missed).toEqual([])
  })

  it('repeating changes no counter and opens no round', async () => {
    const [a] = await three()
    const s = await repo.startRepeat([a!.id], 'e-barock')
    const r = await repo.recordAnswer(s, good, meta)
    expect(r.end).toBe(true)
    expect(await db.rounds.count()).toBe(0)
    expect((await db.reviews.toArray())[0]).toMatchObject({ kind: 'repeat', roundId: null })
  })

  it('closes a round when its last open card is deleted, and drops it when nothing was finished', async () => {
    const [a, b, c] = await three()
    const s = await repo.startRound('e-barock')
    const r1 = await repo.recordAnswer(s, good, meta)
    await repo.recordAnswer(r1.session, miss, meta)
    for (const id of [a!.id, b!.id, c!.id]) if (id !== s.queue[0]) await repo.deleteCard(id)
    expect((await db.rounds.toArray())[0]).toMatchObject({ total: 1, firstGo: 1 })
    expect(areaTimes('e-barock', await db.rounds.toArray())).toBe(1)

    const d = await repo.saveCard(input({ epochId: 'e-klassik' }))
    await repo.recordAnswer(await repo.startRound('e-klassik'), miss, meta)
    await repo.deleteCard(d.id)
    expect(areaTimes('e-klassik', await db.rounds.toArray())).toBe(0)
    expect((await db.rounds.toArray()).filter((x) => x.areaId === 'e-klassik' && !x.deletedAt)).toHaveLength(0)
  })

  it('treats two open rounds of the same epoch as one and closes both together', async () => {
    const [a, b, c] = await three()
    await repo.put('rounds', { areaId: 'e-barock', startedAt: 5, completedAt: null, firstGo: 0, total: 0 }, 'old')
    await repo.put('rounds', { areaId: 'e-barock', startedAt: 9, completedAt: null, firstGo: 0, total: 0 }, 'young')
    const base = { sessionId: 'x', kind: 'round' as const, ...meta, finished: true, firstGo: true, undone: false }
    await repo.put('reviews', { ...base, cardId: a!.id, roundId: 'old', at: 6 })
    await repo.put('reviews', { ...base, cardId: a!.id, roundId: 'young', at: 9 })
    await repo.put('reviews', { ...base, cardId: b!.id, roundId: 'young', at: 10 })
    const s = await repo.startRound('e-barock')
    expect(s.queue).toEqual([c!.id])
    const r = await repo.recordAnswer(s, good, meta)
    expect(r.end).toBe(true)
    const rounds = await db.rounds.toArray()
    expect(areaTimes('e-barock', rounds)).toBe(1)
    expect(rounds.find((x) => x.completedAt)).toMatchObject({ total: 3, firstGo: 3 })
    // Taking back the last answer opens the round again with everything that was in it.
    const back = (await repo.undoLast(r.session))!
    expect(back.queue).toEqual([c!.id])
    const now = await rows()
    expect(openCards('e-barock', now.cards, now.rounds, now.reviews).map((x) => x.id)).toEqual([c!.id])
  })

  it('takes only wobbly cards when asked', async () => {
    const [a] = await three()
    await repo.recordAnswer(await repo.startRepeat([a!.id], null), miss, meta)
    expect((await repo.startMixed(true)).queue).toEqual([a!.id])
    expect((await repo.startMixed(false)).queue).toHaveLength(3)
  })
})

describe('faults found in review', () => {
  const three = async () => Promise.all(['A', 'B', 'C'].map((front) => repo.saveCard(input({ front }))))

  it('keeps a card whose epoch was removed while she was typing', async () => {
    await repo.deleteEpoch('e-barock')
    expect((await repo.saveCard(input())).epochId).toBeNull()
  })
  it('lets new cards join the running round, and moved ones leave it', async () => {
    const [a, b] = await three()
    let s = await repo.startRound('e-barock')
    s = (await repo.recordAnswer({ ...s, queue: [a!.id, ...s.queue.filter((x) => x !== a!.id)] }, good, meta)).session
    const added = await repo.saveCard(input({ front: 'D' }))
    await repo.saveCard(input({ id: b!.id, front: 'B', epochId: 'e-klassik' }))
    s = (await repo.loadSession())!
    expect(s.queue).toContain(added.id)
    expect(s.queue).not.toContain(b!.id)
    expect(s.total).toBe(3)
  })
  it('takes back the counter too when the deletion of the last open card is taken back', async () => {
    const [a, b, c] = await three()
    let r = await repo.recordAnswer(await repo.startRound('e-barock'), good, meta)
    r = await repo.recordAnswer(r.session, good, meta)
    const last = [a, b, c].find((x) => x!.id === r.session.queue[0])!
    const undo = await repo.deleteCard(last.id)
    expect(areaTimes('e-barock', await db.rounds.toArray())).toBe(1)
    await undo()
    expect(areaTimes('e-barock', await db.rounds.toArray())).toBe(0)
    const now = await rows()
    expect(openCards('e-barock', now.cards, now.rounds, now.reviews).map((x) => x.id)).toEqual([last.id])
  })
  it('keeps the practice of a topic when its motif is renamed', async () => {
    await repo.saveCard(input({ motifs: ['Sterben'] }))
    await repo.put('plans', { topicKey: 'motif:sterben', pairs: [], rating: 'gut', at: 1 })
    await repo.put('theses', { topicKey: 'motif:sterben', workId: null, workText: 'x', text: 'y' })
    await repo.renameMotif('Sterben', 'Tod')
    expect((await db.plans.toArray())[0]?.topicKey).toBe('motif:tod')
    expect((await db.theses.toArray())[0]?.topicKey).toBe('motif:tod')
  })
  it('keeps the work of a card when only the card is edited', async () => {
    const a = await repo.saveCard(input({ workText: 'Goethe, Faust' }))
    await repo.patch('works', a.workId!, { author: 'Goethe, Johann Wolfgang von' })
    const b = await repo.saveCard(input({ id: a.id, front: 'neu', workText: 'Goethe, Johann Wolfgang von, Faust' }))
    expect(b.workId).toBe(a.workId)
    expect((await repo.saveCard(input({ front: 'zweite', workText: 'goethe, johann wolfgang von, faust' }))).workId).toBe(a.workId)
    expect(await db.works.count()).toBe(1)
  })
  it('stores text the database accepts', async () => {
    const a = await repo.saveCard(input({ front: 'Va\u0000nitas\ud800', points: ['a\u0000'] }))
    expect(a.front).toBe('Vanitas\ufffd')
    expect((await db.cards.get(a.id))?.points).toEqual(['a'])
  })
  it('offers deleted cards from a backup and brings them back when asked', async () => {
    const a = await repo.saveCard(input())
    const backup = await exportAll(db)
    await repo.deleteCard(a.id)
    const result = await importAll(repo, backup)
    expect(result).toMatchObject({ changed: 0, deletedHere: [{ table: 'cards', id: a.id }] })
    expect((await db.cards.get(a.id))?.deletedAt).not.toBeNull()
    await result.bringBack()
    expect((await db.cards.get(a.id))?.deletedAt).toBeNull()
  })
  it('brings back only cards from a backup, not epochs she removed or works she merged', async () => {
    const a = await repo.saveCard(input({ workText: 'Goethe, Faust' }))
    const b = await repo.saveCard(input({ workText: 'Faust I', front: 'B' }))
    const backup = await exportAll(db)
    await repo.deleteCard(b.id)
    await repo.mergeWorks(b.workId!, a.workId!)
    await repo.deleteEpoch('e-klassik')
    const result = await importAll(repo, backup)
    expect(result.deletedHere.map((r) => r.id)).toEqual([b.id])
    await result.bringBack()
    expect((await db.cards.get(b.id))?.deletedAt).toBeNull()
    expect((await db.epochs.get('e-klassik'))?.deletedAt).not.toBeNull()
    expect((await db.works.get(b.workId!))?.deletedAt).not.toBeNull()
  })
  it('goes on with the remaining cards when stopping mixed learning is taken back', async () => {
    await three()
    const r = await repo.recordAnswer(await repo.startMixed(false), good, meta)
    await repo.stopSession(r.session)
    const back = (await repo.undoLast((await repo.loadSession())!))!
    expect(back.queue).toHaveLength(3)
  })
  it('stops mixed learning with a result', async () => {
    await three()
    const r = await repo.recordAnswer(await repo.startMixed(false), good, meta)
    await repo.stopSession(r.session)
    expect(await repo.loadSession()).toMatchObject({ queue: [], finished: r.session.finished })
  })
  it('goes on when a card disappears while it is shown', async () => {
    const [a] = await three()
    const r = await repo.recordAnswer({ ...(await repo.startRepeat([a!.id], 'e-barock')) }, good, meta)
    await repo.deleteCard(a!.id)
    await repo.undoLast(r.session)
    expect((await repo.loadSession())?.queue).toEqual([])
  })
})

describe('safety', () => {
  it('notes every change for syncing', async () => {
    await db.outbox.clear()
    const a = await repo.saveCard(input())
    await repo.deleteCard(a.id)
    const entries = await db.outbox.toArray()
    expect(entries.every((e) => e.table === 'cards' && e.rowId === a.id)).toBe(true)
    expect(entries.length).toBeGreaterThan(0)
  })
  it('restores a deleted card', async () => {
    const a = await repo.saveCard(input())
    await repo.deleteCard(a.id)
    await repo.restore('cards', a.id)
    expect((await db.cards.get(a.id))?.deletedAt).toBeNull()
  })
  it('exports everything and reads it into an empty app', async () => {
    await repo.saveCard(input({ workText: 'Gryphius, Es ist alles eitel' }))
    await repo.recordAnswer(await repo.startRound('e-barock'), good, meta)
    const backup = JSON.parse(JSON.stringify(await exportAll(db)))
    const other = open(`other${n}`)
    await importAll(other, backup)
    expect(await other.db.cards.toArray()).toEqual(await db.cards.toArray())
    expect(await other.db.rounds.toArray()).toEqual(await db.rounds.toArray())
    expect(await other.db.epochs.count()).toBe(21)
  })
  it('refuses a file that is not a backup', async () => {
    await expect(importAll(repo, { hello: 1 })).rejects.toThrow('keine Sicherung')
  })
  it('keeps half-typed text', async () => {
    await repo.setLocal('draft:new', { front: 'Was sag i' })
    expect(await open(`test${n}`).getLocal('draft:new')).toEqual({ front: 'Was sag i' })
  })
})
