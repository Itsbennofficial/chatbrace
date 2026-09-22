import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url =
  process.env.DATABASE_URL ??
  "postgres://chatbrace:chatbrace@localhost:5432/chatbrace";

declare global {
  // eslint-disable-next-line no-var
  var __cbSql: ReturnType<typeof postgres> | undefined;
}

// Reuse across hot reloads; dev otherwise exhausts the connection pool.
const sql = globalThis.__cbSql ?? postgres(url, { max: 10, idle_timeout: 20 });
if (process.env.NODE_ENV !== "production") globalThis.__cbSql = sql;

export const db = drizzle(sql, { schema });
export { sql };
export * from "./schema";
