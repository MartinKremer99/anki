import type { Card, CardType, Question } from './types'

export interface Draft {
  type: CardType
  front: string
  question: string
  points: string[]
  observation: string
  byHeart: boolean
  work: string
  motifs: string[]
  epoch: string
  note: string
}

export interface TopicDraft {
  title: string
  motifs: string[]
  theses: { work: string; text: string }[]
}

export interface Parsed {
  cards: Draft[]
  topics: TopicDraft[]
  problems: { block: number; text: string }[]
}

const TYPES: Record<string, CardType> = { zitat: 'zitat', werk: 'werk', epoche: 'epoche', begriff: 'begriff' }
const FIELDS = ['zitat', 'werk', 'epoche', 'begriff', 'thema', 'woher', 'frage', 'wissen', 'beobachtung', 'passt zu', 'zu epoche', 'auswendig', 'hinweis', 'motive', 'these']
/** Longer than any sensible card. Usually a separating line is missing. */
const LONG = 3000
const LABEL = new RegExp(`^(${FIELDS.join('|')})\\s*:\\s*(.*)$`, 'i')

const list = (text: string) => [...new Set(text.split(/[,\n]/).map((m) => m.trim()).filter(Boolean))]
const lines = (text: string) => text.split('\n').map((l) => l.replace(/^[-•*–]\s+/, '').trim()).filter(Boolean)

/** Removes quotation marks only when they enclose the whole quotation. */
export function unquote(text: string): string {
  const inner = text.trim().match(/^[„“"»](.*)[“”"«]$/s)?.[1]
  return inner !== undefined && !/[„“”"»«]/.test(inner) ? inner.trim() : text.trim()
}

function readBlock(text: string): [label: string, value: string][] {
  const out: [string, string][] = []
  for (const line of text.split('\n')) {
    const match = line.match(LABEL)
    if (match) out.push([match[1]!.toLowerCase(), match[2]!.trim()])
    else if (out.length) out.at(-1)![1] += `\n${line}`
    else if (line) out.push(['', line])
  }
  return out.map(([label, value]) => [label, value.trim()])
}

export function parseCards(text: string, epochNames: string[]): Parsed {
  const result: Parsed = { cards: [], topics: [], problems: [] }
  const clean = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[\t\u00a0\u202f]+/g, ' ').trim()).join('\n')
  const blocks = clean.split(/^---+$/m).map((b) => b.trim()).filter(Boolean)
  blocks.forEach((blockText, i) => {
    const fields = readBlock(blockText)
    const [label, first] = fields[0]!
    const rest = fields.slice(1)
    const get = (...names: string[]) => rest.find(([l]) => names.includes(l))?.[1] ?? ''
    const problem = (message: string) => result.problems.push({ block: i + 1, text: message })

    if (blockText.length > LONG) problem('Diese Karte ist sehr lang. Fehlt irgendwo eine Zeile mit ---?')

    if (label === 'thema') {
      const theses = rest.filter(([l]) => l === 'these').map(([, v]) => {
        const [work = '', thesis = ''] = v.split('|')
        return { work: work.trim(), text: thesis.trim() }
      })
      result.topics.push({ title: first, motifs: list(get('motive', 'passt zu')), theses })
      return
    }
    const type = label === '' ? 'begriff' : TYPES[label]
    if (!type || !first) return void problem('Hier fehlt die erste Zeile, zum Beispiel „Begriff: …“.')

    const [title = '', ...more] = label === '' ? first.split('\n') : [first]
    const wanted = type === 'epoche' ? get('zu epoche') : get('epoche', 'zu epoche')
    const epoch = epochNames.find((n) => n.toLowerCase() === wanted.toLowerCase()) ?? ''
    if (wanted && !epoch) problem(`Die Epoche „${wanted}“ gibt es nicht.`)
    result.cards.push({
      type,
      front: type === 'werk' ? '' : type === 'zitat' ? unquote(title) : title,
      question: get('frage'),
      points: type === 'zitat' ? [] : lines(label === '' ? more.join('\n') : get('wissen')),
      observation: get('beobachtung'),
      byHeart: type === 'zitat' && !/^nein$/i.test(get('auswendig')),
      work: type === 'werk' ? title : get('woher'),
      motifs: list(get('passt zu')),
      epoch,
      note: get('hinweis'),
    })
  })
  return result
}

/** About a quarter of the quotation, three to five words, at most the first line, and never all of it. */
export function openingWords(quote: string): string {
  const all = quote.split(/\s+/).filter(Boolean)
  const firstLine = quote.split('\n')[0]!.split(/\s+/).filter(Boolean)
  const wanted = Math.min(5, Math.max(3, Math.round(all.length / 4)))
  const count = Math.max(1, Math.min(wanted, firstLine.length, Math.floor(all.length / 2)))
  return `${all.slice(0, count).join(' ').replace(/[,;:]$/, '')} …`
}

const NUMBERS = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf']
const isQuestion = (text: string) => text.trim().endsWith('?')

export function askFor(card: Pick<Card, 'type' | 'front' | 'question' | 'points'>, question: Question): string {
  if (card.type === 'zitat') return question === 'wording' ? 'Wie geht es weiter? Sprich es laut zu Ende.' : 'Woher stammt das, und wofür kannst du es im Aufsatz brauchen?'
  const n = card.points.length
  const own = card.question.trim()
  const standard = card.type === 'begriff' ? (n > 1 ? 'Was gehört dazu?' : 'Was bedeutet das?') : 'Was musst du sicher wissen?'
  const ask = own || (isQuestion(card.front) ? '' : standard)
  return [ask, n > 1 ? `Es sind ${NUMBERS[n] ?? n} Punkte.` : ''].filter(Boolean).join(' ')
}
