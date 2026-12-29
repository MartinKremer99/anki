import { describe, expect, it } from 'vitest'
import { compareWorks, topicList } from './topics'
import { card } from './testing'
import type { Epoch, Plan, Thesis, Topic, Work } from './types'

const base = { createdAt: 0, updatedAt: 0, deletedAt: null }
const works: Work[] = [
  { ...base, id: 'w', author: 'Goethe', title: 'Werther', year: '1774', epochId: 'sud' },
  { ...base, id: 'k', author: 'Kafka', title: 'Die Verwandlung', year: '1915', epochId: 'ex' },
  { ...base, id: 's', author: 'Hoffmann', title: 'Der Sandmann', year: '1816', epochId: 'ro' },
]
const epochs: Epoch[] = [['sud', 1], ['ro', 2], ['ex', 3]].map(([id, position]) => ({ ...base, id: String(id), name: String(id), year: 0, color: '', position: Number(position) }))
const cards = [
  card({ type: 'werk', workId: 'k', motifs: ['Außenseiter', 'Familie'], points: ['Wird zum Fremden', 'zweitens'], epochId: 'ex' }),
  card({ type: 'zitat', workId: 'w', motifs: ['Außenseiter'], observation: 'Zu viel Gefühl für diese Welt', points: [], epochId: 'sud' }),
  card({ type: 'werk', workId: 'w', motifs: ['Außenseiter', 'Liebe'], points: ['Briefroman'], epochId: 'sud' }),
  card({ type: 'werk', workId: 'w', motifs: ['Liebe'], points: ['Lotte'], epochId: 'sud' }),
  card({ type: 'begriff', motifs: ['Außenseiter'] }),
]
const topic: Topic = { ...base, id: 't1', title: 'Das Individuum in der Literatur', motifs: ['Individuum'] }
const plan = (topicKey: string, rating: Plan['rating'], at: number): Plan => ({ ...base, id: `${topicKey}${at}`, topicKey, pairs: [], rating, at })

describe('topicList', () => {
  it('makes a topic from a motif with at least two different works', () => {
    const list = topicList(cards, works, [], [], [])
    expect(list.map((t) => [t.title, t.workCount])).toEqual([['Außenseiter', 2]])
  })
  it('puts new topics first, then holprig, ging so, gut, and the longest ago within a group', () => {
    const topics = ['A', 'B', 'C', 'D', 'E'].map((title) => ({ ...topic, id: title, title, motifs: [title] }))
    const plans = [plan('A', 'gut', 1), plan('B', 'gingso', 2), plan('C', 'gut', 5), plan('C', 'holprig', 9), plan('D', 'holprig', 3)]
    const list = topicList([], works, topics, plans, [])
    expect(list.map((t) => t.title)).toEqual(['E', 'D', 'C', 'B', 'A'])
    expect(list.find((t) => t.title === 'C')).toMatchObject({ times: 2, lastRating: 'holprig', lastAt: 9 })
  })
  it('does not list a motif twice when she has a topic with exactly this title', () => {
    expect(topicList(cards, works, [{ ...topic, title: 'außenseiter', motifs: ['Außenseiter'] }], [], [])).toHaveLength(1)
  })
})

describe('compareWorks', () => {
  it('shows each work once, in the order of the epochs, with the best line', () => {
    const theses: Thesis[] = [
      { ...base, id: '1', topicKey: 'motif:außenseiter', workId: 'k', workText: '', text: 'alt', updatedAt: 1 },
      { ...base, id: '2', topicKey: 'motif:außenseiter', workId: 'k', workText: '', text: 'Die Familie macht ihn zum Fremden', updatedAt: 2 },
    ]
    expect(compareWorks(['Außenseiter'], cards, works, epochs, theses, 'motif:außenseiter')).toEqual([
      { epochId: 'sud', workId: 'w', label: 'Goethe, Werther', line: 'Zu viel Gefühl für diese Welt' },
      { epochId: 'ex', workId: 'k', label: 'Kafka, Die Verwandlung', line: 'Die Familie macht ihn zum Fremden' },
    ])
  })
  it('includes works that have only a thesis for this topic', () => {
    const theses: Thesis[] = [{ ...base, id: '1', topicKey: 't1', workId: 's', workText: '', text: 'Wahrnehmung trennt ihn' }, { ...base, id: '2', topicKey: 't1', workId: null, workText: 'Seghers, Das siebte Kreuz', text: 'Am Rand des Alltags' }]
    expect(compareWorks(['Individuum'], cards, works, epochs, theses, 't1').map((x) => x.label)).toEqual(['Hoffmann, Der Sandmann', 'Seghers, Das siebte Kreuz'])
  })
})
