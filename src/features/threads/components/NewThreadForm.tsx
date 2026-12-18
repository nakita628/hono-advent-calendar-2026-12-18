import { Field, FieldArray, Form, insert, remove, useForm } from '@formisch/honox'
import { Link, useNavigate } from 'hono-client-router'
import { toast } from 'hono-hot-toast'
import { DetailedError } from 'hono/client'
import { css } from 'hono/css'
import { mutate } from 'swr'
import * as v from 'valibot'

import { FieldError } from '@/components/ui/FieldError'
import { getThreadsKey, usePostThreads } from '@/hooks'

/** The most tags a thread has: the maxItems of NewThread.tags in main.tsp. */
const MAX_TAGS = 5

/**
 * What the form checks before it sends: the rules of NewThread in main.tsp, with its messages
 * (the API checks them again), and what only the form has. The delete key may be left empty,
 * which is no key, and it is typed twice. The check of the two keys runs even while another field
 * is wrong (partialCheck), and its message goes under the second key (forward). Each field
 * carries its label (v.title) and what main.tsp says of it (v.description), and the form an
 * example (v.examples), as the schemas of the API carry theirs.
 */
const NewThreadFormSchema = v.pipe(
  v.object({
    title: v.pipe(
      v.string(),
      v.trim(),
      v.minCodePoints(1, 'タイトルを入力してください'),
      v.maxCodePoints(100, 'タイトルは 100 文字以内で入力してください'),
      v.title('タイトル'),
      v.description('What the thread is about: 1 to 100 characters, without the spaces around it.'),
    ),
    name: v.pipe(
      v.string(),
      v.trim(),
      v.maxCodePoints(30, '名前は 30 文字以内で入力してください'),
      v.title('名前'),
      v.description(
        'The name the first comment is written under: up to 30 characters. Empty, it shows as 名無しさん.',
      ),
    ),
    body: v.pipe(
      v.string(),
      v.trim(),
      v.minCodePoints(1, '本文を入力してください'),
      v.maxCodePoints(2000, '本文は 2000 文字以内で入力してください'),
      v.title('本文'),
      v.description(
        'The text of the first comment: 1 to 2000 characters, without the spaces around it.',
      ),
    ),
    tags: v.pipe(
      v.array(
        v.pipe(
          v.string(),
          v.trim(),
          v.minCodePoints(1, 'タグを入力するか、欄を削除してください'),
          v.maxCodePoints(20, 'タグは 20 文字以内で入力してください'),
          v.description('A tag: 1 to 20 characters, without the spaces around it. Typed freely.'),
        ),
      ),
      v.maxLength(MAX_TAGS, `タグは ${MAX_TAGS} つまでです`),
      v.title('タグ'),
      v.description(`Up to ${MAX_TAGS} tags; none is fine.`),
      v.readonly(),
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
        'The key that deletes the first comment later: 4 to 32 characters. Empty, there is no key, and the comment cannot be deleted.',
      ),
    ),
    deleteKeyConfirm: v.pipe(
      v.string(),
      v.title('削除キー（確認）'),
      v.description('The delete key typed again, to catch a typo. It is not sent.'),
    ),
  }),
  v.forward(
    v.partialCheck(
      [['deleteKey'], ['deleteKeyConfirm']],
      (input) => input.deleteKey === input.deleteKeyConfirm,
      '削除キーが一致しません',
    ),
    ['deleteKeyConfirm'],
  ),
  v.title('スレッドを立てる'),
  v.description(
    'A new thread with its first comment: the body of POST /api/threads, and the delete key typed again.',
  ),
  v.examples([
    {
      title: 'Hono のスレ',
      name: '',
      body: 'はじめまして',
      tags: ['hono', 'jsx'],
      deleteKey: 'hono',
      deleteKeyConfirm: 'hono',
    },
  ]),
  v.readonly(),
)

/**
 * The form of a new thread: a title, a name, the first comment, up to five tags (fields added
 * and removed), and a delete key typed twice. Each field shows its own message; what the API
 * refuses (a tag typed twice is a 422 of the domain) comes back as a toast.
 */
export function NewThreadForm() {
  const navigate = useNavigate()
  const { trigger } = usePostThreads()
  const form = useForm({ schema: NewThreadFormSchema })

  const submit = async (output: v.InferOutput<typeof NewThreadFormSchema>) => {
    const thread = await toast
      .promise(
        trigger({
          json: {
            title: output.title,
            name: output.name,
            body: output.body,
            tags: [...output.tags],
            // An empty key is no key: the comment cannot be deleted.
            ...(output.deleteKey === '' ? {} : { deleteKey: output.deleteKey }),
          },
        }),
        {
          loading: 'スレッドを立てています…',
          success: 'スレッドを立てました',
          // The message of the API's failure, `{ message }`, or what was being done.
          error: (error) =>
            (error instanceof DetailedError && error.detail.data.message) ||
            'スレッドを立てられませんでした',
        },
      )
      // The toast says why; the form keeps what was typed.
      .catch(() => undefined)
    if (thread === undefined) return
    // The lists of threads read the new one when they show again.
    await mutate((key) => Array.isArray(key) && key[0] === getThreadsKey()[0])
    await navigate({ to: '/threads/:id', params: { id: String(thread.id) } })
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
      <Field of={form} path={['title']}>
        {(field) => (
          <>
            <label>
              <span>タイトル</span>
              <input
                {...field.props}
                type="text"
                value={field.input}
                maxlength={100}
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby="title-error"
              />
            </label>
            <FieldError id="title-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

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
                aria-describedby="name-error"
              />
            </label>
            <FieldError id="name-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

      <Field of={form} path={['body']}>
        {(field) => (
          <>
            <label>
              <span>本文</span>
              <textarea
                {...field.props}
                value={field.input}
                maxlength={2000}
                aria-invalid={field.errors === null ? 'false' : 'true'}
                aria-describedby="body-error"
              />
            </label>
            <FieldError id="body-error" message={field.errors?.[0]} />
          </>
        )}
      </Field>

      <FieldArray of={form} path={['tags']}>
        {(tags) => (
          <fieldset>
            <legend>
              タグ<small>（{MAX_TAGS} つまで）</small>
            </legend>
            {tags.items.map((item, index) => (
              <Field key={item} of={form} path={['tags', index]}>
                {(field) => (
                  <div
                    class={css`
                      display: flex;
                      flex-wrap: wrap;
                      gap: 0.5rem;
                      align-items: center;
                      margin: 0 0 0.5rem;
                      & input {
                        flex: 1 1 8rem;
                        width: auto;
                        min-width: 0;
                      }
                    `}
                  >
                    <input
                      {...field.props}
                      type="text"
                      value={field.input}
                      maxlength={20}
                      aria-label={`タグ ${index + 1}`}
                      aria-invalid={field.errors === null ? 'false' : 'true'}
                      aria-describedby={`tag-${item}-error`}
                    />
                    <button
                      type="button"
                      class={css`
                        color: var(--text-primary);
                        background: transparent;
                        border: 1px solid var(--axis);
                      `}
                      onClick={() => remove(form, { path: ['tags'], at: index })}
                    >
                      削除
                    </button>
                    <FieldError id={`tag-${item}-error`} message={field.errors?.[0]} />
                  </div>
                )}
              </Field>
            ))}
            <button
              type="button"
              class={css`
                color: var(--text-primary);
                background: transparent;
                border: 1px solid var(--axis);
              `}
              disabled={tags.items.length >= MAX_TAGS}
              onClick={() => insert(form, { path: ['tags'], initialInput: '' })}
            >
              タグを追加
            </button>
            <FieldError id="tags-error" message={tags.errors?.[0]} />
          </fieldset>
        )}
      </FieldArray>

      <fieldset>
        <legend>
          削除キー<small>（任意。入れると、あとでこの書き込みを削除できます）</small>
        </legend>
        <Field of={form} path={['deleteKey']}>
          {(field) => (
            <>
              <label>
                <span>削除キー（4〜32 文字）</span>
                <input
                  {...field.props}
                  type="password"
                  value={field.input}
                  maxlength={32}
                  autocomplete="new-password"
                  aria-invalid={field.errors === null ? 'false' : 'true'}
                  aria-describedby="delete-key-error"
                />
              </label>
              <FieldError id="delete-key-error" message={field.errors?.[0]} />
            </>
          )}
        </Field>
        <Field of={form} path={['deleteKeyConfirm']}>
          {(field) => (
            <>
              <label>
                <span>削除キー（確認）</span>
                <input
                  {...field.props}
                  type="password"
                  value={field.input}
                  maxlength={32}
                  autocomplete="new-password"
                  aria-invalid={field.errors === null ? 'false' : 'true'}
                  aria-describedby="delete-key-confirm-error"
                />
              </label>
              <FieldError id="delete-key-confirm-error" message={field.errors?.[0]} />
            </>
          )}
        </Field>
      </fieldset>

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
          スレッドを立てる
        </button>
        <Link to="/">キャンセル</Link>
      </div>
    </Form>
  )
}
