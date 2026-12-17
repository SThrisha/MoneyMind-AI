const prisma = require("../config/db");

async function verifyWorkspaceMembership(userId, workspaceId) {
  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      members: {
        some: {
          userId,
        },
      },
    },
    select: { id: true },
  });
}

function getPeriodWindow(budget) {
  const start = new Date(budget.startDate);
  if (budget.endDate) {
    return { start, end: new Date(budget.endDate) };
  }

  const end = new Date(start);
  if (budget.period === "WEEKLY") {
    end.setDate(end.getDate() + 7);
  } else if (budget.period === "YEARLY") {
    end.setFullYear(end.getFullYear() + 1);
  } else {
    end.setMonth(end.getMonth() + 1);
  }
  return { start, end };
}

async function enrichBudgetWithProgress(budget) {
  const { start, end } = getPeriodWindow(budget);

  const where = {
    workspaceId: budget.workspaceId,
    type: "EXPENSE",
    date: {
      gte: start,
      lte: end,
    },
  };

  if (budget.categoryId) {
    where.categoryId = budget.categoryId;
  }

  const aggregate = await prisma.transaction.aggregate({
    where,
    _sum: {
      amount: true,
    },
  });

  const limitAmount = Number(budget.amount);
  const spent = Number(aggregate._sum.amount || 0);
  const remaining = Math.round((limitAmount - spent) * 100) / 100;
  const percentUsed =
    limitAmount > 0 ? Math.round((spent / limitAmount) * 10000) / 100 : 0;

  let alertStatus = "ON_TRACK";
  if (spent >= limitAmount) {
    alertStatus = "EXCEEDED";
  } else if (percentUsed >= 80) {
    alertStatus = "WARNING";
  }

  return {
    ...budget,
    spent,
    remaining,
    percentUsed,
    alertStatus,
  };
}

async function createBudget(userId, data) {
  const {
    workspaceId,
    categoryId = null,
    name,
    amount,
    period = "MONTHLY",
    startDate,
    endDate = null,
  } = data;

  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  if (categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, workspaceId },
      select: { id: true, type: true },
    });
    if (!category) {
      return { status: "NOT_FOUND", message: "Category not found in this workspace" };
    }
    if (category.type !== "EXPENSE") {
      return { status: "BAD_REQUEST", message: "Budgets can only be linked to EXPENSE categories" };
    }
  }

  const budget = await prisma.budget.create({
    data: {
      workspaceId,
      categoryId,
      name: name.trim(),
      amount,
      period,
      startDate,
      endDate,
    },
    include: {
      category: {
        select: { id: true, name: true, type: true, color: true },
      },
    },
  });

  const enriched = await enrichBudgetWithProgress(budget);
  return { status: "SUCCESS", budget: enriched };
}

async function getWorkspaceBudgets(userId, workspaceId) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const budgets = await prisma.budget.findMany({
    where: { workspaceId },
    include: {
      category: {
        select: { id: true, name: true, type: true, color: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const enrichedBudgets = await Promise.all(budgets.map(enrichBudgetWithProgress));
  return { status: "SUCCESS", budgets: enrichedBudgets };
}

async function updateBudget(userId, budgetId, updates) {
  const existing = await prisma.budget.findFirst({
    where: {
      id: budgetId,
      workspace: {
        members: { some: { userId } },
      },
    },
  });

  if (!existing) {
    return { status: "NOT_FOUND", message: "Budget not found or access denied" };
  }

  if (updates.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: updates.categoryId, workspaceId: existing.workspaceId },
      select: { id: true, type: true },
    });
    if (!category) {
      return { status: "NOT_FOUND", message: "Category not found in this workspace" };
    }
    if (category.type !== "EXPENSE") {
      return { status: "BAD_REQUEST", message: "Budgets can only be linked to EXPENSE categories" };
    }
  }

  const updated = await prisma.budget.update({
    where: { id: budgetId },
    data: updates,
    include: {
      category: {
        select: { id: true, name: true, type: true, color: true },
      },
    },
  });

  const enriched = await enrichBudgetWithProgress(updated);
  return { status: "SUCCESS", budget: enriched };
}

async function deleteBudget(userId, budgetId) {
  const existing = await prisma.budget.findFirst({
    where: {
      id: budgetId,
      workspace: {
        members: { some: { userId } },
      },
    },
    select: { id: true },
  });

  if (!existing) {
    return { status: "NOT_FOUND", message: "Budget not found or access denied" };
  }

  await prisma.budget.delete({ where: { id: budgetId } });
  return { status: "SUCCESS", message: "Budget deleted successfully" };
}

module.exports = {
  createBudget,
  getWorkspaceBudgets,
  updateBudget,
  deleteBudget,
};
