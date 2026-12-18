import { Hono } from 'hono'

import {
  getThreadsHandler,
  postThreadsHandler,
  getThreadsIdHandler,
  postThreadsIdCommentsHandler,
  deleteThreadsIdCommentsCommentIdHandler,
} from '@/api/handlers'

export const app = new Hono().basePath('/api')

export const api = app
  .get('/threads', getThreadsHandler)
  .post('/threads', postThreadsHandler)
  .get('/threads/:id', getThreadsIdHandler)
  .post('/threads/:id/comments', postThreadsIdCommentsHandler)
  .delete('/threads/:id/comments/:commentId', deleteThreadsIdCommentsCommentIdHandler)

export default app
