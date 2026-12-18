import * as v from 'valibot'

import { toIsoTime } from './time'

const MakeCommentInput = v.pipe(
  v.object({
    comment: v.pipe(
      v.object({
        id: v.number(),
        number: v.number(),
        name: v.string(),
        body: v.string(),
        sage: v.number(),
        deleteKeyHash: v.nullable(v.string()),
        deletedAt: v.nullable(v.string()),
        createdAt: v.string(),
      }),
      v.readonly(),
    ),
  }),
  v.readonly(),
)

/**
 * A comment as the thread page shows it, from its row: the name 名無しさん when it was written
 * without one, a notice in place of the text once it is deleted (its number stays, so the
 * numbers after it do not move), and whether it can still be deleted. The hash of the delete key
 * stays on the server: only whether there is one leaves it.
 *
 * @param input.comment - The row of the Comment table (`sage` is 0 or 1, as SQLite stores it)
 * @returns The Comment of the API, `{ id, number, name, body, sage, deleted, deletable, createdAt }`
 * @example
 * ```ts
 * makeComment({
 *   comment: { id: 7, number: 2, name: '', body: 'こんにちは', sage: 1, deleteKeyHash: 'ab:cd',
 *     deletedAt: null, createdAt: '2026-12-18 09:00:00' },
 * })
 * // => { id: 7, number: 2, name: '名無しさん', body: 'こんにちは', sage: true, deleted: false,
 * //      deletable: true, createdAt: '2026-12-18T09:00:00Z' }
 * ```
 */
export function makeComment(input: v.InferOutput<typeof MakeCommentInput>) {
  const deleted = input.comment.deletedAt !== null
  return {
    id: input.comment.id,
    number: input.comment.number,
    name: input.comment.name === '' ? '名無しさん' : input.comment.name,
    body: deleted ? 'このレスは削除されました' : input.comment.body,
    sage: input.comment.sage !== 0,
    deleted,
    deletable: !deleted && input.comment.deleteKeyHash !== null,
    createdAt: toIsoTime({ time: input.comment.createdAt }),
  } as const
}
