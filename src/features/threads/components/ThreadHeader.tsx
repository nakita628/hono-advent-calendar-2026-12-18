import { Link } from 'hono-client-router'
import { DetailedError } from 'hono/client'
import { css } from 'hono/css'

import { useGetThreadsId } from '@/hooks'

import { TagLinks } from './TagLinks'

/**
 * The title and the tags of a thread, at the top of its page. The comments and the form below
 * read the same thread with the same hook: SWR shares one request between them.
 */
export function ThreadHeader({ id }: { id: string }) {
  const { data, error } = useGetThreadsId({ param: { id } })
  if (error !== undefined) {
    return (
      <>
        {/* The message of the API's failure (404: スレッドが見つかりません), or what was being done. */}
        <h1>
          {(error instanceof DetailedError && error.detail.data.message) ||
            'スレッドを読み込めませんでした'}
        </h1>
        <Link to="/">スレッド一覧に戻る</Link>
      </>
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
    <header
      class={css`
        margin: 0 0 1rem;
      `}
    >
      <h1>{data.title}</h1>
      <TagLinks tags={data.tags} />
    </header>
  )
}
