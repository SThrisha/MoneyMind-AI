const prisma = require("../config/db");

async function verifyWorkspaceMembership(userId, workspaceId) {
  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      members: { some: { userId } },
    },
    select: { id: true, name: true, type: true },
  });
}

function getMonthBounds(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

function resolvePeriodRange(period, startDate, endDate) {
  if (startDate && endDate) {
    return { start: new Date(startDate), end: new Date(endDate) };
  }

  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  let start;

  switch (period) {
    case "daily":
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
      break;
    case "weekly":
      start = new Date(end);
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      break;
    case "yearly":
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      break;
    case "monthly":
    default:
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      break;
  }

  return { start, end };
}

async function getDashboardAnalytics(userId, workspaceId) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const now = new Date();
  const { start: monthStart, end: monthEnd } = getMonthBounds(now);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1, 0, 0, 0, 0);

  const [accounts, recentTransactions, monthTransactions, sixMonthTransactions, budgets, savingsGoals] =
    await Promise.all([
      prisma.account.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
      prisma.transaction.findMany({
        where: { workspaceId },
        include: {
          account: { select: { id: true, name: true, type: true } },
          destinationAccount: { select: { id: true, name: true, type: true } },
          category: { select: { id: true, name: true, type: true, color: true } },
        },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        take: 8,
      }),
      prisma.transaction.findMany({
        where: {
          workspaceId,
          date: { gte: monthStart, lte: monthEnd },
        },
        include: {
          category: { select: { id: true, name: true, type: true, color: true } },
        },
      }),
      prisma.transaction.findMany({
        where: {
          workspaceId,
          date: { gte: sixMonthsAgo, lte: monthEnd },
          type: { in: ["INCOME", "EXPENSE"] },
        },
        select: { type: true, amount: true, date: true },
      }),
      prisma.budget.findMany({
        where: { workspaceId },
        include: { category: { select: { id: true, name: true, color: true } } },
      }),
      prisma.savingsGoal.findMany({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  const totalBalance = accounts.reduce((sum, acc) => sum + Number(acc.balance), 0);

  let monthlyIncome = 0;
  let monthlyExpenses = 0;
  const categoryMap = new Map();

  for (const tx of monthTransactions) {
    const amt = Number(tx.amount);
    if (tx.type === "INCOME") {
      monthlyIncome += amt;
    } else if (tx.type === "EXPENSE") {
      monthlyExpenses += amt;
      const catKey = tx.category ? String(tx.category.id) : "uncategorized";
      const existing = categoryMap.get(catKey) || {
        categoryId: tx.category?.id || null,
        name: tx.category?.name || "Uncategorized",
        color: tx.category?.color || "#64748b",
        amount: 0,
      };
      existing.amount += amt;
      categoryMap.set(catKey, existing);
    }
  }

  const categoryBreakdown = Array.from(categoryMap.values())
    .sort((a, b) => b.amount - a.amount)
    .map((item) => ({
      ...item,
      amount: Math.round(item.amount * 100) / 100,
      percentage:
        monthlyExpenses > 0
          ? Math.round((item.amount / monthlyExpenses) * 1000) / 10
          : 0,
    }));

  // Build 6-month trend series
  const trendMap = new Map();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("en-US", { month: "short", year: "2-digit" });
    trendMap.set(key, { key, month: label, income: 0, expense: 0, savings: 0 });
  }

  for (const tx of sixMonthTransactions) {
    const d = new Date(tx.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const bucket = trendMap.get(key);
    if (!bucket) continue;
    const amt = Number(tx.amount);
    if (tx.type === "INCOME") bucket.income += amt;
    if (tx.type === "EXPENSE") bucket.expense += amt;
  }

  const monthlyTrends = Array.from(trendMap.values()).map((b) => ({
    month: b.month,
    income: Math.round(b.income * 100) / 100,
    expense: Math.round(b.expense * 100) / 100,
    savings: Math.round((b.income - b.expense) * 100) / 100,
  }));

  const budgetSummary = budgets.map((b) => {
    const spent = monthTransactions
      .filter((tx) => tx.type === "EXPENSE" && (!b.categoryId || tx.categoryId === b.categoryId))
      .reduce((sum, tx) => sum + Number(tx.amount), 0);
    const limit = Number(b.amount);
    const remaining = Math.round((limit - spent) * 100) / 100;
    const percentUsed = limit > 0 ? Math.round((spent / limit) * 10000) / 100 : 0;
    return {
      id: b.id,
      name: b.name,
      category: b.category,
      amount: limit,
      spent: Math.round(spent * 100) / 100,
      remaining,
      percentUsed,
      alertStatus: spent >= limit ? "EXCEEDED" : percentUsed >= 80 ? "WARNING" : "ON_TRACK",
    };
  });

  const availableBudget = budgetSummary.reduce((sum, b) => sum + Math.max(0, b.remaining), 0);
  const totalSavings = savingsGoals.reduce((sum, g) => sum + Number(g.currentAmount), 0);

  return {
    status: "SUCCESS",
    dashboard: {
      workspace,
      summary: {
        totalBalance: Math.round(totalBalance * 100) / 100,
        totalIncome: Math.round(monthlyIncome * 100) / 100,
        totalExpenses: Math.round(monthlyExpenses * 100) / 100,
        monthlySavings: Math.round((monthlyIncome - monthlyExpenses) * 100) / 100,
        totalSavings: Math.round(totalSavings * 100) / 100,
        availableBudget: Math.round(availableBudget * 100) / 100,
      },
      accounts,
      recentTransactions,
      categoryBreakdown,
      monthlyTrends,
      budgetSummary,
      savingsGoals: savingsGoals.map((g) => ({
        ...g,
        progressPercent:
          Number(g.targetAmount) > 0
            ? Math.min(100, Math.round((Number(g.currentAmount) / Number(g.targetAmount)) * 10000) / 100)
            : 0,
      })),
    },
  };
}

async function getFinancialReport(userId, { workspaceId, period = "monthly", startDate, endDate }) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const { start, end } = resolvePeriodRange(period, startDate, endDate);

  const [transactions, accounts, budgets, savingsGoals] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        workspaceId,
        date: { gte: start, lte: end },
      },
      include: {
        account: { select: { id: true, name: true, type: true } },
        category: { select: { id: true, name: true, type: true, color: true } },
      },
      orderBy: [{ date: "desc" }],
    }),
    prisma.account.findMany({ where: { workspaceId } }),
    prisma.budget.findMany({
      where: { workspaceId },
      include: { category: { select: { id: true, name: true, color: true } } },
    }),
    prisma.savingsGoal.findMany({ where: { workspaceId } }),
  ]);

  let income = 0;
  let expenses = 0;
  let transferVolume = 0;

  const categoryTotals = new Map();
  const accountTotals = new Map(
    accounts.map((a) => [
      a.id,
      {
        accountId: a.id,
        accountName: a.name,
        type: a.type,
        currentBalance: Number(a.balance),
        income: 0,
        expenses: 0,
        transactionCount: 0,
      },
    ])
  );

  for (const tx of transactions) {
    const amt = Number(tx.amount);
    if (tx.type === "INCOME") income += amt;
    else if (tx.type === "EXPENSE") expenses += amt;
    else if (tx.type === "TRANSFER") transferVolume += amt;

    const accEntry = accountTotals.get(tx.accountId);
    if (accEntry) {
      accEntry.transactionCount += 1;
      if (tx.type === "INCOME") accEntry.income += amt;
      if (tx.type === "EXPENSE") accEntry.expenses += amt;
    }

    if (tx.type === "INCOME" || tx.type === "EXPENSE") {
      const catKey = `${tx.type}:${tx.categoryId || "none"}`;
      const existing = categoryTotals.get(catKey) || {
        categoryId: tx.categoryId || null,
        categoryName: tx.category?.name || "Uncategorized",
        type: tx.type,
        color: tx.category?.color || "#64748b",
        total: 0,
        count: 0,
      };
      existing.total += amt;
      existing.count += 1;
      categoryTotals.set(catKey, existing);
    }
  }

  const byCategory = Array.from(categoryTotals.values()).map((c) => {
    const base = c.type === "INCOME" ? income : expenses;
    return {
      ...c,
      total: Math.round(c.total * 100) / 100,
      percentage: base > 0 ? Math.round((c.total / base) * 1000) / 10 : 0,
    };
  });

  const budgetPerformance = budgets.map((b) => {
    const spent = transactions
      .filter((tx) => tx.type === "EXPENSE" && (!b.categoryId || tx.categoryId === b.categoryId))
      .reduce((s, tx) => s + Number(tx.amount), 0);
    const limit = Number(b.amount);
    return {
      id: b.id,
      name: b.name,
      categoryName: b.category?.name || "All Categories",
      limit,
      spent: Math.round(spent * 100) / 100,
      remaining: Math.round((limit - spent) * 100) / 100,
      percentUsed: limit > 0 ? Math.round((spent / limit) * 10000) / 100 : 0,
    };
  });

  return {
    status: "SUCCESS",
    report: {
      workspace,
      period,
      startDate: start,
      endDate: end,
      totals: {
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
        netSavings: Math.round((income - expenses) * 100) / 100,
        transferVolume: Math.round(transferVolume * 100) / 100,
        transactionCount: transactions.length,
      },
      byCategory,
      byAccount: Array.from(accountTotals.values()),
      budgetPerformance,
      savingsGoals,
    },
  };
}

function escapeCsvCell(value) {
  let str = String(value ?? "");
  // Prevent CSV formula injection
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function exportReportCsv(userId, { workspaceId, period = "monthly", startDate, endDate }) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const { start, end } = resolvePeriodRange(period, startDate, endDate);

  const transactions = await prisma.transaction.findMany({
    where: {
      workspaceId,
      date: { gte: start, lte: end },
    },
    include: {
      account: { select: { name: true } },
      destinationAccount: { select: { name: true } },
      category: { select: { name: true } },
    },
    orderBy: [{ date: "desc" }],
  });

  const headers = ["Date", "Type", "Account", "Destination Account", "Category", "Description", "Amount"];
  const rows = transactions.map((tx) => [
    new Date(tx.date).toISOString().split("T")[0],
    tx.type,
    tx.account?.name || "",
    tx.destinationAccount?.name || "",
    tx.category?.name || "Uncategorized",
    tx.description || "",
    Number(tx.amount).toFixed(2),
  ]);

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\n");

  return { status: "SUCCESS", csv };
}

module.exports = {
  getDashboardAnalytics,
  getFinancialReport,
  exportReportCsv,
};
