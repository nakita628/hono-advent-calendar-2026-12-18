import { Effect } from 'effect'
import * as v from 'valibot'

import * as CommentDomain from '@/api/domain'
import * as ThreadDomain from '@/api/domain'
import {
  DatabaseError,
  ForbiddenError,
  NotFoundError,
  UnprocessableContentError,
} from '@/api/errors'
import * as CommentService from '@/api/services'
import * as DeleteKeyService from '@/api/services'
import * as ThreadService from '@/api/services'

const CreateCommentInput = v.pipe(
  v.object({
    threadId: v.pipe(v.number(), v.brand('ThreadId')),
    name: v.string(),
    body: v.string(),
    sage: v.boolean(),
    deleteKey: v.exactOptional(v.string()),
  }),
  v.readonly(),
)

/**
 * Writes a comment to a thread: checks that the thread still takes one, hashes the delete key
 * when there is one, writes the comment as the next number, and brings the thread up the list
 * unless the comment is written with sage.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as createComment
 *   participant C as CommentService (SQLite)
 *   participant K as DeleteKeyService
 *   participant T as ThreadService (SQLite)
 *   U->>C: readCommentCountRow
 *   alt no such thread
 *     C-->>U: undefined
 *     Note over U: fails with NotFoundError
 *   else
 *     C-->>U: { id, commentCount }
 *     Note over U: canComment
 *     alt the thread has its 1,000 comments
 *       Note over U: fails with UnprocessableContentError
 *     else
 *       opt with a delete key
 *         U->>K: hashDeleteKey
 *         K-->>U: the hash (a PHC string)
 *       end
 *       U->>C: createCommentRow
 *       alt no row for the comment
 *         C-->>U: undefined
 *         Note over U: fails with DatabaseError
 *       else
 *         C-->>U: the row, with its number
 *         opt without sage
 *           U->>T: bumpThread
 *         end
 *         Note over U: makeComment
 *       end
 *     end
 *   end
 * ```
 *
 * @param input.threadId - The thread written to
 * @param input.name - The name ('' for none)
 * @param input.body - The text
 * @param input.sage - Leaves the thread where it is in the list
 * @param input.deleteKey - The key that deletes the comment later; without it, it cannot be
 *   deleted
 * @returns An Effect of the Comment written, failing with NotFoundError,
 *   UnprocessableContentError or DatabaseError
 */
export function createComment(input: v.InferOutput<typeof CreateCommentInput>) {
  return Effect.gen(function* () {
    const count = yield* CommentService.readCommentCountRow({ threadId: input.threadId })
    if (count === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'スレッドが見つかりません' }))
    }
    if (!ThreadDomain.canComment({ commentCount: count.commentCount })) {
      return yield* Effect.fail(
        new UnprocessableContentError({
          message:
            'このスレッドは 1,000 レスに達したため、書き込めません。新しいスレッドを立ててください',
        }),
      )
    }
    const deleteKeyHash =
      input.deleteKey === undefined
        ? null
        : yield* DeleteKeyService.hashDeleteKey({ key: input.deleteKey })
    const comment = yield* CommentService.createCommentRow({
      threadId: input.threadId,
      name: input.name,
      body: input.body,
      sage: input.sage,
      deleteKeyHash,
    })
    if (comment === undefined) {
      return yield* Effect.fail(new DatabaseError({ cause: 'INSERT INTO Comment returned no row' }))
    }
    if (!input.sage) yield* ThreadService.bumpThread({ id: input.threadId })
    return CommentDomain.makeComment({ comment })
  })
}

const DeleteCommentInput = v.pipe(
  v.object({
    threadId: v.pipe(v.number(), v.brand('ThreadId')),
    commentId: v.pipe(v.number(), v.brand('CommentId')),
    deleteKey: v.string(),
  }),
  v.readonly(),
)

/**
 * Deletes a comment with its delete key: the key must be the one it was written with. A comment
 * written without a key cannot be deleted, and a deleted comment is gone.
 *
 * ```mermaid
 * sequenceDiagram
 *   participant U as deleteComment
 *   participant C as CommentService (SQLite)
 *   participant K as DeleteKeyService
 *   U->>C: readCommentRow
 *   alt no such comment in the thread, or deleted
 *     C-->>U: undefined, or a row with deletedAt
 *     Note over U: fails with NotFoundError
 *   else written without a delete key
 *     C-->>U: a row without deleteKeyHash
 *     Note over U: fails with ForbiddenError
 *   else
 *     C-->>U: the row
 *     U->>K: verifyDeleteKey
 *     alt another key
 *       K-->>U: false
 *       Note over U: fails with ForbiddenError
 *     else
 *       K-->>U: true
 *       U->>C: deleteCommentRow
 *       alt deleted meanwhile
 *         C-->>U: undefined
 *         Note over U: fails with NotFoundError
 *       else
 *         C-->>U: the row as deleted
 *         Note over U: makeComment
 *       end
 *     end
 *   end
 * ```
 *
 * @param input.threadId - The thread of the comment
 * @param input.commentId - The comment to delete
 * @param input.deleteKey - The delete key typed
 * @returns An Effect of the Comment as it shows once deleted, failing with NotFoundError,
 *   ForbiddenError or DatabaseError
 */
export function deleteComment(input: v.InferOutput<typeof DeleteCommentInput>) {
  return Effect.gen(function* () {
    const comment = yield* CommentService.readCommentRow({
      threadId: input.threadId,
      commentId: input.commentId,
    })
    if (comment === undefined || comment.deletedAt !== null) {
      return yield* Effect.fail(new NotFoundError({ message: 'レスが見つかりません' }))
    }
    if (comment.deleteKeyHash === null) {
      return yield* Effect.fail(
        new ForbiddenError({ message: 'このレスは削除キーなしで書き込まれたため、削除できません' }),
      )
    }
    const matches = yield* DeleteKeyService.verifyDeleteKey({
      key: input.deleteKey,
      hash: comment.deleteKeyHash,
    })
    if (!matches) {
      return yield* Effect.fail(new ForbiddenError({ message: '削除キーが違います' }))
    }
    const deleted = yield* CommentService.deleteCommentRow({ id: input.commentId })
    if (deleted === undefined) {
      return yield* Effect.fail(new NotFoundError({ message: 'レスが見つかりません' }))
    }
    return CommentDomain.makeComment({ comment: deleted })
  })
}
