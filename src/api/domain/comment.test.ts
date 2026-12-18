import { describe, expect, test } from 'vite-plus/test'

import { makeComment } from './comment'

const row = {
  id: 7,
  number: 2,
  name: 'ほのお',
  body: 'こんにちは',
  sage: 0,
  deleteKeyHash: null,
  deletedAt: null,
  createdAt: '2026-12-18 09:00:00',
}

describe('makeComment', () => {
  test('shows a comment as it was written', () => {
    expect(makeComment({ comment: row })).toStrictEqual({
      id: 7,
      number: 2,
      name: 'ほのお',
      body: 'こんにちは',
      sage: false,
      deleted: false,
      deletable: false,
      createdAt: '2026-12-18T09:00:00Z',
    })
  })

  test('names a comment written without a name 名無しさん', () => {
    expect(makeComment({ comment: { ...row, name: '' } }).name).toBe('名無しさん')
  })

  test('reads sage from the 0 or 1 of SQLite', () => {
    expect(makeComment({ comment: { ...row, sage: 1 } }).sage).toBe(true)
  })

  test('can delete a comment that has a delete key', () => {
    expect(makeComment({ comment: { ...row, deleteKeyHash: 'ab:cd' } }).deletable).toBe(true)
  })

  test('shows a notice in place of a deleted comment, which keeps its number', () => {
    expect(
      makeComment({
        comment: { ...row, body: '', deleteKeyHash: 'ab:cd', deletedAt: '2026-12-18 10:00:00' },
      }),
    ).toStrictEqual({
      id: 7,
      number: 2,
      name: 'ほのお',
      body: 'このレスは削除されました',
      sage: false,
      deleted: true,
      deletable: false,
      createdAt: '2026-12-18T09:00:00Z',
    })
  })
})
