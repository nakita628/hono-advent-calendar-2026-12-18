import { createRoute } from 'hono-client-router/factory'
import { defineHandler } from 'hono/handler'
import * as v from 'valibot'

import { ThreadList } from '@/features/threads/components/ThreadList'

// The page validates its query with defineHandler, as the API does: a tag is 1 to 20 characters,
// as in main.tsp, so `/?tag=` (empty) is a 400, which _error.tsx shows. The links to it
// (<Link to="/" search={{ tag }}>) are typed by this validator.
export default createRoute(
  defineHandler({
    query: v.pipe(
      v.object({
        tag: v.exactOptional(
          v.pipe(
            v.string(),
            v.trim(),
            v.minCodePoints(1),
            v.maxCodePoints(20),
            v.title('タグ'),
            v.description('Only the threads that have this tag: 1 to 20 characters.'),
          ),
        ),
      }),
      v.title('スレッド一覧'),
      v.description('The query of the list of threads, the last brought up first.'),
      v.examples([{ tag: 'hono' }]),
      v.readonly(),
    ),
  })((c, { query }) =>
    c.render(<ThreadList tag={query.tag} />, {
      title: query.tag === undefined ? 'スレッド一覧' : `#${query.tag}`,
    }),
  ),
)
