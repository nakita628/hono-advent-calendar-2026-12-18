import { Effect } from 'effect'
import * as v from 'valibot'

import { DatabaseError } from '@/api/errors'
import { sql } from '@/api/infra'

const ReadCommentCountRowInput = v.pipe(
  v.object({ threadId: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Counts the comments of a thread, deleted ones included (they keep their numbers).
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ Comment : has
 *   Thread {
 *     int id PK "スレッド ID"
 *   }
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *   }
 * ```
 *
 * ```sql
 * SELECT t.id, count(c.id) AS commentCount
 * FROM Thread t LEFT JOIN Comment c ON c.threadId = t.id
 * WHERE t.id = ? GROUP BY t.id
 * ```
 *
 * @param input.threadId - The id of the thread
 * @returns An Effect of `{ id, commentCount }`, or of undefined when there is no such thread,
 *   failing with DatabaseError
 */
export function readCommentCountRow(input: v.InferOutput<typeof ReadCommentCountRowInput>) {
  return Effect.try({
    try: () => {
      const [row] = sql(
        'SELECT t.id, count(c.id) AS commentCount FROM Thread t LEFT JOIN Comment c ON c.threadId = t.id WHERE t.id = ? GROUP BY t.id',
        input.threadId,
      )
      return row
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const CreateCommentRowInput = v.pipe(
  v.object({
    threadId: v.pipe(v.number(), v.brand('ThreadId')),
    name: v.string(),
    body: v.string(),
    sage: v.boolean(),
    deleteKeyHash: v.nullable(v.string()),
  }),
  v.readonly(),
)

/**
 * Writes a comment as the next number of its thread. The number is counted in the INSERT
 * itself, one statement, so two comments never take the same one: the unique index on
 * (threadId, number) would refuse the second.
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ Comment : has
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *     int number "レス番号"
 *     string name "名前"
 *     string body "本文"
 *     boolean sage "sage"
 *     string deleteKeyHash "削除キーのハッシュ"
 *     datetime createdAt "書き込み日時"
 *   }
 * ```
 *
 * @param input.threadId - The thread written to
 * @param input.name - The name ('' for none)
 * @param input.body - The text
 * @param input.sage - Written with sage (stored as 1, or 0)
 * @param input.deleteKeyHash - The hash of the delete key, or null
 * @returns An Effect of the row written, or of undefined when the database returns none,
 *   failing with DatabaseError
 */
export function createCommentRow(input: v.InferOutput<typeof CreateCommentRowInput>) {
  return Effect.try({
    try: () => {
      const [comment] = sql(
        "INSERT INTO Comment (threadId, number, name, body, sage, deleteKeyHash, createdAt) VALUES (?, (SELECT coalesce(max(number), 0) + 1 FROM Comment WHERE threadId = ?), ?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now')) RETURNING id, number, name, body, sage, deleteKeyHash, deletedAt, createdAt",
        input.threadId,
        input.threadId,
        input.name,
        input.body,
        input.sage ? 1 : 0,
        input.deleteKeyHash,
      )
      return comment
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadCommentRowsByThreadInput = v.pipe(
  v.object({ threadId: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Reads every comment of a thread by number, the deleted ones included.
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ Comment : has
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *     int number "レス番号"
 *     string name "名前"
 *     string body "本文"
 *     boolean sage "sage"
 *     string deleteKeyHash "削除キーのハッシュ"
 *     datetime deletedAt "削除日時"
 *     datetime createdAt "書き込み日時"
 *   }
 * ```
 *
 * @param input.threadId - The id of the thread
 * @returns An Effect of the rows, failing with DatabaseError
 */
export function readCommentRowsByThread(input: v.InferOutput<typeof ReadCommentRowsByThreadInput>) {
  return Effect.try({
    try: () =>
      sql(
        'SELECT id, number, name, body, sage, deleteKeyHash, deletedAt, createdAt FROM Comment WHERE threadId = ? ORDER BY number',
        input.threadId,
      ),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadCommentRowInput = v.pipe(
  v.object({
    threadId: v.pipe(v.number(), v.brand('ThreadId')),
    commentId: v.pipe(v.number(), v.brand('CommentId')),
  }),
  v.readonly(),
)

/**
 * Reads a comment of a thread: a comment of another thread is not found.
 *
 * ```mermaid
 * erDiagram
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *     string deleteKeyHash "削除キーのハッシュ"
 *     datetime deletedAt "削除日時"
 *   }
 * ```
 *
 * @param input.threadId - The thread of the comment
 * @param input.commentId - The id of the comment
 * @returns An Effect of the row, or of undefined when the thread has no such comment, failing
 *   with DatabaseError
 */
export function readCommentRow(input: v.InferOutput<typeof ReadCommentRowInput>) {
  return Effect.try({
    try: () => {
      const [comment] = sql(
        'SELECT id, number, name, body, sage, deleteKeyHash, deletedAt, createdAt FROM Comment WHERE id = ? AND threadId = ?',
        input.commentId,
        input.threadId,
      )
      return comment
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const DeleteCommentRowInput = v.pipe(
  v.object({ id: v.pipe(v.number(), v.brand('CommentId')) }),
  v.readonly(),
)

/**
 * Deletes a comment: its text is erased and `deletedAt` set, while the row stays, so the
 * numbers after it do not move. A comment already deleted is left as it is.
 *
 * ```mermaid
 * erDiagram
 *   Comment {
 *     int id PK "レス ID"
 *     string body "本文"
 *     datetime deletedAt "削除日時"
 *   }
 * ```
 *
 * @param input.id - The id of the comment
 * @returns An Effect of the row as deleted, or of undefined when it was already deleted (or is
 *   not there), failing with DatabaseError
 */
export function deleteCommentRow(input: v.InferOutput<typeof DeleteCommentRowInput>) {
  return Effect.try({
    try: () => {
      const [comment] = sql(
        "UPDATE Comment SET body = '', deletedAt = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ? AND deletedAt IS NULL RETURNING id, number, name, body, sage, deleteKeyHash, deletedAt, createdAt",
        input.id,
      )
      return comment
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}
