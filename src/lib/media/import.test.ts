import { describe, expect, it } from 'vitest'
import { mapLimit } from './import'

describe('mapLimit', () => {
  it('keeps order, limits concurrency, captures failures', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const results = await mapLimit([1, 2, 3, 4, 5], 2, async (n) => {
      inFlight++
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 5 * (6 - n)))
      inFlight--
      if (n === 3) throw new Error('three')
      return n * 10
    })
    expect(maxInFlight).toBe(2)
    expect(results.map((r) => (r.status === 'fulfilled' ? r.value : 'err'))).toEqual([
      10,
      20,
      'err',
      40,
      50,
    ])
  })
})
