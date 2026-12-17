require("dotenv").config();

const assert = require("assert");
const { PrismaClient: MySQLPrismaClient } = require("@prisma/client");
const { PrismaClient: PostgresPrismaClient } = require("../generated/postgresql");

const TABLES = [
  "User",
  "Workspace",
  "WorkspaceMember",
  "Account",
  "Category",
  "Transaction",
  "Budget",
  "SavingsGoal",
  "RefreshToken",
];

function toIdList(rows) {
  return rows.map((r) => r.id);
}

function normalizeDecimal(value) {
  if (value === null || value === undefined) return null;
  return Number(value).toFixed(2);
}

function normalizeTimestamp(value) {
  if (value === null || value === undefined) return null;
  return new Date(value).getTime();
}

function sumDecimals(rows, field) {
  return rows
    .reduce((acc, row) => acc + Number(row[field] ?? 0), 0)
    .toFixed(2);
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL (MySQL source) is required.");
  }
  if (!process.env.POSTGRES_DATABASE_URL) {
    throw new Error("POSTGRES_DATABASE_URL (PostgreSQL target) is required.");
  }

  const mysql = new MySQLPrismaClient();
  const postgres = new PostgresPrismaClient();

  try {
    const models = [
      ["user", "User"],
      ["workspace", "Workspace"],
      ["workspaceMember", "WorkspaceMember"],
      ["account", "Account"],
      ["category", "Category"],
      ["transaction", "Transaction"],
      ["budget", "Budget"],
      ["savingsGoal", "SavingsGoal"],
      ["refreshToken", "RefreshToken"],
    ];

    const summary = {};

    for (const [delegate, label] of models) {
      const [srcRows, dstRows] = await Promise.all([
        mysql[delegate].findMany({ orderBy: { id: "asc" } }),
        postgres[delegate].findMany({ orderBy: { id: "asc" } }),
      ]);

      assert.strictEqual(
        dstRows.length,
        srcRows.length,
        `${label} row count mismatch: MySQL=${srcRows.length}, PostgreSQL=${dstRows.length}`
      );
      assert.deepStrictEqual(
        toIdList(dstRows),
        toIdList(srcRows),
        `${label} ID sequence mismatch`
      );

      for (let i = 0; i < srcRows.length; i++) {
        const s = srcRows[i];
        const d = dstRows[i];

        if (delegate === "user") {
          assert.strictEqual(d.name, s.name);
          assert.strictEqual(d.email.toLowerCase(), s.email.toLowerCase());
          assert.strictEqual(d.password, s.password);
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "workspace") {
          assert.strictEqual(d.name, s.name);
          assert.strictEqual(d.type, s.type);
          assert.strictEqual(d.createdById, s.createdById);
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "workspaceMember") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.userId, s.userId);
          assert.strictEqual(d.role, s.role);
          assert.strictEqual(normalizeTimestamp(d.joinedAt), normalizeTimestamp(s.joinedAt));
        } else if (delegate === "account") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.name, s.name);
          assert.strictEqual(d.type, s.type);
          assert.strictEqual(d.institution ?? null, s.institution ?? null);
          assert.strictEqual(d.accountNumberLast4 ?? null, s.accountNumberLast4 ?? null);
          assert.strictEqual(normalizeDecimal(d.balance), normalizeDecimal(s.balance));
          assert.strictEqual(d.currency, s.currency);
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "category") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.name.toLowerCase(), s.name.toLowerCase());
          assert.strictEqual(d.type, s.type);
          assert.strictEqual(d.color ?? null, s.color ?? null);
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
        } else if (delegate === "transaction") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.accountId, s.accountId);
          assert.strictEqual(d.destinationAccountId ?? null, s.destinationAccountId ?? null);
          assert.strictEqual(d.categoryId ?? null, s.categoryId ?? null);
          assert.strictEqual(d.createdById, s.createdById);
          assert.strictEqual(d.type, s.type);
          assert.strictEqual(normalizeDecimal(d.amount), normalizeDecimal(s.amount));
          assert.strictEqual(d.description ?? null, s.description ?? null);
          assert.strictEqual(normalizeTimestamp(d.date), normalizeTimestamp(s.date));
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "budget") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.categoryId ?? null, s.categoryId ?? null);
          assert.strictEqual(d.name, s.name);
          assert.strictEqual(normalizeDecimal(d.amount), normalizeDecimal(s.amount));
          assert.strictEqual(d.period, s.period);
          assert.strictEqual(normalizeTimestamp(d.startDate), normalizeTimestamp(s.startDate));
          assert.strictEqual(normalizeTimestamp(d.endDate), normalizeTimestamp(s.endDate));
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "savingsGoal") {
          assert.strictEqual(d.workspaceId, s.workspaceId);
          assert.strictEqual(d.name, s.name);
          assert.strictEqual(normalizeDecimal(d.targetAmount), normalizeDecimal(s.targetAmount));
          assert.strictEqual(normalizeDecimal(d.currentAmount), normalizeDecimal(s.currentAmount));
          assert.strictEqual(normalizeTimestamp(d.targetDate), normalizeTimestamp(s.targetDate));
          assert.strictEqual(d.status, s.status);
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
          assert.strictEqual(normalizeTimestamp(d.updatedAt), normalizeTimestamp(s.updatedAt));
        } else if (delegate === "refreshToken") {
          assert.strictEqual(d.userId, s.userId);
          assert.strictEqual(d.tokenHash, s.tokenHash);
          assert.strictEqual(normalizeTimestamp(d.expiresAt), normalizeTimestamp(s.expiresAt));
          assert.strictEqual(normalizeTimestamp(d.revokedAt), normalizeTimestamp(s.revokedAt));
          assert.strictEqual(normalizeTimestamp(d.createdAt), normalizeTimestamp(s.createdAt));
        }
      }

      if (delegate === "account") {
        assert.strictEqual(
          sumDecimals(dstRows, "balance"),
          sumDecimals(srcRows, "balance"),
          "Account total balance mismatch"
        );
      } else if (delegate === "transaction") {
        assert.strictEqual(
          sumDecimals(dstRows, "amount"),
          sumDecimals(srcRows, "amount"),
          "Transaction total amount mismatch"
        );
      } else if (delegate === "budget") {
        assert.strictEqual(
          sumDecimals(dstRows, "amount"),
          sumDecimals(srcRows, "amount"),
          "Budget total amount mismatch"
        );
      } else if (delegate === "savingsGoal") {
        assert.strictEqual(
          sumDecimals(dstRows, "targetAmount"),
          sumDecimals(srcRows, "targetAmount"),
          "SavingsGoal total targetAmount mismatch"
        );
        assert.strictEqual(
          sumDecimals(dstRows, "currentAmount"),
          sumDecimals(srcRows, "currentAmount"),
          "SavingsGoal total currentAmount mismatch"
        );
      }

      summary[label] = { mysql: srcRows.length, postgresql: dstRows.length, verified: true };
    }

    // Verify PostgreSQL sequences (handles quoted mixed-case identifiers, missing rows, and NULL last_value)
    for (const table of TABLES) {
      const maxRows = await postgres.$queryRawUnsafe(
        `SELECT COALESCE(MAX("id"), 0)::int AS max_id FROM "${table}";`
      );
      const maxId = maxRows?.[0]?.max_id ?? 0;

      const seqRows = await postgres.$queryRawUnsafe(
        `SELECT last_value::int AS last_val FROM pg_sequences WHERE schemaname = 'public' AND sequencename = replace(replace(pg_get_serial_sequence('"${table}"', 'id'), 'public.', ''), '"', '');`
      );
      assert.ok(
        Array.isArray(seqRows) && seqRows.length === 1,
        `Sequence metadata missing for table "${table}"`
      );

      const lastVal = seqRows[0].last_val;
      if (maxId > 0) {
        assert.ok(
          lastVal !== null && lastVal !== undefined && lastVal >= maxId,
          `Sequence for "${table}" is behind MAX(id): last_value=${lastVal}, max_id=${maxId}`
        );
      }
    }

    console.log("PostgreSQL migration verification PASSED:");
    console.table(summary);
  } finally {
    await mysql.$disconnect();
    await postgres.$disconnect();
  }
}

main().catch((err) => {
  console.error("Verification FAILED:", err.message);
  process.exit(1);
});
