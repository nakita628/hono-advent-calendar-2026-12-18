import { describe, expect, test } from 'vite-plus/test'

import { toIsoTime } from './time'

describe('toIsoTime', () => {
  test('writes the time of SQLite in ISO 8601, in UTC', () => {
    expect(toIsoTime({ time: '2026-12-18 09:00:00' })).toBe('2026-12-18T09:00:00Z')
  })

  test('keeps the milliseconds', () => {
    expect(toIsoTime({ time: '2026-12-18 09:00:00.250' })).toBe('2026-12-18T09:00:00.250Z')
  })

  test('gives a time that Date.parse reads as UTC', () => {
    expect(Date.parse(toIsoTime({ time: '1970-01-01 00:00:01' }))).toBe(1000)
  })
})
