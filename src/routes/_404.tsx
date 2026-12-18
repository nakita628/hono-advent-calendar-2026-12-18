import type { NotFoundHandler } from 'hono'
import { Link } from 'hono-client-router'

const handler: NotFoundHandler = (c) =>
  c.render(
    <>
      <p>
        <code>{c.req.path}</code> は見つかりません。
      </p>
      <Link to="/">一覧に戻る</Link>
    </>,
    { title: 'ページが見つかりません' },
  )

export default handler
