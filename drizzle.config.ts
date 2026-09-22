import type { Config } from "drizzle-kit";

export default {
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://chatbrace:chatbrace@localhost:5432/chatbrace",
  },
  // generate + migrate, never push: migrations are reviewable and committed.
  strict: true,
  verbose: true,
} satisfies Config;
