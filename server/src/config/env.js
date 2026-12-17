const PLACEHOLDER_SECRETS = new Set([
  "replace_with_access_secret",
  "replace_with_refresh_secret",
  "changeme",
  "change_me",
  "change-me",
  "secret",
  "your_secret",
  "your-secret-key",
  "default",
  "test",
  "dev",
]);

const MIN_SECRET_LENGTH = 16;

function isInsecureSecret(value) {
  if (typeof value !== "string") return true;
  const trimmed = value.trim();
  if (trimmed.length < MIN_SECRET_LENGTH) return true;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_SECRETS.has(lower)) return true;
  if (
    lower.startsWith("replace_with_") ||
    lower.startsWith("replace-with-") ||
    lower.startsWith("your_") ||
    lower.startsWith("your-")
  ) {
    return true;
  }
  return false;
}

function isValidPostgresUrl(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    (!trimmed.startsWith("postgresql://") && !trimmed.startsWith("postgres://"))
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) return false;
    if (
      parsed.hostname === "HOST" ||
      parsed.username === "USER" ||
      parsed.password === "PASSWORD"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates required environment variables when running in production.
 * Development and test environments are left unchanged.
 * Never includes actual secret values in thrown error messages.
 */
function validateProductionEnv(env = process.env) {
  const nodeEnv = (env.NODE_ENV || "development").trim().toLowerCase();
  if (nodeEnv !== "production") {
    return;
  }

  const provider = (env.DATABASE_PROVIDER || "").trim().toLowerCase();
  if (provider !== "postgresql") {
    throw new Error(
      'Production startup aborted: DATABASE_PROVIDER must be explicitly set to "postgresql".'
    );
  }

  if (!isValidPostgresUrl(env.POSTGRES_DATABASE_URL)) {
    throw new Error(
      "Production startup aborted: POSTGRES_DATABASE_URL must be a valid non-placeholder PostgreSQL connection URL."
    );
  }

  if (isInsecureSecret(env.JWT_ACCESS_SECRET)) {
    throw new Error(
      "Production startup aborted: JWT_ACCESS_SECRET is missing, too short (min 16 chars), or uses a placeholder value."
    );
  }

  if (isInsecureSecret(env.JWT_REFRESH_SECRET)) {
    throw new Error(
      "Production startup aborted: JWT_REFRESH_SECRET is missing, too short (min 16 chars), or uses a placeholder value."
    );
  }

  if (env.JWT_ACCESS_SECRET.trim() === env.JWT_REFRESH_SECRET.trim()) {
    throw new Error(
      "Production startup aborted: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different."
    );
  }

  if (env.PORT !== undefined && String(env.PORT).trim() !== "") {
    const portNum = Number(env.PORT);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      throw new Error(
        "Production startup aborted: PORT must be an integer between 1 and 65535."
      );
    }
  }
}

module.exports = {
  validateProductionEnv,
};
