import { Field, Form, useForm } from '@formisch/honox'
import { toast } from 'hono-hot-toast'
import { DetailedError } from 'hono/client'
import { css } from 'hono/css'
import * as v from 'valibot'

import { FieldError } from '@/components/ui/FieldError'
import { useDeleteThreadsIdCommentsCommentId, useGetThreadsId } from '@/hooks'

/**
 * What the form checks before it sends: the delete key, by the rules of main.tsp. The key carries
 * its label (v.title) and what main.tsp says of it (v.description), and the form an example
 * (v.examples), as the schemas of the API carry theirs.
 */
const CommentDeletionFormSchema = v.pipe(
  v.object({
    deleteKey: v.pipe(
      v.string(),
      v.minCodePoints(4, '削除キーは 4 文字以上で入力してください'),
      v.maxCodePoints(32, '削除キーは 32 文字以内で入力してください'),
      v.title('削除キー'),
      v.description(
        'The key the comment was written with: 4 to 32 characters. It is sent as the delete-key header.',
      ),
    ),
  }),
  v.title('レスを削除する'),
  v.description(
    'What deletes a comment: DELETE /api/threads/{id}/comments/{commentId}, with its key.',
  ),
  v.examples([{ deleteKey: 'hono' }]),
  v.readonly(),
)

type Props = {
  /** The thread of the comment, as in the URL. */
  readonly threadId: string
  readonly commentId: number
  /** Closes the form: after the comment is deleted, or when the user gives up. */
  readonly onClose: () => void
}

/**
 * The form that deletes a comment with its delete key, under the comment. A key that does not
 * match is a 403 of the API, which comes back as a toast; the thread is read again once the
 * comment is deleted.
 */
export function DeleteCommentForm({ threadId, commentId, onClose }: Props) {
  const { mutate } = useGetThreadsId({ param: { id: threadId } })
  const { trigger } = useDeleteThreadsIdCommentsCommentId()
  const form = useForm({ schema: CommentDeletionFormSchema })
  const errorId = `delete-key-${commentId}-error`

  const submit = async (output: v.InferOutput<typeof CommentDeletionFormSchema>) => {
    const deleted = await toast
      .promise(
        trigger({
          param: { id: threadId, commentId: String(commentId) },
          header: { 'delete-key': output.deleteKey },
        }),
        {
          loading: '削除しています…',
          success: 'レスを削除しました',
          error: (error) =>
            (error instanceof DetailedError && error.detail.data.message) ||
            'レスを削除できませんでした',
        },
      )
      .catch(() => undefined)
    if (deleted === undefined) return
    await mutate()
    onClose()
  }

  return (
    <Form
      of={form}
      onSubmit={submit}
      class={css`
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
        margin: 0.5rem 0;
        & label {
          display: flex;
          flex: 1 1 14rem;
          gap: 0.5rem;
          align-items: center;
          margin: 0;
        }
        & input {
          flex: 1 1 8rem;
          width: auto;
          min-width: 0;
        }
      `}
    >
      {/* The message of the key goes last, under the buttons: the field is the whole row. */}
      <Field of={form} path={['deleteKey']}>
        {(field) => (
          <>
            <label>
              削除キー
              <input
                {...field.props}
                type="password"
                value={field.input}
                maxlength={32}
                autocomplete="current-password"
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby={errorId}
              />
            </label>
            <button type="submit" disabled={form.isSubmitting}>
              削除する
            </button>
            <button
              type="button"
              class={css`
                color: var(--text-primary);
                background: transparent;
                border: 1px solid var(--axis);
              `}
              onClick={onClose}
            >
              やめる
            </button>
            <FieldError id={errorId} message={field.errors?.[0]} />
          </>
        )}
      </Field>
    </Form>
  )
}
