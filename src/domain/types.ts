export type Id = string

export interface Row {
  id: Id
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}

export type CardType = 'zitat' | 'werk' | 'epoche' | 'begriff'

export interface Epoch extends Row {
  name: string
  year: number | null
  color: string
  position: number
}

export interface Work extends Row {
  author: string
  title: string
  year: string
  epochId: Id | null
  /** Set when it was merged into another work. Cards added elsewhere in the meantime follow it. */
  mergedInto?: Id
}

export interface Card extends Row {
  type: CardType
  /** Quotation, term or question. Empty for work cards, whose front is the work. */
  front: string
  question: string
  points: string[]
  observation: string
  byHeart: boolean
  workId: Id | null
  motifs: string[]
  epochId: Id | null
  imported: boolean
  /** Correction note from the import, shown in the preview and while editing. */
  note: string
}

export interface Round extends Row {
  areaId: Id
  startedAt: number
  completedAt: number | null
  firstGo: number
  total: number
  /** When a completion was last taken back. An older completion from another device doesn't count then. */
  reopenedAt?: number
}

export type Kind = 'round' | 'mixed' | 'repeat'
export type Question = 'main' | 'wording'

export interface Review extends Row {
  cardId: Id
  sessionId: Id
  roundId: Id | null
  kind: Kind
  question: Question
  ticked: number[]
  finished: boolean
  firstGo: boolean
  durationMs: number
  at: number
  undone: boolean
}

export interface Topic extends Row {
  title: string
  motifs: string[]
}

export interface Thesis extends Row {
  topicKey: string
  workId: Id | null
  workText: string
  text: string
}

export type Rating = 'holprig' | 'gingso' | 'gut'

export interface Plan extends Row {
  topicKey: string
  pairs: { work: string; thesis: string }[]
  rating: Rating | null
  at: number
}

export interface Settings extends Row {
  examDate: string | null
}

/** Area for cards that belong to no epoch ("Grundbegriffe"). */
export const BASICS: Id = 'basics'

export type Status = 'neu' | 'wackelt' | 'sitzt' | 'unfertig'

export interface CardStats {
  count: number
  status: Status
  lastAt: number
  nextQuestion: Question
}

export const alive = <T extends Row>(rows: T[]): T[] => rows.filter((r) => r.deletedAt === null)
