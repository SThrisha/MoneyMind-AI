
const SUPPORTED_PROVIDERS = new Set(["mysql", "postgresql"]);

/**
 * Resolves the active Prisma database provider from environment variables.
 * - Production explicitly requires DATABASE_PROVIDER=postgresql.
 * - Development and test environments only allow MySQL (defaulting to mysql when unset).
 * - Unsupported or environment-mismatched values are rejected with a clear error.
 */
function resolveDatabaseProvider() {
  const nodeEnv = (process.env.NODE_ENV || "development").trim().toLowerCase();
  const rawProvider = process.env.DATABASE_PROVIDER;
  const normalizedProvider = rawProvider ? rawProvider.trim().toLowerCase() : "";

  if (normalizedProvider && !SUPPORTED_PROVIDERS.has(normalizedProvider)) {
    throw new Error(
      `Unsupported DATABASE_PROVIDER="${rawProvider}". Supported values are "mysql" and "postgresql".`
    );
  }

  if (nodeEnv === "production") {
    if (!normalizedProvider) {
      throw new Error(
        'DATABASE_PROVIDER is required in production and must be set to "postgresql".'
      );
    }
    if (normalizedProvider !== "postgresql") {
      throw new Error(
        `Invalid DATABASE_PROVIDER="${rawProvider}" for production. Production requires DATABASE_PROVIDER="postgresql".`
      );
    }
    return "postgresql";
  }

  if (normalizedProvider && normalizedProvider !== "mysql") {
    throw new Error(
      `Invalid DATABASE_PROVIDER="${rawProvider}" for NODE_ENV="${nodeEnv}". Non-production environments only allow DATABASE_PROVIDER="mysql".`
    );
  }

  return "mysql";
}

const provider = resolveDatabaseProvider();
const { PrismaClient } =
  provider === "postgresql"
    ? require("../../generated/postgresql")
    : require("@prisma/client");

// Create one reusable Prisma Client instance
const prisma = new PrismaClient();

// Export the instance for the entire backend
module.exports = prisma;
