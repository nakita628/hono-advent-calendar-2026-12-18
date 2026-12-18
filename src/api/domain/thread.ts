import * as v from 'valibot'

import { makeComment } from './comment'
import { toIsoTime } from './time'

/** The comments a thread takes. Past them it is full, and a new thread goes on. */
const COMMENT_LIMIT = 1000

/** An hour and a day, in milliseconds. */
const HOUR_MS = 3_600_000
const DAY_MS = 86_400_000

const CanCommentInput = v.pipe(v.object({ commentCount: v.number() }), v.readonly())

/**
 * Whether a thread takes one more comment: it takes 1,000, its first comment included.
 *
 * @param input.commentCount - The comments the thread has, deleted ones included (they keep
 *   their numbers)
 * @returns true while the thread has fewer than 1,000 comments
 * @example
 * ```ts
 * canComment({ commentCount: 999 }) // => true
 * canComment({ commentCount: 1000 }) // => false
 * ```
 */
export function canComment(input: v.InferOutput<typeof CanCommentInput>) {
  return input.commentCount < COMMENT_LIMIT
}

const MomentumOfInput = v.pipe(
  v.object({ commentCount: v.number(), createdAt: v.string(), now: v.number() }),
  v.readonly(),
)

/**
 * The 勢い of a thread: the comments it got per day since it was made, rounded. A thread less
 * than an hour old counts as an hour old, so that its first comments do not read as thousands a
 * day.
 *
 * @param input.commentCount - The comments the thread has
 * @param input.createdAt - When the thread was made, as SQLite writes it (UTC)
 * @param input.now - The time to measure at, in milliseconds since the epoch
 * @returns The comments per day, a whole number
 * @example
 * ```ts
 * momentumOf({ commentCount: 12, createdAt: '2026-12-18 00:00:00', now: Date.parse('2026-12-18T12:00:00Z') })
 * // => 24
 * ```
 */
export function momentumOf(input: v.InferOutput<typeof MomentumOfInput>) {
  const elapsed = Math.max(input.now - Date.parse(toIsoTime({ time: input.createdAt })), HOUR_MS)
  return Math.round((input.commentCount * DAY_MS) / elapsed)
}

const FindDuplicateTagInput = v.pipe(
  v.object({ tags: v.pipe(v.array(v.string()), v.readonly()) }),
  v.readonly(),
)

/**
 * The first tag that a new thread lists twice: a thread has each tag once.
 *
 * @param input.tags - The tags of the new thread, as typed (trimmed by the schema)
 * @returns The tag that comes again, or undefined when every tag is different
 * @example
 * ```ts
 * findDuplicateTag({ tags: ['hono', 'jsx', 'hono'] }) // => 'hono'
 * findDuplicateTag({ tags: ['hono', 'jsx'] }) // => undefined
 * ```
 */
export function findDuplicateTag(input: v.InferOutput<typeof FindDuplicateTagInput>) {
  return input.tags.find((tag, index) => input.tags.indexOf(tag) !== index)
}

const CommentRow = v.pipe(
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
)

const MakeThreadInput = v.pipe(
  v.object({
    thread: v.pipe(v.object({ id: v.number(), title: v.string() }), v.readonly()),
    tags: v.pipe(v.array(v.pipe(v.object({ label: v.string() }), v.readonly())), v.readonly()),
    comments: v.pipe(v.array(CommentRow), v.readonly()),
  }),
  v.readonly(),
)

/**
 * A thread as its page shows it: its tags, every comment in the order of the rows (by number),
 * and whether it takes another comment.
 *
 * @param input.thread - The row of the Thread table (`id`, `title`)
 * @param input.tags - The tag rows of the thread, in the order they were given
 * @param input.comments - The comment rows of the thread, by number
 * @returns The Thread of the API, `{ id, title, tags, writable, comments }`
 * @example
 * ```ts
 * makeThread({
 *   thread: { id: 1, title: 'Hono 5 の感想' },
 *   tags: [{ label: 'hono' }],
 *   comments: [{ id: 10, number: 1, name: '', body: 'どうですか', sage: 0, deleteKeyHash: null,
 *     deletedAt: null, createdAt: '2026-12-18 09:00:00' }],
 * })
 * // => { id: 1, title: 'Hono 5 の感想', tags: ['hono'], writable: true, comments: [{ id: 10,
 * //      number: 1, name: '名無しさん', body: 'どうですか', sage: false, deleted: false,
 * //      deletable: false, createdAt: '2026-12-18T09:00:00Z' }] }
 * ```
 */
export function makeThread(input: v.InferOutput<typeof MakeThreadInput>) {
  return {
    id: input.thread.id,
    title: input.thread.title,
    tags: input.tags.map((tag) => tag.label),
    writable: canComment({ commentCount: input.comments.length }),
    comments: input.comments.map((comment) => makeComment({ comment })),
  } as const
}

const ThreadSummaryRow = v.pipe(
  v.object({
    id: v.number(),
    title: v.string(),
    commentCount: v.number(),
    createdAt: v.string(),
    bumpedAt: v.string(),
  }),
  v.readonly(),
)

const MakeThreadSummaryInput = v.pipe(
  v.object({
    thread: ThreadSummaryRow,
    tags: v.pipe(v.array(v.pipe(v.object({ label: v.string() }), v.readonly())), v.readonly()),
    now: v.number(),
  }),
  v.readonly(),
)

/**
 * A thread as the list shows it: its tags, its comment count, its 勢い measured at `now`, and
 * when it was last brought up.
 *
 * @param input.thread - The row of the thread (`id`, `title`, `commentCount`, `createdAt`,
 *   `bumpedAt`)
 * @param input.tags - Its tag rows (`label`), in the order they were given
 * @param input.now - The time the 勢い is measured at, in milliseconds since the epoch
 * @returns The ThreadSummary of the API, `{ id, title, tags, commentCount, momentum, bumpedAt }`
 * @example
 * ```ts
 * makeThreadSummary({
 *   thread: { id: 1, title: 'Hono 5 の感想', commentCount: 12, createdAt: '2026-12-18 00:00:00',
 *     bumpedAt: '2026-12-18 11:00:00' },
 *   tags: [{ label: 'hono' }],
 *   now: Date.parse('2026-12-18T12:00:00Z'),
 * })
 * // => { id: 1, title: 'Hono 5 の感想', tags: ['hono'], commentCount: 12, momentum: 24,
 * //      bumpedAt: '2026-12-18T11:00:00Z' }
 * ```
 */
export function makeThreadSummary(input: v.InferOutput<typeof MakeThreadSummaryInput>) {
  return {
    id: input.thread.id,
    title: input.thread.title,
    tags: input.tags.map((tag) => tag.label),
    commentCount: input.thread.commentCount,
    momentum: momentumOf({
      commentCount: input.thread.commentCount,
      createdAt: input.thread.createdAt,
      now: input.now,
    }),
    bumpedAt: toIsoTime({ time: input.thread.bumpedAt }),
  } as const
}

const MakeThreadSummariesInput = v.pipe(
  v.object({
    threads: v.pipe(v.array(ThreadSummaryRow), v.readonly()),
    tags: v.pipe(
      v.array(v.pipe(v.object({ threadId: v.number(), label: v.string() }), v.readonly())),
      v.readonly(),
    ),
    now: v.number(),
  }),
  v.readonly(),
)

/**
 * The threads of the list, in the order of the rows (the last brought up first): the tag rows,
 * read for every thread at once, go each to its own thread (makeThreadSummary).
 *
 * @param input.threads - One row per thread (`id`, `title`, `commentCount`, `createdAt`,
 *   `bumpedAt`)
 * @param input.tags - The tag rows of the threads (`threadId`, `label`), in the order given; a
 *   row of a thread not listed is left out
 * @param input.now - The time the 勢い is measured at, in milliseconds since the epoch
 * @returns The ThreadSummary of the API for each row: `{ id, title, tags, commentCount,
 *   momentum, bumpedAt }[]`
 * @example
 * ```ts
 * makeThreadSummaries({
 *   threads: [{ id: 1, title: 'Hono 5 の感想', commentCount: 12, createdAt: '2026-12-18 00:00:00',
 *     bumpedAt: '2026-12-18 11:00:00' }],
 *   tags: [{ threadId: 1, label: 'hono' }, { threadId: 2, label: '雑談' }],
 *   now: Date.parse('2026-12-18T12:00:00Z'),
 * })
 * // => [{ id: 1, title: 'Hono 5 の感想', tags: ['hono'], commentCount: 12, momentum: 24,
 * //       bumpedAt: '2026-12-18T11:00:00Z' }]
 * ```
 */
export function makeThreadSummaries(input: v.InferOutput<typeof MakeThreadSummariesInput>) {
  return input.threads.map((thread) =>
    makeThreadSummary({
      thread,
      tags: input.tags.filter((tag) => tag.threadId === thread.id),
      now: input.now,
    }),
  )
}
