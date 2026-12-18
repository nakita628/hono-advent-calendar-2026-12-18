import { Effect, Match } from 'effect'
import { defineHandler } from 'hono/handler'
import * as v from 'valibot'

import {
  TagLabelSchema,
  ThreadSummarySchema,
  CommentSchema,
  ThreadSchema,
  DeleteKeySchema,
  NewThreadSchema,
  NewCommentSchema,
} from '@/api/components'
import * as CommentUseCase from '@/api/usecases'
import * as ThreadUseCase from '@/api/usecases'

/**
 * GET /api/threads: the threads of the list, the last brought up first; with `?tag=`, only the
 * threads that have the tag.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as getThreadsHandler
 *   participant U as ThreadUseCase
 *   C->>H: GET /api/threads?tag=
 *   Note over C,H: a tag that does not validate is a 400 with the message of main.tsp
 *   H->>U: readThreads
 *   alt DatabaseError
 *     U-->>H: DatabaseError
 *     H-->>C: 503 { message } (the cause is logged)
 *   else
 *     U-->>H: ThreadSummary[]
 *     H-->>C: 200 ThreadSummary[]
 *   end
 * ```
 */
export const getThreadsHandler = defineHandler({
  query: v.object({ tag: v.exactOptional(TagLabelSchema) }),
  response: v.array(ThreadSummarySchema),
})(async (_c, { query }) =>
  Effect.runPromise(
    Effect.matchEffect(ThreadUseCase.readThreads(query), {
      onSuccess: (data) => Effect.succeed(data),
      onFailure: (error) =>
        Match.value(error).pipe(
          Match.tag('DatabaseError', (failure) =>
            Effect.as(
              Effect.logError('database error', failure.cause),
              Response.json(
                { message: '一時的に利用できません。時間をおいてもう一度お試しください' },
                { status: 503 },
              ),
            ),
          ),
          Match.exhaustive,
        ),
    }),
  ),
)

/**
 * POST /api/threads: makes a thread with its tags and its first comment.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as postThreadsHandler
 *   participant U as ThreadUseCase
 *   C->>H: POST /api/threads (NewThread)
 *   Note over C,H: a body that does not validate is a 400 with the message of main.tsp
 *   H->>U: createThread
 *   alt UnprocessableContentError
 *     U-->>H: UnprocessableContentError (a tag typed twice)
 *     H-->>C: 422 { message }
 *   else DatabaseError
 *     U-->>H: DatabaseError
 *     H-->>C: 503 { message } (the cause is logged)
 *   else
 *     U-->>H: Thread
 *     H-->>C: 201 Thread
 *   end
 * ```
 */
export const postThreadsHandler = defineHandler({ json: NewThreadSchema, response: ThreadSchema })(
  async (c, { json }) =>
    Effect.runPromise(
      Effect.matchEffect(ThreadUseCase.createThread(json), {
        onSuccess: (data) =>
          Effect.sync(() => {
            c.status(201)
            return data
          }),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('UnprocessableContentError', (failure) =>
              Effect.succeed(Response.json({ message: failure.message }, { status: 422 })),
            ),
            Match.tag('DatabaseError', (failure) =>
              Effect.as(
                Effect.logError('database error', failure.cause),
                Response.json(
                  { message: '一時的に利用できません。時間をおいてもう一度お試しください' },
                  { status: 503 },
                ),
              ),
            ),
            Match.exhaustive,
          ),
      }),
    ),
)

/**
 * GET /api/threads/:id: a thread with its tags and every comment, for its page.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as getThreadsIdHandler
 *   participant U as ThreadUseCase
 *   C->>H: GET /api/threads/:id
 *   Note over C,H: an id that is not an integer is a 400
 *   H->>U: readThread
 *   alt NotFoundError
 *     U-->>H: NotFoundError
 *     H-->>C: 404 { message }
 *   else DatabaseError
 *     U-->>H: DatabaseError
 *     H-->>C: 503 { message } (the cause is logged)
 *   else
 *     U-->>H: Thread
 *     H-->>C: 200 Thread
 *   end
 * ```
 */
export const getThreadsIdHandler = defineHandler({
  param: v.object({
    id: v.pipe(
      v.pipe(
        v.string(),
        v.regex(/^-?(?:0|[1-9]\d*)$/, 'スレッド ID は整数で指定してください'),
        v.metadata({
          type: 'integer',
          format: 'int32',
          minimum: -2147483648,
          maximum: 2147483647,
          description: 'The id of a thread.',
        }),
        v.transform((input) => globalThis.Number(input)),
        v.number('スレッド ID は整数で指定してください'),
        v.safeInteger('スレッド ID は整数で指定してください'),
        v.minValue(-2147483648),
        v.maxValue(2147483647),
      ),
      v.description('The id of a thread.'),
      v.brand('ThreadId'),
    ),
  }),
  response: ThreadSchema,
})(async (_c, { param }) =>
  Effect.runPromise(
    Effect.matchEffect(ThreadUseCase.readThread({ id: param.id }), {
      onSuccess: (data) => Effect.succeed(data),
      onFailure: (error) =>
        Match.value(error).pipe(
          Match.tag('NotFoundError', (failure) =>
            Effect.succeed(Response.json({ message: failure.message }, { status: 404 })),
          ),
          Match.tag('DatabaseError', (failure) =>
            Effect.as(
              Effect.logError('database error', failure.cause),
              Response.json(
                { message: '一時的に利用できません。時間をおいてもう一度お試しください' },
                { status: 503 },
              ),
            ),
          ),
          Match.exhaustive,
        ),
    }),
  ),
)

/**
 * POST /api/threads/:id/comments: writes a comment to a thread.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as postThreadsIdCommentsHandler
 *   participant U as CommentUseCase
 *   C->>H: POST /api/threads/:id/comments (NewComment)
 *   Note over C,H: an id or a body that does not validate is a 400
 *   H->>U: createComment
 *   alt NotFoundError
 *     U-->>H: NotFoundError
 *     H-->>C: 404 { message }
 *   else UnprocessableContentError
 *     U-->>H: UnprocessableContentError (the thread has its 1,000 comments)
 *     H-->>C: 422 { message }
 *   else DatabaseError
 *     U-->>H: DatabaseError
 *     H-->>C: 503 { message } (the cause is logged)
 *   else
 *     U-->>H: Comment
 *     H-->>C: 201 Comment
 *   end
 * ```
 */
export const postThreadsIdCommentsHandler = defineHandler({
  param: v.object({
    id: v.pipe(
      v.pipe(
        v.string(),
        v.regex(/^-?(?:0|[1-9]\d*)$/, 'スレッド ID は整数で指定してください'),
        v.metadata({
          type: 'integer',
          format: 'int32',
          minimum: -2147483648,
          maximum: 2147483647,
          description: 'The id of a thread.',
        }),
        v.transform((input) => globalThis.Number(input)),
        v.number('スレッド ID は整数で指定してください'),
        v.safeInteger('スレッド ID は整数で指定してください'),
        v.minValue(-2147483648),
        v.maxValue(2147483647),
      ),
      v.description('The id of a thread.'),
      v.brand('ThreadId'),
    ),
  }),
  json: NewCommentSchema,
  response: CommentSchema,
})(async (c, { param, json }) =>
  Effect.runPromise(
    Effect.matchEffect(CommentUseCase.createComment({ ...json, threadId: param.id }), {
      onSuccess: (data) =>
        Effect.sync(() => {
          c.status(201)
          return data
        }),
      onFailure: (error) =>
        Match.value(error).pipe(
          Match.tag('NotFoundError', (failure) =>
            Effect.succeed(Response.json({ message: failure.message }, { status: 404 })),
          ),
          Match.tag('UnprocessableContentError', (failure) =>
            Effect.succeed(Response.json({ message: failure.message }, { status: 422 })),
          ),
          Match.tag('DatabaseError', (failure) =>
            Effect.as(
              Effect.logError('database error', failure.cause),
              Response.json(
                { message: '一時的に利用できません。時間をおいてもう一度お試しください' },
                { status: 503 },
              ),
            ),
          ),
          Match.exhaustive,
        ),
    }),
  ),
)

/**
 * DELETE /api/threads/:id/comments/:commentId: deletes a comment with its delete key, and
 * answers it as it shows once deleted.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant C as Client
 *   participant H as deleteThreadsIdCommentsCommentIdHandler
 *   participant U as CommentUseCase
 *   C->>H: DELETE /api/threads/:id/comments/:commentId (delete-key header)
 *   Note over C,H: an id or a delete key that does not validate is a 400
 *   H->>U: deleteComment
 *   alt NotFoundError
 *     U-->>H: NotFoundError
 *     H-->>C: 404 { message }
 *   else ForbiddenError
 *     U-->>H: ForbiddenError (another key, or none to match)
 *     H-->>C: 403 { message }
 *   else DatabaseError
 *     U-->>H: DatabaseError
 *     H-->>C: 503 { message } (the cause is logged)
 *   else
 *     U-->>H: Comment
 *     H-->>C: 200 Comment
 *   end
 * ```
 */
export const deleteThreadsIdCommentsCommentIdHandler = defineHandler({
  param: v.object({
    id: v.pipe(
      v.pipe(
        v.string(),
        v.regex(/^-?(?:0|[1-9]\d*)$/, 'スレッド ID は整数で指定してください'),
        v.metadata({
          type: 'integer',
          format: 'int32',
          minimum: -2147483648,
          maximum: 2147483647,
          description: 'The id of a thread.',
        }),
        v.transform((input) => globalThis.Number(input)),
        v.number('スレッド ID は整数で指定してください'),
        v.safeInteger('スレッド ID は整数で指定してください'),
        v.minValue(-2147483648),
        v.maxValue(2147483647),
      ),
      v.description('The id of a thread.'),
      v.brand('ThreadId'),
    ),
    commentId: v.pipe(
      v.pipe(
        v.string(),
        v.regex(/^-?(?:0|[1-9]\d*)$/, 'レス ID は整数で指定してください'),
        v.metadata({
          type: 'integer',
          format: 'int32',
          minimum: -2147483648,
          maximum: 2147483647,
          description: 'The id of a comment.',
        }),
        v.transform((input) => globalThis.Number(input)),
        v.number('レス ID は整数で指定してください'),
        v.safeInteger('レス ID は整数で指定してください'),
        v.minValue(-2147483648),
        v.maxValue(2147483647),
      ),
      v.description('The id of a comment.'),
      v.brand('CommentId'),
    ),
  }),
  header: v.object({ 'delete-key': DeleteKeySchema }, (issue) => {
    if (issue.expected === '"delete-key"') return '削除キーを入力してください'
    const message =
      v.getSpecificMessage(v.object, issue.lang) ??
      v.getSchemaMessage(issue.lang) ??
      v.getGlobalMessage(issue.lang)
    return message === undefined
      ? issue.message
      : typeof message === 'function'
        ? message(issue)
        : message
  }),
  response: CommentSchema,
})(async (_c, { param, header }) =>
  Effect.runPromise(
    Effect.matchEffect(
      CommentUseCase.deleteComment({
        threadId: param.id,
        commentId: param.commentId,
        deleteKey: header['delete-key'],
      }),
      {
        onSuccess: (data) => Effect.succeed(data),
        onFailure: (error) =>
          Match.value(error).pipe(
            Match.tag('NotFoundError', (failure) =>
              Effect.succeed(Response.json({ message: failure.message }, { status: 404 })),
            ),
            Match.tag('ForbiddenError', (failure) =>
              Effect.succeed(Response.json({ message: failure.message }, { status: 403 })),
            ),
            Match.tag('DatabaseError', (failure) =>
              Effect.as(
                Effect.logError('database error', failure.cause),
                Response.json(
                  { message: '一時的に利用できません。時間をおいてもう一度お試しください' },
                  { status: 503 },
                ),
              ),
            ),
            Match.exhaustive,
          ),
      },
    ),
  ),
)
