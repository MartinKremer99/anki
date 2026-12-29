import type { Draft, TopicDraft } from '../domain/cardText'
import { allStats, answersIn, askableIn, isAskable, openCards, openRounds, orderMixed, orderRound, withKnownEpochs } from '../domain/learning'
import { answer, newSession, type Outcome, type Session } from '../domain/session'
import { motifKey } from '../domain/topics'
import { alive, type Card, type CardType, type Id, type Question, type Round, type Row } from '../domain/types'
import { findWork, formatWork, parseWork, sameText } from '../domain/works'
import { AppDb, TABLES, type TableName, type Tables } from './db'
import { EPOCHS } from './seed'
import type { RemoteRow } from './sync'

export interface CardInput {
  id?: Id
  type: CardType
  front: string
  question: string
  points: string[]
  observation: string
  byHeart: boolean
  /** Work as typed; an existing one is found, otherwise a new one is created. */
  workText: string
  motifs: string[]
  epochId: Id | null
  imported?: boolean
  note?: string
}

export interface AnswerMeta {
  question: Question
  ticked: number[]
  durationMs: number
}

type Fields<T extends TableName> = Omit<Tables[T], keyof Row>
const SESSION = 'session'
/** Set while only a part of the server's data has arrived. */
export const PARTIAL = 'sync-partial'

/** Removes what a Postgres database can't store in text. */
function storable<T>(value: T): T {
  if (typeof value === 'string') return value.replaceAll('\0', '').toWellFormed() as T
  if (Array.isArray(value)) return value.map(storable) as T
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, storable(v)])) as T
  return value
}

/** The only place that changes data. Every change is stored and noted for syncing in one step. */
export class Repo {
  constructor(readonly db: AppDb, private readonly now: () => number = Date.now) {}

  private write<T>(work: () => Promise<T>): Promise<T> {
    return this.db.transaction('rw', [...TABLES, 'outbox', 'local'], work)
  }

  private async store<T extends TableName>(table: T, given: Tables[T]): Promise<Tables[T]> {
    const row = storable(given)
    await this.db.rowsOf(table).put(row)
    await this.db.outbox.add({ table, rowId: row.id })
    return row
  }

  put<T extends TableName>(table: T, fields: Fields<T>, id: Id = crypto.randomUUID()): Promise<Tables[T]> {
    return this.write(async () => {
      const old = await this.db.rowsOf(table).get(id)
      const updatedAt = Math.max(this.now(), (old?.updatedAt ?? 0) + 1)
      return this.store(table, { ...fields, id, createdAt: old?.createdAt ?? updatedAt, updatedAt, deletedAt: null } as Tables[T])
    })
  }

  patch<T extends TableName>(table: T, id: Id, changes: Partial<Tables[T]>): Promise<void> {
    return this.write(async () => {
      const old = await this.db.rowsOf(table).get(id)
      if (old) await this.store(table, { ...old, ...changes, updatedAt: Math.max(this.now(), old.updatedAt + 1) })
    })
  }

  remove = (table: TableName, id: Id) => this.patch(table, id, { deletedAt: this.now() })
  restore = (table: TableName, id: Id) => this.patch(table, id, { deletedAt: null })

  async getLocal<T>(key: string): Promise<T | undefined> {
    return (await this.db.local.get(key))?.value as T | undefined
  }
  async setLocal(key: string, value: unknown): Promise<void> {
    if (value === undefined) await this.db.local.delete(key)
    else await this.db.local.put({ key, value })
  }

  seed(): Promise<void> {
    return this.write(async () => {
      if (await this.getLocal('seeded')) return
      for (const [position, e] of EPOCHS.entries()) {
        // Time 1, so that any real change from another device wins.
        if (!(await this.db.epochs.get(e.id))) await this.store('epochs', { ...e, position, createdAt: 1, updatedAt: 1, deletedAt: null })
      }
      await this.setLocal('seeded', true)
    })
  }

  // ---------- cards, works, motifs, epochs ----------

  private async workFor(text: string, epochId: Id | null) {
    if (!text.trim()) return null
    const found = findWork(text, await this.db.works.toArray())
    if (!found) return this.put('works', { ...parseWork(text), epochId })
    const { author, year } = parseWork(text)
    const missing = { ...(!found.author && author ? { author } : {}), ...(!found.year && year ? { year } : {}), ...(!found.epochId && epochId ? { epochId } : {}) }
    if (Object.keys(missing).length) await this.patch('works', found.id, missing)
    return { ...found, ...missing }
  }

  saveCard(input: CardInput): Promise<Card> {
    return this.write(async () => {
      const { id, workText, imported, note, ...fields } = input
      const old = id ? await this.db.cards.get(id) : undefined
      const epochs = alive(await this.db.epochs.toArray())
      const known = (id: Id | null | undefined) => (epochs.some((e) => e.id === id) ? id! : null)
      const oldWork = old?.workId ? await this.db.works.get(old.workId) : undefined
      const unchanged = oldWork?.deletedAt === null && [true, false].some((year) => sameText(formatWork(oldWork, year), workText))
      const work = unchanged ? oldWork : await this.workFor(workText, known(input.epochId))
      const card = await this.put('cards', {
        ...fields,
        points: input.points.map((p) => p.trim()).filter(Boolean),
        front: input.front.trim(),
        workId: work?.id ?? null,
        epochId: known(input.epochId) ?? known(work?.epochId),
        imported: imported ?? old?.imported ?? false,
        note: note ?? old?.note ?? '',
      }, id)
      await this.tidyRounds()
      return card
    })
  }

  /** Returns a way back that also reopens a round which was closed only because its last card went. */
  async deleteCard(id: Id): Promise<() => Promise<void>> {
    const closed = await this.write(async () => {
      const open = alive(await this.db.rounds.toArray()).filter((r) => r.completedAt === null)
      await this.remove('cards', id)
      await this.tidyRounds()
      const after = await this.db.rounds.bulkGet(open.map((r) => r.id))
      return after.filter((r): r is Round => r !== undefined && (r.completedAt !== null || r.deletedAt !== null))
    })
    return () => this.write(async () => {
      await this.restore('cards', id)
      for (const round of closed) {
        const now = await this.db.rounds.get(round.id)
        if (now?.updatedAt === round.updatedAt) await this.patch('rounds', round.id, { completedAt: null, deletedAt: null, firstGo: 0, total: 0, reopenedAt: this.now() })
      }
    })
  }

  mergeWorks(from: Id, into: Id): Promise<void> {
    return this.write(async () => {
      if (from === into) return
      for (const c of await this.db.cards.toArray()) if (c.workId === from) await this.patch('cards', c.id, { workId: into })
      for (const t of await this.db.theses.toArray()) if (t.workId === from) await this.patch('theses', t.id, { workId: into })
      await this.patch('works', from, { deletedAt: this.now(), mergedInto: into })
    })
  }

  renameMotif(from: string, to: string): Promise<void> {
    return this.write(async () => {
      const rename = (motifs: string[]) => [...new Set(motifs.map((m) => (m === from ? to.trim() : m)))].filter(Boolean)
      for (const c of alive(await this.db.cards.toArray())) if (c.motifs.includes(from)) await this.patch('cards', c.id, { motifs: rename(c.motifs) })
      for (const t of alive(await this.db.topics.toArray())) if (t.motifs.includes(from)) await this.patch('topics', t.id, { motifs: rename(t.motifs) })
      const [oldKey, newKey] = [motifKey(from), motifKey(to)]
      for (const p of await this.db.plans.toArray()) if (p.topicKey === oldKey) await this.patch('plans', p.id, { topicKey: newKey })
      for (const x of await this.db.theses.toArray()) if (x.topicKey === oldKey) await this.patch('theses', x.id, { topicKey: newKey })
    })
  }

  deleteEpoch(id: Id): Promise<void> {
    return this.write(async () => {
      for (const c of await this.db.cards.toArray()) if (c.epochId === id) await this.patch('cards', c.id, { epochId: null })
      for (const w of await this.db.works.toArray()) if (w.epochId === id) await this.patch('works', w.id, { epochId: null })
      await this.remove('epochs', id)
      await this.tidyRounds()
    })
  }

  importDrafts(drafts: Draft[], topics: TopicDraft[]): Promise<{ added: number; skipped: number; topics: number }> {
    return this.write(async () => {
      const epochs = new Map(alive(await this.db.epochs.toArray()).map((e) => [e.name, e.id]))
      const key = (type: string, front: string, question: string, workId: Id | null) => [type, front, question, workId ?? ''].join('|').toLowerCase()
      const known = new Set(alive(await this.db.cards.toArray()).map((c) => key(c.type, c.front, c.question, c.workId)))
      let added = 0
      for (const { work: workText, epoch, ...draft } of drafts) {
        const epochId = epochs.get(epoch) ?? null
        const work = await this.workFor(workText, epochId)
        const k = key(draft.type, draft.front, draft.question, work?.id ?? null)
        if (known.has(k)) continue
        known.add(k)
        await this.put('cards', { ...draft, workId: work?.id ?? null, epochId: epochId ?? work?.epochId ?? null, imported: true })
        added++
      }
      const titles = new Set(alive(await this.db.topics.toArray()).map((t) => t.title.toLowerCase()))
      let newTopics = 0
      for (const t of topics) {
        if (titles.has(t.title.toLowerCase())) continue
        const topic = await this.put('topics', { title: t.title, motifs: t.motifs })
        for (const x of t.theses) {
          const work = await this.workFor(x.work, null)
          await this.put('theses', { topicKey: topic.id, workId: work?.id ?? null, workText: work ? '' : x.work, text: x.text })
        }
        newTopics++
      }
      await this.tidyRounds()
      return { added, skipped: drafts.length - added, topics: newTopics }
    })
  }

  // ---------- learning ----------

  private async learningRows() {
    const { db } = this
    const [epochs, cards, rounds, reviews] = await Promise.all([db.epochs.toArray(), db.cards.toArray(), db.rounds.toArray(), db.reviews.toArray()])
    return { cards: withKnownEpochs(alive(cards), epochs), rounds: alive(rounds), reviews }
  }

  /** Continues the open round of an area or prepares a new one. The round is stored with its first answer. */
  startRound(areaId: Id): Promise<Session> {
    return this.write(async () => {
      const round = openRounds(areaId, await this.db.rounds.toArray())[0]
      const session = await this.withRound(newSession({ id: crypto.randomUUID(), kind: 'round', areaId, roundId: round?.id ?? crypto.randomUUID(), queue: [] }))
      await this.setLocal(SESSION, session)
      return session
    })
  }

  /** Brings a session in line with what is stored: cards may have joined, left or been finished on another device. */
  private async withRound(session: Session): Promise<Session> {
    const areaId = session.areaId!
    const { cards, rounds, reviews } = await this.learningRows()
    const answers = answersIn(openRounds(areaId, rounds), reviews)
    const there = new Set(askableIn(areaId, cards).map((c) => c.id))
    const ids = (from: typeof answers) => [...new Set(from.map((r) => r.cardId))].filter((id) => there.has(id))
    const left = openCards(areaId, cards, rounds, reviews)
    const leftIds = new Set(left.map((c) => c.id))
    const kept = session.queue.filter((id) => leftIds.has(id))
    const added = orderRound(left.filter((c) => !kept.includes(c.id)), allStats(cards, reviews)).map((c) => c.id)
    const finished = ids(answers.filter((r) => r.finished))
    const queue = [...kept, ...added]
    return { ...session, queue, finished, missed: ids(answers.filter((r) => !r.firstGo)), total: queue.length + finished.length }
  }

  startMixed(onlyWobbly: boolean): Promise<Session> {
    return this.write(async () => {
      const { cards, reviews } = await this.learningRows()
      const stats = allStats(cards, reviews)
      const chosen = cards.filter((c) => isAskable(c) && (!onlyWobbly || stats.get(c.id)!.status === 'wackelt'))
      const session = newSession({ id: crypto.randomUUID(), kind: 'mixed', areaId: null, roundId: null, queue: orderMixed(chosen, stats).map((c) => c.id) })
      await this.setLocal(SESSION, session)
      return session
    })
  }

  async startRepeat(ids: Id[], areaId: Id | null): Promise<Session> {
    const session = newSession({ id: crypto.randomUUID(), kind: 'repeat', areaId, roundId: null, queue: ids })
    await this.setLocal(SESSION, session)
    return session
  }

  /** The running session, up to date. One that has ended stays as it is, for the result. */
  async loadSession(): Promise<Session | null> {
    const session = await this.getLocal<Session>(SESSION)
    if (!session || session.queue.length === 0) return session ?? null
    if (session.kind === 'round') return this.withRound(session)
    const usable = new Set((await this.learningRows()).cards.filter(isAskable).map((c) => c.id))
    const queue = session.queue.filter((id) => usable.has(id))
    return { ...session, queue, total: queue.length + session.finished.length }
  }

  /** Ends mixed learning or a repeat early, so the result can be shown. */
  async stopSession(session: Session): Promise<void> {
    await this.setLocal(SESSION, { ...session, queue: [], rest: session.queue })
  }

  recordAnswer(session: Session, outcome: Outcome, meta: AnswerMeta): Promise<{ session: Session; end: boolean }> {
    return this.write(async () => {
      const cardId = session.queue[0]
      if (cardId === undefined) return { session, end: true }
      const at = this.now()
      const isRound = session.kind === 'round'
      const roundId = isRound ? await this.roundFor(session, at) : null
      const result = answer(session, outcome)
      await this.put('reviews', { cardId, sessionId: session.id, roundId, kind: session.kind, ...meta, finished: outcome.finished, firstGo: result.firstGo, at, undone: false })
      const next = isRound ? await this.withRound({ ...result.session, roundId }) : result.session
      const end = next.queue.length === 0
      if (end && isRound) await this.completeRound(session.areaId!)
      await this.setLocal(SESSION, next)
      return { session: next, end }
    })
  }

  /** The round an answer belongs to. Another device may have closed the one this session began with. */
  private async roundFor(session: Session, at: number): Promise<Id> {
    const own = await this.db.rounds.get(session.roundId!)
    if (own && own.deletedAt === null && own.completedAt === null) return own.id
    const open = openRounds(session.areaId!, await this.db.rounds.toArray())[0]
    if (open) return open.id
    const created = await this.put('rounds', { areaId: session.areaId!, startedAt: at, completedAt: null, firstGo: 0, total: 0 }, own ? crypto.randomUUID() : session.roundId!)
    return created.id
  }

  undoLast(session: Session): Promise<Session | null> {
    return this.write(async () => {
      const mine = (await this.db.reviews.where('sessionId').equals(session.id).toArray()).filter((r) => !r.undone).sort((a, b) => a.at - b.at)
      const last = mine.pop()
      if (!last) return null
      await this.patch('reviews', last.id, { undone: true })
      const round = last.roundId ? await this.db.rounds.get(last.roundId) : undefined
      if (round) await this.reopenRounds(round)
      const id = last.cardId
      const without = (ids: Id[]) => ids.filter((x) => x !== id)
      const missedBefore = mine.some((r) => r.cardId === id && !r.firstGo)
      let back: Session = { ...session, queue: [id, ...without(session.queue.length ? session.queue : (session.rest ?? []))], rest: undefined, finished: without(session.finished), missed: missedBefore ? session.missed : without(session.missed) }
      if (session.kind === 'round') back = await this.withRound(back)
      await this.setLocal(SESSION, back)
      return back
    })
  }

  /** Completes the oldest open round of an area with the answers of all open ones; the others are closed with it. */
  private async completeRound(areaId: Id): Promise<void> {
    const { rounds, reviews } = await this.learningRows()
    const [oldest, ...others] = openRounds(areaId, rounds)
    if (!oldest) return
    const firstFinish = new Map<Id, boolean>()
    for (const r of answersIn([oldest, ...others], reviews)) if (r.finished && !firstFinish.has(r.cardId)) firstFinish.set(r.cardId, r.firstGo)
    const at = this.now()
    await this.patch('rounds', oldest.id, { completedAt: at, firstGo: [...firstFinish.values()].filter(Boolean).length, total: firstFinish.size })
    for (const other of others) await this.patch('rounds', other.id, { deletedAt: at })
  }

  /** Takes a completion back, including the rounds that were closed with it. */
  private async reopenRounds(round: Round): Promise<void> {
    const closedAt = round.completedAt ?? round.deletedAt
    if (closedAt === null) return
    for (const r of await this.db.rounds.toArray()) {
      if (r.areaId === round.areaId && (r.completedAt === closedAt || r.deletedAt === closedAt)) await this.patch('rounds', r.id, { completedAt: null, deletedAt: null, firstGo: 0, total: 0, reopenedAt: this.now() })
    }
  }

  /** A round whose last open card was deleted or moved is completed, or dropped if nothing was finished in it. */
  private async tidyRounds(): Promise<void> {
    if (await this.getLocal(PARTIAL)) return
    const { cards, rounds, reviews } = await this.learningRows()
    for (const areaId of new Set(rounds.filter((r) => r.completedAt === null).map((r) => r.areaId))) {
      if (openCards(areaId, cards, rounds, reviews).length) continue
      const open = openRounds(areaId, rounds)
      if (answersIn(open, reviews).some((r) => r.finished)) await this.completeRound(areaId)
      else for (const r of open) await this.remove('rounds', r.id)
    }
  }

  // ---------- syncing ----------

  /** Stores rows from the server that are newer than the ones here. They don't go back into the outbox. */
  takeOver(rows: RemoteRow[]): Promise<number> {
    return this.write(async () => {
      let changed = 0
      for (const { kind, data } of rows) {
        if (!TABLES.includes(kind)) continue
        const old = await this.db.rowsOf(kind).get(data.id)
        // With equal times the server's version counts, so that all devices end up with the same one.
        if (old && old.updatedAt > data.updatedAt) continue
        if (old && old.updatedAt === data.updatedAt && JSON.stringify(old) === JSON.stringify(data)) continue
        // A round finished here stays finished, even if another device closed it together with its own.
        if (kind === 'rounds' && data.deletedAt !== null && old && old.deletedAt === null && ((old as Round).completedAt ?? 0) > ((data as Round).reopenedAt ?? 0)) {
          await this.store('rounds', { ...(old as Round), updatedAt: Math.max(this.now(), data.updatedAt + 1) })
          continue
        }
        await this.db.table(kind).put(data)
        changed++
      }
      return changed
    })
  }

  /** After syncing: closes rounds with nothing left. */
  settleRounds = (): Promise<void> => this.write(() => this.tidyRounds())
}
