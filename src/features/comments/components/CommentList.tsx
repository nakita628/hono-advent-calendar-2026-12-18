import { css, cx } from 'hono/css'
import { useState } from 'hono/jsx/dom'

import { DateTime } from '@/components/ui/DateTime'
import { useGetThreadsId } from '@/hooks'

import { DeleteCommentForm } from './DeleteCommentForm'

/**
 * A comment cut into its text and its anchors, in order: `>>3` points at comment 3 of the
 * thread, as on the boards of old. A number past 1,000 (the most a thread has) is text. `at` is
 * where a piece starts in the text, which tells two pieces apart (the key of its element).
 */
function splitAnchors(text: string) {
  const parts = text.split(/(>>\d{1,4})/u)
  return parts.flatMap((part, index) => {
    if (part === '') return []
    const at = parts.slice(0, index).join('').length
    const number = Number(/^>>(\d{1,4})$/u.exec(part)?.[1])
    return [
      Number.isInteger(number) && number >= 1 && number <= 1000
        ? ({ at, anchor: number } as const)
        : ({ at, text: part } as const),
    ]
  })
}

/**
 * Goes to the comment a `>>n` link points at: scrolls to it and moves the focus to it, so a
 * screen reader reads it. The URL keeps its hash as it is: hono-client-router 0.1.0 loads the
 * page again on any change of the history, a hash too, which would empty the form being written.
 * A click with a modifier key (a new tab, a new window) is left to the browser.
 */
function goToComment(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  if (!(event.currentTarget instanceof HTMLAnchorElement)) return
  event.preventDefault()
  const target = document.getElementById(event.currentTarget.hash.slice(1))
  target?.scrollIntoView()
  target?.focus({ preventScroll: true })
}

/**
 * The comments of a thread, by number: each with its name, its time and its text, where `>>n`
 * links to comment n of the page (`#c-n`, which also works as a URL of its own). A comment with
 * a delete key has a button that opens the form to delete it; one form is open at a time. SWR
 * polls the thread, so the comments of others come in while the page is open.
 */
export function CommentList({ id }: { id: string }) {
  // Read again every 3 seconds: a comment written elsewhere shows within this time.
  const { data } = useGetThreadsId({ param: { id } }, { swr: { refreshInterval: 3000 } })
  // The comment whose delete form is open.
  const [deleting, setDeleting] = useState<number>()
  // ThreadHeader says when the thread is loading or is not there.
  if (data === undefined) return null
  return (
    <ol
      class={css`
        margin: 0 0 1.5rem;
        padding: 0;
        list-style: none;
      `}
    >
      {data.comments.map((comment) => (
        <li key={comment.id}>
          <article
            id={`c-${comment.number}`}
            tabindex={-1}
            class={css`
              padding: 0.75rem 0.5rem;
              border-bottom: 1px solid var(--grid);
              scroll-margin-top: 1rem;
              &:focus,
              &:target {
                background: var(--highlight);
                outline: none;
              }
            `}
          >
            <header
              class={css`
                display: flex;
                flex-wrap: wrap;
                gap: 0.25rem 0.75rem;
                align-items: baseline;
              `}
            >
              <span
                class={css`
                  font-weight: 600;
                `}
              >
                {comment.number}
              </span>
              <span
                class={css`
                  color: var(--name);
                  font-weight: 600;
                `}
              >
                {comment.name}
              </span>
              {comment.sage && (
                <span
                  class={css`
                    padding: 0 0.25rem;
                    color: var(--text-secondary);
                    font-size: 0.75rem;
                    border: 1px solid var(--border);
                    border-radius: 4px;
                  `}
                >
                  sage
                </span>
              )}
              <DateTime value={comment.createdAt} />
            </header>
            <p
              class={cx(
                css`
                  margin: 0.25rem 0 0;
                  white-space: pre-wrap;
                  overflow-wrap: anywhere;
                `,
                comment.deleted &&
                  css`
                    color: var(--text-secondary);
                    font-style: italic;
                  `,
              )}
            >
              {splitAnchors(comment.body).map((piece) =>
                'anchor' in piece ? (
                  <a key={piece.at} href={`#c-${piece.anchor}`} onClick={goToComment}>
                    {`>>${piece.anchor}`}
                  </a>
                ) : (
                  piece.text
                ),
              )}
            </p>
            {comment.deletable && deleting === comment.id && (
              <DeleteCommentForm
                threadId={id}
                commentId={comment.id}
                onClose={() => setDeleting(undefined)}
              />
            )}
            {comment.deletable && deleting !== comment.id && (
              <button
                type="button"
                class={css`
                  display: block;
                  margin-top: 0.25rem;
                  padding: 0;
                  color: var(--link);
                  font-size: 0.875rem;
                  font-weight: 400;
                  text-decoration: underline;
                  background: none;
                `}
                onClick={() => setDeleting(comment.id)}
              >
                削除
              </button>
            )}
          </article>
        </li>
      ))}
    </ol>
  )
}
