require("dotenv").config();

const { PrismaClient: MySQLPrismaClient } = require("@prisma/client");
const { PrismaClient: PostgresPrismaClient } = require("../generated/postgresql");

const TABLES_IN_ORDER = [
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
    console.log("Reading source records from MySQL (read-only)...");
    const [
      users,
      workspaces,
      workspaceMembers,
      accounts,
      categories,
      transactions,
      budgets,
      savingsGoals,
      refreshTokens,
    ] = await Promise.all([
      mysql.user.findMany({ orderBy: { id: "asc" } }),
      mysql.workspace.findMany({ orderBy: { id: "asc" } }),
      mysql.workspaceMember.findMany({ orderBy: { id: "asc" } }),
      mysql.account.findMany({ orderBy: { id: "asc" } }),
      mysql.category.findMany({ orderBy: { id: "asc" } }),
      mysql.transaction.findMany({ orderBy: { id: "asc" } }),
      mysql.budget.findMany({ orderBy: { id: "asc" } }),
      mysql.savingsGoal.findMany({ orderBy: { id: "asc" } }),
      mysql.refreshToken.findMany({ orderBy: { id: "asc" } }),
    ]);

    console.log("Source counts:", {
      users: users.length,
      workspaces: workspaces.length,
      workspaceMembers: workspaceMembers.length,
      accounts: accounts.length,
      categories: categories.length,
      transactions: transactions.length,
      budgets: budgets.length,
      savingsGoals: savingsGoals.length,
      refreshTokens: refreshTokens.length,
    });

    // Guard: refuse to overwrite a non-empty PostgreSQL database (check all 9 tables)
    const existingCounts = await Promise.all([
      postgres.user.count(),
      postgres.workspace.count(),
      postgres.workspaceMember.count(),
      postgres.account.count(),
      postgres.category.count(),
      postgres.transaction.count(),
      postgres.budget.count(),
      postgres.savingsGoal.count(),
      postgres.refreshToken.count(),
    ]);
    if (existingCounts.some((count) => count > 0)) {
      throw new Error(
        "Target PostgreSQL database is not empty. Aborting migration to avoid duplicate or partial data."
      );
    }

    console.log("Importing records into PostgreSQL inside a single transaction...");
    await postgres.$transaction(
      async (tx) => {
        if (users.length) {
          await tx.user.createMany({ data: users });
        }
        if (workspaces.length) {
          await tx.workspace.createMany({ data: workspaces });
        }
        if (workspaceMembers.length) {
          await tx.workspaceMember.createMany({ data: workspaceMembers });
        }
        if (accounts.length) {
          await tx.account.createMany({ data: accounts });
        }
        if (categories.length) {
          await tx.category.createMany({ data: categories });
        }
        if (transactions.length) {
          await tx.transaction.createMany({ data: transactions });
        }
        if (budgets.length) {
          await tx.budget.createMany({ data: budgets });
        }
        if (savingsGoals.length) {
          await tx.savingsGoal.createMany({ data: savingsGoals });
        }
        if (refreshTokens.length) {
          await tx.refreshToken.createMany({ data: refreshTokens });
        }

        // Reset SERIAL sequences after explicit ID inserts
        for (const table of TABLES_IN_ORDER) {
          await tx.$executeRawUnsafe(
            `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX("id") FROM "${table}"), 1), (SELECT COUNT(*) > 0 FROM "${table}"));`
          );
        }
      },
      { maxWait: 10000, timeout: 60000 }
    );

    console.log("MySQL-to-PostgreSQL data migration and sequence reset completed successfully.");
  } finally {
    await mysql.$disconnect();
    await postgres.$disconnect();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err.message);
  process.exit(1);
});
