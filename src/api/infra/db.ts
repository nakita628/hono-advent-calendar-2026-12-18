import { connect } from 'inferql/sqlite'

const DATABASE_FILE = 'data.db'

/**
 * The database. inferql types every `sql()` from its query text and from migrations/*.sql,
 * which `prisma migrate diff` writes from prisma/schema.prisma (see package.json): no code is
 * generated for the queries, and a column that is not in the schema is a type error.
 *
 * Only services use it, inside `Effect.try`, so that a failed query is a DatabaseError in the
 * type of the Effect. `pnpm db:reset` makes data.db: the tables of migrations/0001_init.sql and
 * the sample threads of prisma/seed.sql.
 */
export const sql = connect(DATABASE_FILE)
