import { alive, type Work } from './types'

type Named = Pick<Work, 'author' | 'title' | 'year'>

const tidy = (text: string) => text.replace(/[\s\u00a0]+/g, ' ').trim()
const plain = (text: string) => tidy(text.replace(/[„“”"'»«‚‘’*]/g, '')).toLocaleLowerCase('de')

export function parseWork(text: string): Named {
  const [, rest = '', year = ''] = tidy(text).match(/^(.*?)(?:\s*\(([^()]*\d[^()]*)\))?$/) ?? []
  const comma = rest.indexOf(',')
  return comma < 0
    ? { author: '', title: rest.trim(), year: year.trim() }
    : { author: rest.slice(0, comma).trim(), title: rest.slice(comma + 1).trim(), year: year.trim() }
}

export const formatWork = (w: Named, withYear = true): string =>
  (w.author ? `${w.author}, ` : '') + w.title + (withYear && w.year ? ` (${w.year})` : '')

/** Finds a work she already has. The year doesn't matter; the title alone is enough if only one work has it. */
export function findWork(text: string, works: Work[]): Work | null {
  const { author, title } = parseWork(text)
  if (!title) return null
  // The whole text first, for authors with a comma in their name.
  const whole = plain((author ? `${author}, ` : '') + title)
  const exact = alive(works).find((w) => w.author && plain(formatWork(w, false)) === whole)
  if (exact) return exact
  const same = alive(works).filter((w) => plain(w.title) === plain(title))
  if (author) return same.find((w) => plain(w.author) === plain(author)) ?? null
  return same.length === 1 ? same[0]! : null
}

export const sameText = (a: string, b: string) => plain(a) === plain(b)

export function suggestWorks(text: string, works: Work[], limit = 4): Work[] {
  const words = plain(text).split(' ').filter(Boolean)
  if (words.length === 0) return []
  return alive(works)
    .filter((w) => words.every((word) => plain(formatWork(w)).includes(word)))
    .sort((a, b) => formatWork(a).localeCompare(formatWork(b), 'de'))
    .slice(0, limit)
}
