import Dexie, { type Table } from 'dexie'
import type { Card, Epoch, Id, Plan, Review, Round, Settings, Thesis, Topic, Work } from '../domain/types'

export interface Tables {
  epochs: Epoch
  works: Work
  cards: Card
  rounds: Round
  reviews: Review
  topics: Topic
  theses: Thesis
  plans: Plan
  settings: Settings
}
export type TableName = keyof Tables
export const TABLES: TableName[] = ['epochs', 'works', 'cards', 'rounds', 'reviews', 'topics', 'theses', 'plans', 'settings']

export interface OutboxEntry {
  seq?: number
  table: TableName
  rowId: Id
}

export class AppDb extends Dexie {
  epochs!: Table<Epoch, Id>
  works!: Table<Work, Id>
  cards!: Table<Card, Id>
  rounds!: Table<Round, Id>
  reviews!: Table<Review, Id>
  topics!: Table<Topic, Id>
  theses!: Table<Thesis, Id>
  plans!: Table<Plan, Id>
  settings!: Table<Settings, Id>
  /** Rows that still have to be sent. */
  outbox!: Table<OutboxEntry, number>
  /** Things that stay on this device: running session, half-typed text, sync position. */
  local!: Table<{ key: string; value: unknown }, string>

  constructor(name = 'karteikarten') {
    super(name)
    this.version(1).stores({
      epochs: 'id', works: 'id', cards: 'id', rounds: 'id, areaId', reviews: 'id, cardId, roundId, sessionId', topics: 'id', theses: 'id', plans: 'id', settings: 'id',
      outbox: '++seq', local: 'key',
    })
  }

  rowsOf<T extends TableName>(name: T): Table<Tables[T], Id> {
    return this.table(name)
  }
}
