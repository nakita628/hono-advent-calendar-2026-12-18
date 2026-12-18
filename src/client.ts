import { createClient } from 'hono-client-router/client'

// The files of src/routes are the pages. vite dev answers every path that is not /api with
// index.html, so /threads/1 loads the SPA, which renders its route.
createClient()
