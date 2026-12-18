import { Clock, Effect } from 'effect'
import * as v from 'valibot'

import * as ThreadDomain from '@/api/domain'
import { DatabaseError, NotFoundError, UnprocessableContentError } from '@/api/errors'
import * as CommentService from '@/api/services'
import * as DeleteKeyService from '@/api/services'
import * as ThreadService from '@/api/services'

const ReadThreadsInput = v.pipe(v.object({ tag: v.exactOptional(v.string()) }), v.readonly())

/**
 * Reads the threads of the list, the last brought up first, each with its 勢い measured now:
 * every thread, or with `tag` only the threads that have it.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readThreads
 *   participant S as ThreadService (SQLite)
 *   alt without a tag
 *     U->>S: readThreadSummaryRows
 *   else with a tag
 *     U->>S: readThreadSummaryRowsByTag
 *   end
 *   S-->>U: the thread rows
 *   U->>S: readThreadTagRows
 *   S-->>U: the tag rows of every thread
 *   Note over U,S: the database fails: DatabaseError
 *   Note over U: the time now, from the Clock of Effect
 *   Note over U: makeThreadSummaries
 * ```
 *
 * @param input.tag - Only the threads with this tag; every thread without it
 * @returns An Effect of `{ id, title, tags, commentCount, momentum, bumpedAt }[]`, failing with
 *   DatabaseError
 */
export function readThreads(input: v.InferOutput<typeof ReadThreadsInput>) {
  return Effect.gen(function* () {
    const threads =
      input.tag === undefined
        ? yield* ThreadService.readThreadSummaryRows()
        : yield* ThreadService.readThreadSummaryRowsByTag({ tag: input.tag })
    const tags = yield* ThreadService.readThreadTagRows()
    const now = yield* Clock.currentTimeMillis
    return ThreadDomain.makeThreadSummaries({ threads, tags, now })
  })
}

const ReadThreadInput = v.pipe(
  v.object({ id: v.pipe(v.number(), v.brand('ThreadId')) }),
  v.readonly(),
)

/**
 * Reads a thread with its tags and every comment, for its page. The three queries run one right
 * after the other: node:sqlite runs them synchronously, so nothing this server writes comes
 * between them.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as readThread
 *   participant S as ThreadService (SQLite)
 *   participant C as CommentService (SQLite)
 *   U->>S: readThreadRow
 *   alt no such thread
 *     S-->>U: undefined
 *     Note over U: fails with NotFoundError
 *   else
 *     S-->>U: the thread row
 *     U->>S: readTagRowsByThread
 *     S-->>U: its tag rows
 *     U->>C: readCommentRowsByThread
 *     C-->>U: its comment rows
 *     Note over U: makeThread
 *   end
 *   Note over U,C: the database fails: DatabaseError
 * ```
 *
 * @param input.id - The id of the thread
 * @returns An Effect of the Thread, failing with NotFoundError or DatabaseError
 */
export function readThread(input: v.InferOutput<typeof ReadThreadInput>) {
  return Effect.gen(function* () {
    const thread = yield* ThreadService.readThreadRow({ id: input.id })
    if (thread === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'スレッドが見つかりません' }))
    }
    const tags = yield* ThreadService.readTagRowsByThread({ threadId: input.id })
    const comments = yield* CommentService.readCommentRowsByThread({ threadId: input.id })
    return ThreadDomain.makeThread({ thread, tags, comments })
  })
}

const CreateThreadInput = v.pipe(
  v.object({
    title: v.string(),
    name: v.string(),
    body: v.string(),
    tags: v.pipe(v.array(v.string()), v.readonly()),
    deleteKey: v.exactOptional(v.string()),
  }),
  v.readonly(),
)

/**
 * Makes a thread: checks that no tag is typed twice, hashes the delete key when there is one,
 * and writes the thread, its tags and its first comment (number 1, as the next number of a
 * thread without comments). Each is written on its own: one that fails leaves what was written
 * before it.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as createThread
 *   participant K as DeleteKeyService
 *   participant S as ThreadService (SQLite)
 *   participant C as CommentService (SQLite)
 *   Note over U: findDuplicateTag
 *   alt a tag typed twice
 *     Note over U: fails with UnprocessableContentError
 *   else
 *     opt with a delete key
 *       U->>K: hashDeleteKey
 *       K-->>U: the hash (a PHC string)
 *     end
 *     U->>S: createThreadRow
 *     alt no row for the thread
 *       S-->>U: undefined
 *       Note over U: fails with DatabaseError
 *     else
 *       S-->>U: the thread row
 *       U->>S: createTagRows
 *       S-->>U: its tag rows
 *       U->>C: createCommentRow
 *       alt no row for the comment
 *         C-->>U: undefined
 *         Note over U: fails with DatabaseError
 *       else
 *         C-->>U: the comment row
 *         Note over U: makeThread
 *       end
 *     end
 *   end
 *   Note over U,C: the database fails: DatabaseError
 * ```
 *
 * @param input.title - The title of the thread
 * @param input.name - The name of the first comment ('' for none)
 * @param input.body - The text of the first comment
 * @param input.tags - The tags of the thread, in order
 * @param input.deleteKey - The key that deletes the first comment later; without it, it cannot
 *   be deleted
 * @returns An Effect of the Thread made, failing with UnprocessableContentError or DatabaseError
 */
export function createThread(input: v.InferOutput<typeof CreateThreadInput>) {
  return Effect.gen(function* () {
    const duplicate = ThreadDomain.findDuplicateTag({ tags: input.tags })
    if (duplicate !== undefined) {
      return yield* Effect.fail(
        new UnprocessableContentError({ message: `タグ「${duplicate}」が 2 つあります` }),
      )
    }
    const deleteKeyHash =
      input.deleteKey === undefined
        ? null
        : yield* DeleteKeyService.hashDeleteKey({ key: input.deleteKey })
    const thread = yield* ThreadService.createThreadRow({ title: input.title })
    if (thread === undefined) {
      return yield* Effect.fail(new DatabaseError({ cause: 'INSERT INTO Thread returned no row' }))
    }
    // The id the database gave the thread, branded as the handler brands the id of a path.
    const threadId = v.parse(v.pipe(v.number(), v.brand('ThreadId')), thread.id)
    const tags = yield* ThreadService.createTagRows({ threadId, tags: input.tags })
    const comment = yield* CommentService.createCommentRow({
      threadId,
      name: input.name,
      body: input.body,
      sage: false,
      deleteKeyHash,
    })
    if (comment === undefined) {
      return yield* Effect.fail(new DatabaseError({ cause: 'INSERT INTO Comment returned no row' }))
    }
    return ThreadDomain.makeThread({ thread, tags, comments: [comment] })
  })
}
