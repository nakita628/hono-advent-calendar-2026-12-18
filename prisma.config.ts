import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  // The database the API opens (src/api/infra/db.ts), which `pnpm db:reset` makes with
  // `prisma db execute`. `prisma migrate diff` needs a datasource even with --from-empty:
  // without one it prints nothing and still exits 0.
  datasource: { url: 'file:./data.db' },
})
