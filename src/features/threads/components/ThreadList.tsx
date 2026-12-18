import { Link } from 'hono-client-router'
import { css } from 'hono/css'

import { DateTime } from '@/components/ui/DateTime'
import { useGetThreads } from '@/hooks'

import { TagLinks } from './TagLinks'

/**
 * The threads, the last brought up first, each with its comment count, its tags and its 勢い.
 * With `tag`, only the threads that have it.
 */
export function ThreadList({ tag }: { tag: string | undefined }) {
  // GET /api/threads through SWR: data is ThreadSummary[], typed by the API. Read again every 5
  // seconds: a thread made or brought up elsewhere shows within this time.
  const { data, error } = useGetThreads(
    { query: tag === undefined ? {} : { tag } },
    { swr: { refreshInterval: 5000 } },
  )
  if (error !== undefined) {
    return (
      <p
        class={css`
          color: var(--danger);
        `}
      >
        スレッドを読み込めませんでした。
      </p>
    )
  }
  if (data === undefined) {
    return (
      <p
        class={css`
          color: var(--text-secondary);
        `}
      >
        読み込み中…
      </p>
    )
  }
  return (
    <>
      {tag !== undefined && (
        <p>
          タグ「{tag}」のスレッドです。<Link to="/">すべてのスレッドを見る</Link>
        </p>
      )}
      {data.length === 0 && (
        <p>
          スレッドはまだありません。<Link to="/new">スレッドを立てる</Link>
        </p>
      )}
      <ol
        class={css`
          margin: 0;
          padding: 0;
          list-style: none;
          & > li {
            margin: 0 0 1rem;
            padding: 1rem 1.25rem;
            background: var(--surface-1);
            border: 1px solid var(--border);
            border-radius: 8px;
          }
        `}
      >
        {data.map((thread) => (
          <li key={thread.id}>
            <Link
              to="/threads/:id"
              params={{ id: String(thread.id) }}
              class={css`
                font-weight: 600;
              `}
            >
              {thread.title}
              <span
                class={css`
                  color: var(--text-secondary);
                  font-weight: 400;
                `}
              >
                （{thread.commentCount}）
              </span>
            </Link>
            <TagLinks tags={thread.tags} />
            <p
              class={css`
                display: flex;
                flex-wrap: wrap;
                gap: 0.25rem 1rem;
                margin: 0.25rem 0 0;
                color: var(--text-secondary);
                font-size: 0.875rem;
              `}
            >
              <span>勢い {thread.momentum}</span>
              <span>
                最終書き込み <DateTime value={thread.bumpedAt} />
              </span>
            </p>
          </li>
        ))}
      </ol>
    </>
  )
}
