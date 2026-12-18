import { defineConfig } from 'takibi-hono/config'

// main.tsp → the API (src/api), its schemas, and the SWR hooks the pages call.
export default defineConfig({
  input: 'main.tsp',
  schema: 'valibot',
  // Every handler is a defineHandler of hono/handler, exported by a handler file per first path
  // segment (src/api/handlers/threads.ts); src/api/index.ts registers each by its path, so every
  // route of the API stands there. A handler only maps HTTP to one usecase (src/api/usecases):
  // see lint/preset.ts for the layers.
  defineHandler: { split: 'handlers' },
  basePath: '/api',
  output: 'src/api/handlers',
  // `@/` is src/ (tsconfig.json): src/api/index.ts imports the handlers as `@/api/handlers`, the
  // handlers import the schemas as `@/api/components`, and the client imports the app as `@/api`.
  pathAlias: '@/api/',
  // Values read from a request or a response cannot be modified (v.readonly()).
  readonly: true,
  // The schemas are the API's: its handlers validate with them. The front writes its own.
  components: { output: 'src/api/components/index.ts' },
  // The typed client of the API (hc), outside the API: src/lib/index.ts re-exports it.
  client: { output: 'src/lib/client.ts' },
  swr: { output: 'src/hooks/index.ts' },
  // The style of the rest of the code (vite.config.ts fmt), so `vp fmt` leaves generated files as is.
  format: { printWidth: 100, singleQuote: true, semi: false, sortImports: {} },
})
