import { describe, expect, it } from 'vitest'
import { answer, gradeTicks, newSession } from './session'

const miss = { finished: false, clean: false }
const good = { finished: true, clean: true }
const half = { finished: true, clean: false }

describe('gradeTicks', () => {
  it('takes all as known, half as finished and less as again', () => {
    expect(gradeTicks(4, 4)).toEqual(good)
    expect(gradeTicks(2, 4)).toEqual(half)
    expect(gradeTicks(1, 4)).toEqual(miss)
    expect(gradeTicks(2, 3)).toEqual(half)
    expect(gradeTicks(1, 3)).toEqual(miss)
    expect(gradeTicks(0, 2)).toEqual(miss)
  })
})

describe('answer', () => {
  it('brings a missed card back at the end of a round and ends when all are finished', () => {
    let s = newSession({ id: 's', kind: 'round', areaId: 'barock', roundId: 'r', queue: ['a', 'b', 'c'] })
    let r = answer(s, miss)
    expect(r).toMatchObject({ firstGo: false, end: false })
    expect(r.session.queue).toEqual(['b', 'c', 'a'])
    s = answer(answer(r.session, good).session, half).session
    expect(s.missed).toEqual(['a', 'c'])
    r = answer(s, good)
    expect(r).toMatchObject({ firstGo: false, end: true })
    expect(r.session.finished).toEqual(['b', 'c', 'a'])
    expect(r.session.total).toBe(3)
  })
  it('brings a missed card back after ten others in mixed learning', () => {
    const queue = Array.from({ length: 30 }, (_, i) => `c${i}`)
    const s = answer(newSession({ id: 's', kind: 'mixed', areaId: null, roundId: null, queue }), miss).session
    expect(s.queue.indexOf('c0')).toBe(10)
    const short = answer(newSession({ id: 's', kind: 'mixed', areaId: null, roundId: null, queue: ['a', 'b'] }), miss).session
    expect(short.queue).toEqual(['b', 'a'])
  })
  it('counts a clean answer as known at first go only without a miss before', () => {
    const s = newSession({ id: 's', kind: 'round', areaId: 'x', roundId: 'r', queue: ['a'], missed: ['a'] })
    expect(answer(s, good).firstGo).toBe(false)
    expect(answer({ ...s, missed: [] }, good).firstGo).toBe(true)
    expect(answer({ ...s, missed: [] }, half).firstGo).toBe(false)
  })
})
