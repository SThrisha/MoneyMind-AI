
const prisma = require("../config/db");

async function createAccount(userId, accountData) {
  const {
    workspaceId,
    name,
    type,
    institution,
    accountNumberLast4,
  } = accountData;

  // Confirm that the user belongs to the requested workspace.
  const workspace = await prisma.workspace.findFirst({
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

  if (!workspace) {
    return {
      status: "NOT_FOUND",
      message: "Workspace not found or access denied",
    };
  }

  // Create the account using safe default values.
  const account = await prisma.account.create({
    data: {
      workspaceId,
      name: name.trim(),
      type,
      institution: institution || null,
      accountNumberLast4: accountNumberLast4 || null,
      currency: "INR",
    },
  });

  return {
    status: "SUCCESS",
    account,
  };
}


async function getWorkspaceAccounts(userId, workspaceId) {
  // Verify workspace membership.
  const workspace = await prisma.workspace.findFirst({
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

  if (!workspace) {
    return {
      status: "NOT_FOUND",
      message: "Workspace not found or access denied",
    };
  }

  // Retrieve accounts belonging to this workspace.
  const accounts = await prisma.account.findMany({
    where: {
      workspaceId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return {
    status: "SUCCESS",
    accounts,
  };
}


module.exports = {
  createAccount,
  getWorkspaceAccounts,
};