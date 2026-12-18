import { createRoute } from 'hono-client-router/factory'
import { defineHandler } from 'hono/handler'
import * as v from 'valibot'

import { CommentForm } from '@/features/comments/components/CommentForm'
import { CommentList } from '@/features/comments/components/CommentList'
import { ThreadHeader } from '@/features/threads/components/ThreadHeader'

// The page validates its param with defineHandler, as the API does: /threads/abc is a 400,
// which _error.tsx shows, and no request reaches the API. It puts two features together; the
// three parts read the thread with the same hook, and SWR sends one request for them.
export default createRoute(
  defineHandler({
    param: v.pipe(v.object({ id: v.pipe(v.string(), v.regex(/^\d+$/u)) }), v.readonly()),
  })((c, { param }) =>
    c.render(
      <>
        <ThreadHeader id={param.id} />
        <CommentList id={param.id} />
        <CommentForm id={param.id} />
      </>,
    ),
  ),
)
