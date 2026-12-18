import { Data } from 'effect'

/**
 * The failures that travel in the error channel of an Effect.
 *
 * Services and usecases fail with these, and a handler maps each to an HTTP status with
 * `Match.tag`, ending with `Match.exhaustive`: a failure added here and not handled there is a
 * type error. The handler writes the answer inline with `Response.json()`: where a response
 * schema validates the success, defineHandler refuses `c.json()` in its types.
 *
 * Which failures get a name:
 * - **Expected failures**, which happen even when the code is right, are named here: the
 *   database failing (made by a service, in the `catch` of `Effect.try`, or by a usecase when an
 *   INSERT returns no row), and a thread or a comment that is not there, a delete key that does
 *   not match, or a rule of the board that the request breaks (made by a usecase).
 * - **A request that does not validate** never reaches a usecase: defineHandler answers 400.
 * - **Unexpected failures**, bugs, get no name: they are defects, which Hono's default error
 *   handler logs and answers 500.
 *
 * ```mermaid
 * flowchart LR
 *   S[service] -->|DatabaseError| U[usecase]
 *   U -->|ForbiddenError / NotFoundError / UnprocessableContentError / DatabaseError| H[handler]
 *   H -->|Match.tag| R["403 / 404 / 422 / 503"]
 * ```
 */

/**
 * The delete key does not match the comment, or the comment has none. A usecase makes it after
 * DeleteKeyService compares the keys. The handler answers 403 Forbidden with the message.
 */
export class ForbiddenError extends Data.TaggedError('ForbiddenError')<{
  /** Why the comment cannot be deleted, shown to the client. */
  readonly message: string
}> {}

/**
 * The thread or the comment of the request does not exist (a deleted comment counts as gone). A
 * usecase makes it when a service reads no row. The handler answers 404 Not Found with the
 * message.
 */
export class NotFoundError extends Data.TaggedError('NotFoundError')<{
  /** What was not found, shown to the client. */
  readonly message: string
}> {}

/**
 * The request validates (the handler's schema checked it) but breaks a rule of the board: a
 * thread that has its 1,000 comments, or a tag typed twice. A usecase makes it from a decision of
 * the domain. The handler answers 422 Unprocessable Content with the message.
 */
export class UnprocessableContentError extends Data.TaggedError('UnprocessableContentError')<{
  /** Which rule the request breaks, shown to the client. */
  readonly message: string
}> {}

/**
 * A query failed (the database is locked by another writer, the disk is full, ...). A service
 * makes it in the `catch` of `Effect.try`, and a usecase when an INSERT returns no row. The
 * handler logs the cause and answers 503 Service Unavailable, without the cause.
 */
export class DatabaseError extends Data.TaggedError('DatabaseError')<{
  /** What node:sqlite threw, or what went wrong. */
  readonly cause: unknown
}> {}
