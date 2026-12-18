import { createRoute } from 'hono-client-router/factory'

import { NewThreadForm } from '@/features/threads/components/NewThreadForm'

export default createRoute((c) => c.render(<NewThreadForm />, { title: 'スレッドを立てる' }))
