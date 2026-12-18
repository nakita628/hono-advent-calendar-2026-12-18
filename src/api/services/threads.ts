import { Effect } from 'effect'
import * as v from 'valibot'

import { DatabaseError } from '@/api/errors'
import { sql } from '@/api/infra'

/**
 * Reads every thread with the count of its comments, the last brought up first (`bumpedAt`,
 * then the newest).
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ Comment : has
 *   Thread {
 *     int id PK "スレッド ID"
 *     string title "タイトル"
 *     datetime createdAt "作成日時"
 *     datetime bumpedAt "最後に上がった日時"
 *   }
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *   }
 * ```
 *
 * @returns An Effect of the rows `{ id, title, createdAt, bumpedAt, commentCount }`, failing
 *   with DatabaseError
 */
export function readThreadSummaryRows() {
  return Effect.try({
    try: () =>
      sql(
        'SELECT t.id, t.title, t.createdAt, t.bumpedAt, count(c.id) AS commentCount FROM Thread t LEFT JOIN Comment c ON c.threadId = t.id GROUP BY t.id ORDER BY t.bumpedAt DESC, t.id DESC',
      ),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadThreadSummaryRowsByTagInput = v.pipe(v.object({ tag: v.string() }), v.readonly())

/**
 * Reads the threads that have a tag, as readThreadSummaryRows reads them all.
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ Comment : has
 *   Thread ||--o{ ThreadTag : has
 *   Thread {
 *     int id PK "スレッド ID"
 *     string title "タイトル"
 *     datetime createdAt "作成日時"
 *     datetime bumpedAt "最後に上がった日時"
 *   }
 *   Comment {
 *     int id PK "レス ID"
 *     int threadId FK "スレッド ID"
 *   }
 *   ThreadTag {
 *     int threadId FK "スレッド ID"
 *     string label "タグ"
 *   }
 * ```
 *
 * @param input.tag - The tag the threads have
 * @returns An Effect of the rows `{ id, title, createdAt, bumpedAt, commentCount }`, failing
 *   with DatabaseError
 */
export function readThreadSummaryRowsByTag(
  input: v.InferOutput<typeof ReadThreadSummaryRowsByTagInput>,
) {
  return Effect.try({
    try: () =>
      sql(
        'SELECT t.id, t.title, t.createdAt, t.bumpedAt, count(c.id) AS commentCount FROM Thread t LEFT JOIN Comment c ON c.threadId = t.id WHERE t.id IN (SELECT threadId FROM ThreadTag WHERE label = ?) GROUP BY t.id ORDER BY t.bumpedAt DESC, t.id DESC',
        input.tag,
      ),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

/**
 * Reads the tags of every thread, in the order they were given.
 *
 * ```mermaid
 * erDiagram
 *   ThreadTag {
 *     int id PK "ID"
 *     int threadId FK "スレッド ID"
 *     string label "タグ"
 *   }
 * ```
 *
 * @returns An Effect of the rows `{ threadId, label }`, failing with DatabaseError
 */
export function readThreadTagRows() {
  return Effect.try({
    try: () => sql('SELECT threadId, label FROM ThreadTag ORDER BY id'),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadThreadRowInput = v.pipe(
  v.object({ id: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Reads a thread.
 *
 * ```mermaid
 * erDiagram
 *   Thread {
 *     int id PK "スレッド ID"
 *     string title "タイトル"
 *   }
 * ```
 *
 * @param input.id - The id of the thread
 * @returns An Effect of the row `{ id, title }`, or of undefined when there is no such thread,
 *   failing with DatabaseError
 */
export function readThreadRow(input: v.InferOutput<typeof ReadThreadRowInput>) {
  return Effect.try({
    try: () => {
      const [thread] = sql('SELECT id, title FROM Thread WHERE id = ?', input.id)
      return thread
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const ReadTagRowsByThreadInput = v.pipe(
  v.object({ threadId: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Reads the tags of a thread, in the order they were given.
 *
 * ```mermaid
 * erDiagram
 *   ThreadTag {
 *     int id PK "ID"
 *     int threadId FK "スレッド ID"
 *     string label "タグ"
 *   }
 * ```
 *
 * @param input.threadId - The id of the thread
 * @returns An Effect of the rows `{ label }`, failing with DatabaseError
 */
export function readTagRowsByThread(input: v.InferOutput<typeof ReadTagRowsByThreadInput>) {
  return Effect.try({
    try: () => sql('SELECT label FROM ThreadTag WHERE threadId = ? ORDER BY id', input.threadId),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const CreateThreadRowInput = v.pipe(v.object({ title: v.string() }), v.readonly())

/**
 * Writes a thread. Its times are written to the millisecond, so that the list puts a thread
 * made or brought up in the same second where it belongs.
 *
 * ```mermaid
 * erDiagram
 *   Thread {
 *     int id PK "スレッド ID"
 *     string title "タイトル"
 *     datetime createdAt "作成日時"
 *     datetime bumpedAt "最後に上がった日時"
 *   }
 * ```
 *
 * @param input.title - The title of the thread
 * @returns An Effect of the row written `{ id, title }`, or of undefined when the database
 *   returns none, failing with DatabaseError
 */
export function createThreadRow(input: v.InferOutput<typeof CreateThreadRowInput>) {
  return Effect.try({
    try: () => {
      const [thread] = sql(
        "INSERT INTO Thread (title, createdAt, bumpedAt) VALUES (?, strftime('%Y-%m-%d %H:%M:%f', 'now'), strftime('%Y-%m-%d %H:%M:%f', 'now')) RETURNING id, title",
        input.title,
      )
      return thread
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const CreateTagRowsInput = v.pipe(
  v.object({
    threadId: v.pipe(v.number(), v.brand('ThreadId')),
    tags: v.pipe(v.array(v.string()), v.readonly()),
  }),
  v.readonly(),
)

/**
 * Writes the tags of a thread, one row each, in order. Each is written on its own: one that
 * fails leaves the ones before it.
 *
 * ```mermaid
 * erDiagram
 *   Thread ||--o{ ThreadTag : has
 *   ThreadTag {
 *     int id PK "ID"
 *     int threadId FK "スレッド ID"
 *     string label "タグ"
 *   }
 * ```
 *
 * @param input.threadId - The id of the thread
 * @param input.tags - The tags, each once, in order
 * @returns An Effect of the rows written `{ label }`, failing with DatabaseError
 */
export function createTagRows(input: v.InferOutput<typeof CreateTagRowsInput>) {
  return Effect.try({
    try: () =>
      input.tags.flatMap((label) =>
        sql(
          'INSERT INTO ThreadTag (threadId, label) VALUES (?, ?) RETURNING label',
          input.threadId,
          label,
        ),
      ),
    catch: (cause) => new DatabaseError({ cause }),
  })
}

const BumpThreadInput = v.pipe(
  v.object({ id: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Brings a thread up the list: its `bumpedAt` becomes now, to the millisecond.
 *
 * ```mermaid
 * erDiagram
 *   Thread {
 *     int id PK "スレッド ID"
 *     datetime bumpedAt "最後に上がった日時"
 *   }
 * ```
 *
 * @param input.id - The id of the thread
 * @returns An Effect of nothing, failing with DatabaseError
 */
export function bumpThread(input: v.InferOutput<typeof BumpThreadInput>) {
  return Effect.try({
    try: () => {
      sql(
        "UPDATE Thread SET bumpedAt = strftime('%Y-%m-%d %H:%M:%f', 'now') WHERE id = ?",
        input.id,
      )
    },
    catch: (cause) => new DatabaseError({ cause }),
  })
}
