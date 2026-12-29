import { describe, expect, it } from 'vitest'
import { findWork, formatWork, parseWork, suggestWorks } from './works'
import type { Work } from './types'

const work = (id: string, author: string, title: string, year = ''): Work => ({ id, author, title, year, epochId: null, createdAt: 0, updatedAt: 0, deletedAt: null })
const works = [
  work('nathan', 'Lessing', 'Nathan der Weise', '1779'), work('emilia', 'Lessing', 'Emilia Galotti', '1772'),
  work('faust', 'Goethe', 'Faust I', '1808'), work('briest', 'Fontane', 'Effi Briest', '1895'), work('weber1', 'Heine', 'Die schlesischen Weber', '1844'),
  work('weber2', 'Hauptmann', 'Die Weber', '1892'),
]

describe('parseWork', () => {
  it('splits author, title and year', () => {
    expect(parseWork('Lessing, Nathan der Weise (1779)')).toEqual({ author: 'Lessing', title: 'Nathan der Weise', year: '1779' })
    expect(parseWork('  Büchner,  Woyzeck (entstanden 1836) ')).toEqual({ author: 'Büchner', title: 'Woyzeck', year: 'entstanden 1836' })
    expect(parseWork('Nibelungenlied')).toEqual({ author: '', title: 'Nibelungenlied', year: '' })
    expect(parseWork('Hoffmann, Der goldne Topf')).toEqual({ author: 'Hoffmann', title: 'Der goldne Topf', year: '' })
  })
  it('gives the same text back', () => {
    for (const t of ['Lessing, Nathan der Weise (1779)', 'Nibelungenlied', 'Hoffmann, Der goldne Topf']) expect(formatWork(parseWork(t))).toBe(t)
  })
})

describe('findWork', () => {
  it('finds a work typed a little differently', () => {
    expect(findWork('lessing,  nathan der weise', works)?.id).toBe('nathan')
    expect(findWork('„Nathan der Weise“', works)?.id).toBe('nathan')
    expect(findWork('Lessing, Nathan der Weise (1778)', works)?.id).toBe('nathan')
    expect(findWork('Effi Briest', works)?.id).toBe('briest')
  })
  it('does not guess', () => {
    expect(findWork('Nathan', works)).toBeNull()
    expect(findWork('Schiller, Die Weber', works)).toBeNull()
    expect(findWork('', works)).toBeNull()
    expect(findWork('Die Räuber', works)).toBeNull()
  })
})

it('suggests works by any part of author or title', () => {
  expect(suggestWorks('nath', works).map((w) => w.id)).toEqual(['nathan'])
  expect(suggestWorks('less', works).map((w) => w.id)).toEqual(['emilia', 'nathan'])
  expect(suggestWorks('less emi', works).map((w) => w.id)).toEqual(['emilia'])
  expect(suggestWorks(' ', works)).toEqual([])
})
