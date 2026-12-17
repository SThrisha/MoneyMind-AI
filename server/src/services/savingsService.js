const prisma = require("../config/db");

async function verifyWorkspaceMembership(userId, workspaceId) {
  return prisma.workspace.findFirst({
    where: {
      id: workspaceId,
      members: { some: { userId } },
    },
    select: { id: true },
  });
}

function enrichGoal(goal) {
  const target = Number(goal.targetAmount);
  const current = Number(goal.currentAmount);
  const remaining = Math.max(0, Math.round((target - current) * 100) / 100);
  const progressPercent =
    target > 0 ? Math.min(100, Math.round((current / target) * 10000) / 100) : 0;

  return {
    ...goal,
    remaining,
    progressPercent,
  };
}

async function createSavingsGoal(userId, data) {
  const { workspaceId, name, targetAmount, currentAmount = 0, targetDate = null } = data;

  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const status = currentAmount >= targetAmount ? "COMPLETED" : "ACTIVE";

  const goal = await prisma.savingsGoal.create({
    data: {
      workspaceId,
      name: name.trim(),
      targetAmount,
      currentAmount,
      targetDate,
      status,
    },
  });

  return { status: "SUCCESS", goal: enrichGoal(goal) };
}

async function getWorkspaceSavingsGoals(userId, workspaceId) {
  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return { status: "NOT_FOUND", message: "Workspace not found or access denied" };
  }

  const goals = await prisma.savingsGoal.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
  });

  return { status: "SUCCESS", goals: goals.map(enrichGoal) };
}

async function contributeToSavingsGoal(userId, goalId, { amount, accountId = null }) {
  const existing = await prisma.savingsGoal.findFirst({
    where: {
      id: goalId,
      workspace: {
        members: { some: { userId } },
      },
    },
  });

  if (!existing) {
    return { status: "NOT_FOUND", message: "Savings goal not found or access denied" };
  }

  return prisma.$transaction(async (tx) => {
    if (accountId) {
      const account = await tx.account.findFirst({
        where: { id: accountId, workspaceId: existing.workspaceId },
        select: { id: true },
      });
      if (!account) {
        return { status: "NOT_FOUND", message: "Source account not found in this workspace" };
      }

      await tx.account.update({
        where: { id: accountId },
        data: { balance: { decrement: amount } },
      });

      await tx.transaction.create({
        data: {
          workspaceId: existing.workspaceId,
          accountId,
          createdById: userId,
          type: "EXPENSE",
          amount,
          description: `Savings contribution: ${existing.name}`,
          date: new Date(),
        },
      });
    }

    const nextAmount = Number(existing.currentAmount) + amount;
    const nextStatus =
      nextAmount >= Number(existing.targetAmount) ? "COMPLETED" : existing.status;

    const updated = await tx.savingsGoal.update({
      where: { id: goalId },
      data: {
        currentAmount: nextAmount,
        status: nextStatus,
      },
    });

    return { status: "SUCCESS", goal: enrichGoal(updated) };
  });
}

async function updateSavingsGoal(userId, goalId, updates) {
  const existing = await prisma.savingsGoal.findFirst({
    where: {
      id: goalId,
      workspace: {
        members: { some: { userId } },
      },
    },
  });

  if (!existing) {
    return { status: "NOT_FOUND", message: "Savings goal not found or access denied" };
  }

  const updated = await prisma.savingsGoal.update({
    where: { id: goalId },
    data: updates,
  });

  return { status: "SUCCESS", goal: enrichGoal(updated) };
}

async function deleteSavingsGoal(userId, goalId) {
  const existing = await prisma.savingsGoal.findFirst({
    where: {
      id: goalId,
      workspace: {
        members: { some: { userId } },
      },
    },
    select: { id: true },
  });

  if (!existing) {
    return { status: "NOT_FOUND", message: "Savings goal not found or access denied" };
  }

  await prisma.savingsGoal.delete({ where: { id: goalId } });
  return { status: "SUCCESS", message: "Savings goal deleted successfully" };
}

module.exports = {
  createSavingsGoal,
  getWorkspaceSavingsGoals,
  contributeToSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
};
