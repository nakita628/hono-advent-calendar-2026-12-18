import devServer from '@hono/vite-dev-server'
import honoClientRouter from 'hono-client-router/vite'
import { defineConfig } from 'vite-plus'

import { preset } from './lint/preset'

export default defineConfig({
  // `vp lint` and `vp fmt`: the layers of src/api and of the front, inferql's check of every
  // sql('...'), and the rules of lint/custom.js. See lint/preset.ts.
  ...preset(),
  plugins: [
    // The files of src/routes are the pages, and src/routes.gen.d.ts types their links.
    honoClientRouter(),
    // /api/* goes to the Hono app of src/api; every other path is the SPA.
    devServer({ entry: './src/api/index.ts', exclude: [/^(?!\/api(?:[/?]|$))/u] }),
  ],
  resolve: {
    // `@/` is src/ (the paths of tsconfig.json), for the pages and for the API alike.
    tsconfigPaths: true,
    // SWR imports react: it gets hono/jsx/dom, which has the hooks it calls.
    alias: { react: 'hono/jsx/dom' },
  },
  optimizeDeps: {
    // The pages are imported lazily, which the scan of index.html does not follow: scanned
    // from the start, their dependencies (swr, valibot, hono-hot-toast) are pre-bundled once,
    // instead of being found on the first visit and reloading the page.
    entries: ['index.html', 'src/routes/**/*.tsx'],
    // hono-client-router is not pre-bundled. What it imports of hono must still be the
    // pre-bundled copy that the pages and SWR use: two copies of hono/jsx/dom share no hooks.
    include: [
      'hono/jsx/dom',
      'hono/jsx/dom/jsx-runtime',
      'hono/jsx/dom/jsx-dev-runtime',
      'hono/http-exception',
      'hono/tiny',
    ],
  },
})
