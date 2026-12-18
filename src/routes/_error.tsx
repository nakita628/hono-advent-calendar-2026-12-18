import type { ErrorHandler } from 'hono'
import { Link } from 'hono-client-router'
import { css } from 'hono/css'
import { HTTPException } from 'hono/http-exception'

// The errors of a page: the 400 of defineHandler when a param or a query does not validate
// (/threads/abc, /?tag=), and anything a page throws while it renders.
const handler: ErrorHandler = (error, c) =>
  c.render(
    <>
      <p
        class={css`
          color: var(--danger);
        `}
      >
        {error instanceof HTTPException && error.status === 400
          ? 'URL が正しくありません。'
          : 'ページを表示できませんでした。'}
      </p>
      <Link to="/">一覧に戻る</Link>
    </>,
    { title: 'エラー' },
  )

export default handler
