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
    select: {
      id: true,
    },
  });
}

async function applyBalanceChange(tx, { type, accountId, destinationAccountId, amount }, multiplier = 1) {
  const delta = Number(amount) * multiplier;

  if (type === "INCOME") {
    await tx.account.update({
      where: { id: accountId },
      data: {
        balance: {
          increment: delta,
        },
      },
    });
  } else if (type === "EXPENSE") {
    await tx.account.update({
      where: { id: accountId },
      data: {
        balance: {
          decrement: delta,
        },
      },
    });
  } else if (type === "TRANSFER") {
    await tx.account.update({
      where: { id: accountId },
      data: {
        balance: {
          decrement: delta,
        },
      },
    });

    if (destinationAccountId) {
      await tx.account.update({
        where: { id: destinationAccountId },
        data: {
          balance: {
            increment: delta,
          },
        },
      });
    }
  }
}

async function validateTransactionReferences(
  tx,
  workspaceId,
  { type, accountId, destinationAccountId, categoryId }
) {
  const sourceAccount = await tx.account.findFirst({
    where: {
      id: accountId,
      workspaceId,
    },
    select: { id: true },
  });

  if (!sourceAccount) {
    return {
      status: "NOT_FOUND",
      message: "Source account not found in this workspace",
    };
  }

  if (type === "TRANSFER") {
    if (!destinationAccountId) {
      return {
        status: "BAD_REQUEST",
        message: "Destination account is required for transfers",
      };
    }

    if (destinationAccountId === accountId) {
      return {
        status: "BAD_REQUEST",
        message: "Source and destination accounts must be different",
      };
    }

    const destAccount = await tx.account.findFirst({
      where: {
        id: destinationAccountId,
        workspaceId,
      },
      select: { id: true },
    });

    if (!destAccount) {
      return {
        status: "NOT_FOUND",
        message: "Destination account not found in this workspace",
      };
    }
  }

  if (categoryId !== undefined && categoryId !== null) {
    if (type === "TRANSFER") {
      return {
        status: "BAD_REQUEST",
        message: "Transfers cannot be assigned to a category",
      };
    }

    const category = await tx.category.findFirst({
      where: {
        id: categoryId,
        workspaceId,
      },
      select: {
        id: true,
        type: true,
      },
    });

    if (!category) {
      return {
        status: "NOT_FOUND",
        message: "Category not found in this workspace",
      };
    }

    if (category.type !== type) {
      return {
        status: "BAD_REQUEST",
        message: `Category type (${category.type}) does not match transaction type (${type})`,
      };
    }
  }

  return { status: "OK" };
}

const transactionInclude = {
  account: {
    select: {
      id: true,
      name: true,
      type: true,
      balance: true,
      currency: true,
    },
  },
  destinationAccount: {
    select: {
      id: true,
      name: true,
      type: true,
      balance: true,
      currency: true,
    },
  },
  category: {
    select: {
      id: true,
      name: true,
      type: true,
      color: true,
    },
  },
  createdBy: {
    select: {
      id: true,
      name: true,
    },
  },
};

async function createTransaction(userId, transactionData) {
  const {
    workspaceId,
    accountId,
    destinationAccountId = null,
    categoryId = null,
    type,
    amount,
    description = null,
    date,
  } = transactionData;

  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return {
      status: "NOT_FOUND",
      message: "Workspace not found or access denied",
    };
  }

  return prisma.$transaction(async (tx) => {
    const validation = await validateTransactionReferences(tx, workspaceId, {
      type,
      accountId,
      destinationAccountId,
      categoryId,
    });

    if (validation.status !== "OK") {
      return validation;
    }

    await applyBalanceChange(tx, {
      type,
      accountId,
      destinationAccountId,
      amount,
    });

    const transaction = await tx.transaction.create({
      data: {
        workspaceId,
        accountId,
        destinationAccountId: type === "TRANSFER" ? destinationAccountId : null,
        categoryId: type === "TRANSFER" ? null : categoryId,
        createdById: userId,
        type,
        amount,
        description,
        date: date || new Date(),
      },
      include: transactionInclude,
    });

    return {
      status: "SUCCESS",
      transaction,
    };
  });
}

async function getWorkspaceTransactions(userId, filters) {
  const {
    workspaceId,
    accountId,
    categoryId,
    type,
    search,
    startDate,
    endDate,
    page = 1,
    limit = 20,
  } = filters;

  const workspace = await verifyWorkspaceMembership(userId, workspaceId);
  if (!workspace) {
    return {
      status: "NOT_FOUND",
      message: "Workspace not found or access denied",
    };
  }

  const where = {
    workspaceId,
  };

  if (accountId) {
    where.OR = [
      { accountId },
      { destinationAccountId: accountId },
    ];
  }

  if (categoryId) {
    where.categoryId = categoryId;
  }

  if (type) {
    where.type = type;
  }

  if (search) {
    where.description = {
      contains: search,
      ...(process.env.NODE_ENV === "production" ? { mode: "insensitive" } : {}),
    };
  }

  if (startDate || endDate) {
    where.date = {};
    if (startDate) {
      where.date.gte = startDate;
    }
    if (endDate) {
      where.date.lte = endDate;
    }
  }

  const skip = (page - 1) * limit;

  const [transactions, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: transactionInclude,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.transaction.count({ where }),
  ]);

  return {
    status: "SUCCESS",
    transactions,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function getTransactionById(userId, transactionId) {
  const transaction = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      workspace: {
        members: {
          some: {
            userId,
          },
        },
      },
    },
    include: transactionInclude,
  });

  if (!transaction) {
    return {
      status: "NOT_FOUND",
      message: "Transaction not found or access denied",
    };
  }

  return {
    status: "SUCCESS",
    transaction,
  };
}

async function updateTransaction(userId, transactionId, updates) {
  const existing = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      workspace: {
        members: {
          some: {
            userId,
          },
        },
      },
    },
  });

  if (!existing) {
    return {
      status: "NOT_FOUND",
      message: "Transaction not found or access denied",
    };
  }

  const nextType = updates.type ?? existing.type;
  const nextAccountId = updates.accountId ?? existing.accountId;
  const nextDestinationAccountId =
    nextType === "TRANSFER"
      ? updates.destinationAccountId !== undefined
        ? updates.destinationAccountId
        : existing.destinationAccountId
      : null;
  const nextCategoryId =
    nextType === "TRANSFER"
      ? null
      : updates.categoryId !== undefined
        ? updates.categoryId
        : existing.categoryId;
  const nextAmount = updates.amount ?? Number(existing.amount);
  const nextDescription =
    updates.description !== undefined
      ? updates.description
      : existing.description;
  const nextDate = updates.date ?? existing.date;

  return prisma.$transaction(async (tx) => {
    const validation = await validateTransactionReferences(
      tx,
      existing.workspaceId,
      {
        type: nextType,
        accountId: nextAccountId,
        destinationAccountId: nextDestinationAccountId,
        categoryId: nextCategoryId,
      }
    );

    if (validation.status !== "OK") {
      return validation;
    }

    // Reverse old transaction balance impact
    await applyBalanceChange(
      tx,
      {
        type: existing.type,
        accountId: existing.accountId,
        destinationAccountId: existing.destinationAccountId,
        amount: existing.amount,
      },
      -1
    );

    // Apply new transaction balance impact
    await applyBalanceChange(
      tx,
      {
        type: nextType,
        accountId: nextAccountId,
        destinationAccountId: nextDestinationAccountId,
        amount: nextAmount,
      },
      1
    );

    const transaction = await tx.transaction.update({
      where: { id: transactionId },
      data: {
        type: nextType,
        accountId: nextAccountId,
        destinationAccountId: nextDestinationAccountId,
        categoryId: nextCategoryId,
        amount: nextAmount,
        description: nextDescription,
        date: nextDate,
      },
      include: transactionInclude,
    });

    return {
      status: "SUCCESS",
      transaction,
    };
  });
}

async function deleteTransaction(userId, transactionId) {
  const existing = await prisma.transaction.findFirst({
    where: {
      id: transactionId,
      workspace: {
        members: {
          some: {
            userId,
          },
        },
      },
    },
  });

  if (!existing) {
    return {
      status: "NOT_FOUND",
      message: "Transaction not found or access denied",
    };
  }

  return prisma.$transaction(async (tx) => {
    await applyBalanceChange(
      tx,
      {
        type: existing.type,
        accountId: existing.accountId,
        destinationAccountId: existing.destinationAccountId,
        amount: existing.amount,
      },
      -1
    );

    await tx.transaction.delete({
      where: { id: transactionId },
    });

    return {
      status: "SUCCESS",
      message: "Transaction deleted successfully",
    };
  });
}

module.exports = {
  createTransaction,
  getWorkspaceTransactions,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
};
