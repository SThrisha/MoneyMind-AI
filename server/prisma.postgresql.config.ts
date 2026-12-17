import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.postgresql.prisma",

  migrations: {
    path: "prisma/migrations-postgresql",
  },

  engine: "classic",

  datasource: {
    url: env("POSTGRES_DATABASE_URL"),
  },
});