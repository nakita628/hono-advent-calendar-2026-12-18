import { describe, expect, test } from 'vite-plus/test'

import {
  canComment,
  findDuplicateTag,
  makeThread,
  makeThreadSummaries,
  makeThreadSummary,
  momentumOf,
} from './thread'

/** A comment row of the Comment table, numbered `number`. */
function commentRow(number: number) {
  return {
    id: number + 100,
    number,
    name: '',
    body: `レス ${number}`,
    sage: 0,
    deleteKeyHash: null,
    deletedAt: null,
    createdAt: '2026-12-18 09:00:00',
  } as const
}

const noon = Date.parse('2026-12-18T12:00:00Z')

describe('canComment', () => {
  test('takes comments up to the 1,000th', () => {
    expect(canComment({ commentCount: 1 })).toBe(true)
    expect(canComment({ commentCount: 999 })).toBe(true)
  })

  test('takes none once the thread has 1,000', () => {
    expect(canComment({ commentCount: 1000 })).toBe(false)
  })
})

describe('momentumOf', () => {
  test('counts the comments per day since the thread was made', () => {
    expect(momentumOf({ commentCount: 12, createdAt: '2026-12-18 00:00:00', now: noon })).toBe(24)
    expect(momentumOf({ commentCount: 30, createdAt: '2026-12-15 12:00:00', now: noon })).toBe(10)
  })

  test('counts a thread less than an hour old as an hour old', () => {
    expect(momentumOf({ commentCount: 3, createdAt: '2026-12-18 11:59:00', now: noon })).toBe(72)
  })

  test('rounds to a whole number', () => {
    expect(momentumOf({ commentCount: 1, createdAt: '2026-12-15 12:00:00', now: noon })).toBe(0)
  })
})

describe('findDuplicateTag', () => {
  test('finds the tag that comes again', () => {
    expect(findDuplicateTag({ tags: ['hono', 'jsx', 'hono'] })).toBe('hono')
  })

  test('finds none when every tag is different, or there is none', () => {
    expect(findDuplicateTag({ tags: ['hono', 'Hono', 'jsx'] })).toBeUndefined()
    expect(findDuplicateTag({ tags: [] })).toBeUndefined()
  })
})

describe('makeThread', () => {
  test('puts the thread together with its tags and comments', () => {
    expect(
      makeThread({
        thread: { id: 1, title: 'Hono 5 の感想' },
        tags: [{ label: 'hono' }, { label: 'jsx' }],
        comments: [commentRow(1)],
      }),
    ).toStrictEqual({
      id: 1,
      title: 'Hono 5 の感想',
      tags: ['hono', 'jsx'],
      writable: true,
      comments: [
        {
          id: 101,
          number: 1,
          name: '名無しさん',
          body: 'レス 1',
          sage: false,
          deleted: false,
          deletable: false,
          createdAt: '2026-12-18T09:00:00Z',
        },
      ],
    })
  })

  test('takes no comment once the thread has 1,000', () => {
    const comments = Array.from({ length: 1000 }, (_, index) => commentRow(index + 1))
    expect(makeThread({ thread: { id: 1, title: '満員' }, tags: [], comments }).writable).toBe(
      false,
    )
  })
})

describe('makeThreadSummary', () => {
  test('puts a list row together: its tags, its 勢い and the ISO time it was brought up', () => {
    expect(
      makeThreadSummary({
        thread: {
          id: 1,
          title: 'Hono 5 の感想',
          commentCount: 12,
          createdAt: '2026-12-18 00:00:00',
          bumpedAt: '2026-12-18 11:00:00.250',
        },
        tags: [{ label: 'hono' }, { label: 'jsx' }],
        now: noon,
      }),
    ).toStrictEqual({
      id: 1,
      title: 'Hono 5 の感想',
      tags: ['hono', 'jsx'],
      commentCount: 12,
      momentum: 24,
      bumpedAt: '2026-12-18T11:00:00.250Z',
    })
  })
})

describe('makeThreadSummaries', () => {
  test('gives each thread its own tags and its 勢い, in the order of the rows', () => {
    expect(
      makeThreadSummaries({
        threads: [
          {
            id: 2,
            title: '年末年始',
            commentCount: 1,
            createdAt: '2026-12-18 11:30:00',
            bumpedAt: '2026-12-18 11:30:00.500',
          },
          {
            id: 1,
            title: 'Hono 5 の感想',
            commentCount: 12,
            createdAt: '2026-12-18 00:00:00',
            bumpedAt: '2026-12-18 11:00:00',
          },
        ],
        tags: [
          { threadId: 1, label: 'hono' },
          { threadId: 2, label: '雑談' },
          { threadId: 1, label: 'jsx' },
          { threadId: 9, label: 'ほかのスレ' },
        ],
        now: noon,
      }),
    ).toStrictEqual([
      {
        id: 2,
        title: '年末年始',
        tags: ['雑談'],
        commentCount: 1,
        momentum: 24,
        bumpedAt: '2026-12-18T11:30:00.500Z',
      },
      {
        id: 1,
        title: 'Hono 5 の感想',
        tags: ['hono', 'jsx'],
        commentCount: 12,
        momentum: 24,
        bumpedAt: '2026-12-18T11:00:00Z',
      },
    ])
  })
})
