
const prisma = require("../config/db");

async function createCategory(userId, categoryData) {
  const {
    workspaceId,
    name,
    type,
    color,
  } = categoryData;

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

  // Create category.
  const category = await prisma.category.create({
    data: {
      workspaceId,
      name: name.trim(),
      type,
      color: color || null,
    },
  });

  return {
    status: "SUCCESS",
    category,
  };
}

async function getWorkspaceCategories(userId, workspaceId) {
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

  // Retrieve workspace categories.
  const categories = await prisma.category.findMany({
    where: {
      workspaceId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  return {
    status: "SUCCESS",
    categories,
  };
}

module.exports = {
  createCategory,
  getWorkspaceCategories,
};
