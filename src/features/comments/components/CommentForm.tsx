import { Field, Form, reset, useForm } from '@formisch/honox'
import { Link } from 'hono-client-router'
import { toast } from 'hono-hot-toast'
import { DetailedError } from 'hono/client'
import { css } from 'hono/css'
import { mutate } from 'swr'
import * as v from 'valibot'

import { FieldError } from '@/components/ui/FieldError'
import { getThreadsKey, useGetThreadsId, usePostThreadsIdComments } from '@/hooks'

/**
 * What the form checks before it sends: the rules of NewComment in main.tsp, with its messages
 * (the API checks them again). The delete key may be left empty, which is no key. Each field
 * carries its label (v.title) and what main.tsp says of it (v.description), and the form an
 * example (v.examples), as the schemas of the API carry theirs.
 */
const NewCommentFormSchema = v.pipe(
  v.object({
    name: v.pipe(
      v.string(),
      v.trim(),
      v.maxCodePoints(30, '名前は 30 文字以内で入力してください'),
      v.title('名前'),
      v.description(
        'The name the comment is written under: up to 30 characters. Empty, it shows as 名無しさん.',
      ),
    ),
    body: v.pipe(
      v.string(),
      v.trim(),
      v.minCodePoints(1, '本文を入力してください'),
      v.maxCodePoints(2000, '本文は 2000 文字以内で入力してください'),
      v.title('本文'),
      v.description('The text of the comment: 1 to 2000 characters, without the spaces around it.'),
    ),
    sage: v.pipe(
      v.boolean(),
      v.title('sage'),
      v.description('Leaves the thread where it is in the list.'),
    ),
    deleteKey: v.pipe(
      v.union([
        v.literal(''),
        v.pipe(
          v.string(),
          v.minCodePoints(4, '削除キーは 4 文字以上で入力してください'),
          v.maxCodePoints(32, '削除キーは 32 文字以内で入力してください'),
        ),
      ]),
      v.title('削除キー'),
      v.description(
        'The key that deletes the comment later: 4 to 32 characters. Empty, there is no key, and the comment cannot be deleted.',
      ),
    ),
  }),
  v.title('書き込む'),
  v.description('A new comment: the body of POST /api/threads/{id}/comments.'),
  v.examples([{ name: '', body: '>>1 ありがとう', sage: false, deleteKey: 'hono' }]),
  v.readonly(),
)

/**
 * The form of a new comment, under the comments: a name, the text, sage, and a delete key. A
 * thread that has its 1,000 comments shows why there is no form. Once written, the form is
 * emptied and every key of the threads is read again: the thread shows the comment at once, and
 * a list of threads reads the new order when it shows again (SWR would keep a list read less than
 * two seconds before).
 */
export function CommentForm({ id }: { id: string }) {
  const { data } = useGetThreadsId({ param: { id } })
  const { trigger } = usePostThreadsIdComments()
  // sage is a checkbox: it starts unchecked.
  const form = useForm({ schema: NewCommentFormSchema, emptyInput: { boolean: false } })
  if (data === undefined) return null
  if (!data.writable) {
    return (
      <p
        class={css`
          margin: 0 0 1rem;
          padding: 1rem 1.25rem;
          background: var(--surface-1);
          border: 1px solid var(--border);
          border-radius: 8px;
          border-left: 4px solid var(--accent);
        `}
      >
        このスレッドは 1,000 レスに達したため、書き込めません。
        <Link to="/new">新しいスレッドを立てる</Link>
      </p>
    )
  }

  const submit = async (output: v.InferOutput<typeof NewCommentFormSchema>) => {
    const comment = await toast
      .promise(
        trigger({
          param: { id },
          json: {
            name: output.name,
            body: output.body,
            sage: output.sage,
            // An empty key is no key: the comment cannot be deleted.
            ...(output.deleteKey === '' ? {} : { deleteKey: output.deleteKey }),
          },
        }),
        {
          loading: '書き込んでいます…',
          success: (written) => `${written?.number ?? ''} 番に書き込みました`,
          error: (error) =>
            (error instanceof DetailedError && error.detail.data.message) || '書き込めませんでした',
        },
      )
      .catch(() => undefined)
    if (comment === undefined) return
    reset(form)
    await mutate((key) => Array.isArray(key) && key[0] === getThreadsKey()[0])
  }

  return (
    <Form
      of={form}
      onSubmit={submit}
      class={css`
        margin: 0 0 1rem;
        padding: 1rem 1.25rem;
        background: var(--surface-1);
        border: 1px solid var(--border);
        border-radius: 8px;
      `}
    >
      <h2>書き込む</h2>
      <Field of={form} path={['name']}>
        {(field) => (
          <>
            <label>
              <span>
                名前<small>（空なら「名無しさん」）</small>
              </span>
              <input
                {...field.props}
                type="text"
                value={field.input}
                maxlength={30}
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby="comment-name-error"
              />
            </label>
            <FieldError id="comment-name-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

      <Field of={form} path={['body']}>
        {(field) => (
          <>
            <label>
              <span>
                本文<small>（&gt;&gt;番号 で、そのレスへのリンクになります）</small>
              </span>
              <textarea
                {...field.props}
                value={field.input}
                maxlength={2000}
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby="comment-body-error"
              />
            </label>
            <FieldError id="comment-body-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

      <Field of={form} path={['deleteKey']}>
        {(field) => (
          <>
            <label>
              <span>
                削除キー<small>（任意、4〜32 文字）</small>
              </span>
              <input
                {...field.props}
                type="password"
                value={field.input}
                maxlength={32}
                autocomplete="new-password"
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby="comment-delete-key-error"
              />
            </label>
            <FieldError id="comment-delete-key-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

      <Field of={form} path={['sage']}>
        {(field) => (
          <label
            class={css`
              display: flex;
              gap: 0.5rem;
              align-items: center;
            `}
          >
            <input {...field.props} type="checkbox" checked={field.input} />
            sage（スレッドを一覧の上に上げない）
          </label>
        )}
      </Field>

      <div
        class={css`
          display: flex;
          flex-wrap: wrap;
          gap: 1rem;
          align-items: center;
          margin-top: 1.25rem;
        `}
      >
        <button type="submit" disabled={form.isSubmitting}>
          書き込む
        </button>
      </div>
    </Form>
  )
}
