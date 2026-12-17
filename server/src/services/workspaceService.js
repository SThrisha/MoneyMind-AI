
const prisma = require("../config/db");

async function getUserWorkspaces(userId) {
  const memberships = await prisma.workspaceMember.findMany({
    where: {
      userId,
    },
    select: {
      role: true,
      workspace: {
        select: {
          id: true,
          name: true,
          type: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      joinedAt: "asc",
    },
  });

  return memberships.map((membership) => ({
    ...membership.workspace,
    role: membership.role,
  }));
}

async function createSharedWorkspace(userId, name) {
  return prisma.$transaction(async (tx) => {
    const workspace = await tx.workspace.create({
      data: {
        name,
        type: "SHARED",
        createdById: userId,
      },
    });

    const membership = await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId,
        role: "OWNER",
      },
    });

    return {
      id: workspace.id,
      name: workspace.name,
      type: workspace.type,
      createdAt: workspace.createdAt,
      role: membership.role,
    };
  });
}

async function getWorkspaceDetails(userId, workspaceId) {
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
      name: true,
      type: true,
      createdAt: true,
      members: {
        select: {
          userId: true,
          role: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy: {
          joinedAt: "asc",
        },
      },
    },
  });

  if (!workspace) {
    return null;
  }

  const currentMembership = workspace.members.find(
    (member) => member.userId === userId
  );

  return {
    ...workspace,
    role: currentMembership.role,
  };
}


async function updateWorkspace(userId, workspaceId, name) {
  return prisma.$transaction(async (tx) => {
    const membership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
      select: {
        role: true,
      },
    });

    if (!membership) {
      return {
        status: "NOT_FOUND",
      };
    }

    if (!["OWNER", "ADMIN"].includes(membership.role)) {
      return {
        status: "FORBIDDEN",
      };
    }

    const workspace = await tx.workspace.update({
      where: {
        id: workspaceId,
      },
      data: {
        name,
      },
      select: {
        id: true,
        name: true,
        type: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return {
      status: "SUCCESS",
      workspace: {
        ...workspace,
        role: membership.role,
      },
    };
  });
}


async function getWorkspaceMembers(userId, workspaceId) {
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
      members: {
        select: {
          userId: true,
          role: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          joinedAt: "asc",
        },
      },
    },
  });

  if (!workspace) {
    return null;
  }

  return workspace.members.map((member) => ({
    userId: member.userId,
    name: member.user.name,
    email: member.user.email,
    role: member.role,
    joinedAt: member.joinedAt,
  }));
}


async function addWorkspaceMember(
  requesterId,
  workspaceId,
  email,
  role = "MEMBER"
) {
  return prisma.$transaction(async (tx) => {
    // 1. Verify the requester's membership and permissions.
    const requesterMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: requesterId,
        },
      },
      select: {
        role: true,
        workspace: {
          select: {
            type: true,
          },
        },
      },
    });

    if (!requesterMembership) {
      return { status: "NOT_FOUND" };
    }

    if (!["OWNER", "ADMIN"].includes(requesterMembership.role)) {
      return { status: "FORBIDDEN" };
    }

    // 2. Only shared workspaces support additional members.
    if (requesterMembership.workspace.type !== "SHARED") {
      return { status: "PERSONAL_WORKSPACE" };
    }

    // 3. ADMIN can add MEMBER only.
    if (
      requesterMembership.role === "ADMIN" &&
      role !== "MEMBER"
    ) {
      return { status: "FORBIDDEN" };
    }

    // 4. Find the existing registered user.
    const user = await tx.user.findUnique({
      where: {
        email: email.toLowerCase(),
      },
      select: {
        id: true,
        name: true,
        email: true,
      },
    });

    if (!user) {
      return { status: "USER_NOT_FOUND" };
    }

    // 5. Prevent duplicate membership.
    const existingMembership = await tx.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: user.id,
        },
      },
    });

    if (existingMembership) {
      return { status: "ALREADY_MEMBER" };
    }

    // 6. Create the membership.
    const membership = await tx.workspaceMember.create({
      data: {
        workspaceId,
        userId: user.id,
        role,
      },
      select: {
        userId: true,
        role: true,
        joinedAt: true,
      },
    });

    return {
      status: "SUCCESS",
      member: {
        ...membership,
        name: user.name,
        email: user.email,
      },
    };
  });
}

module.exports = {
  getUserWorkspaces,
  createSharedWorkspace,
  getWorkspaceDetails,
  updateWorkspace,
  getWorkspaceMembers,
  addWorkspaceMember,
};
