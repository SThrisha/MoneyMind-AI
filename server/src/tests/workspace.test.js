
const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-workspace-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-workspace-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let firstWorkspace;
let secondWorkspace;
let memberTestWorkspace;

beforeAll(async () => {
  // Create two independent test users.
  for (const email of [firstEmail, secondEmail]) {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Workspace Test User",
        email,
        password: testPassword,
      });

    expect(response.status).toBe(201);
    testUsers.push(response.body.user);
  }

  // Log in as the first user.
  const loginResponse = await request(app)
    .post("/api/auth/login")
    .send({
      email: firstEmail,
      password: testPassword,
    });

  expect(loginResponse.status).toBe(200);
  accessToken = loginResponse.body.accessToken;

  // Find each user's automatically created personal workspace.
  firstWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[0].id },
  });

  secondWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[1].id },
  });

  expect(firstWorkspace).not.toBeNull();
  expect(secondWorkspace).not.toBeNull();

  const sharedWorkspaceResponse = await request(app)
  .post("/api/workspaces")
  .set("Authorization", `Bearer ${accessToken}`)
  .send({
    name: "Member Test Workspace",
    type: "SHARED",
  });

expect(sharedWorkspaceResponse.status).toBe(201);

memberTestWorkspace = sharedWorkspaceResponse.body.workspace;
});

afterAll(async () => {
  const userIds = testUsers.map((user) => user.id);

  if (userIds.length > 0) {
    const workspaces = await prisma.workspace.findMany({
      where: {
        createdById: { in: userIds },
      },
      select: { id: true },
    });

    const workspaceIds = workspaces.map((workspace) => workspace.id);

    if (workspaceIds.length > 0) {
      await prisma.transaction.deleteMany({
        where: {
          workspaceId: { in: workspaceIds },
          createdById: { in: userIds },
        },
      });

      await prisma.workspace.deleteMany({
        where: {
          id: { in: workspaceIds },
          createdById: { in: userIds },
        },
      });
    }

    await prisma.user.deleteMany({
      where: {
        OR: testUsers.map((user) => ({
          id: user.id,
          email: user.email,
        })),
      },
    });
  }

  await prisma.$disconnect();
});

describe("Workspace Integration Tests", () => {
  test("1. Unauthenticated requests are rejected", async () => {
    const response = await request(app)
      .get("/api/workspaces");

    expect(response.status).toBe(401);
  });

  test("2. Authenticated users can retrieve their workspaces", async () => {
    const response = await request(app)
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.workspaces)).toBe(true);
  });

  test("3. User receives their personal workspace and OWNER role", async () => {
    const response = await request(app)
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`);

    const workspace = response.body.workspaces.find(
      (item) => item.id === firstWorkspace.id
    );

    expect(workspace).toBeDefined();
    expect(workspace.type).toBe("PERSONAL");
    expect(workspace.role).toBe("OWNER");
  });

  test("4. Unrelated users' workspaces are not visible", async () => {
    const response = await request(app)
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`);

    const unrelatedWorkspace = response.body.workspaces.find(
      (item) => item.id === secondWorkspace.id
    );

    expect(unrelatedWorkspace).toBeUndefined();
  });

  test("5. Workspace response contains the expected fields", async () => {
    const response = await request(app)
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`);

    const workspace = response.body.workspaces.find(
      (item) => item.id === firstWorkspace.id
    );

    expect(workspace).toBeDefined();
    expect(workspace).toHaveProperty("id");
    expect(workspace).toHaveProperty("name");
    expect(workspace).toHaveProperty("type");
    expect(workspace).toHaveProperty("createdAt");
    expect(workspace).toHaveProperty("role");
  });

  
  test("6. Unauthenticated users cannot create workspaces", async () => {
    const response = await request(app)
      .post("/api/workspaces")
      .send({ name: "Unauthorized Workspace" });

    expect(response.status).toBe(401);
  });

  test("7. Authenticated users can create shared workspaces", async () => {
    const response = await request(app)
      .post("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Family Finance" });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.workspace.name).toBe("Family Finance");
    expect(response.body.workspace.type).toBe("SHARED");
    expect(response.body.workspace.role).toBe("OWNER");

    const membership = await prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: response.body.workspace.id,
          userId: testUsers[0].id,
        },
      },
    });

    expect(membership).not.toBeNull();
    expect(membership.role).toBe("OWNER");
  });

  test("8. Workspace creation rejects a missing name", async () => {
    const response = await request(app)
      .post("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test("9. Workspace creation rejects an empty name", async () => {
    const response = await request(app)
      .post("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "   " });

    expect(response.status).toBe(400);
  });

  test("10. Workspace creation rejects names longer than 100 characters", async () => {
    const response = await request(app)
      .post("/api/workspaces")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "A".repeat(101) });

    expect(response.status).toBe(400);
  });



  test("11. Unauthenticated users cannot retrieve workspace details", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}`);

    expect(response.status).toBe(401);
  });

  test("12. Workspace members can retrieve workspace details", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.workspace.id).toBe(firstWorkspace.id);
    expect(response.body.workspace.name).toBe(firstWorkspace.name);
    expect(response.body.workspace.type).toBe("PERSONAL");
  });

  test("13. Workspace details include membership information", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    const workspace = response.body.workspace;

    expect(workspace.role).toBe("OWNER");
    expect(Array.isArray(workspace.members)).toBe(true);
    expect(workspace.members.length).toBeGreaterThan(0);

    const owner = workspace.members.find(
      (member) => member.userId === testUsers[0].id
    );

    expect(owner).toBeDefined();
    expect(owner.role).toBe("OWNER");
    expect(owner.user.id).toBe(testUsers[0].id);
    expect(owner.user.name).toBe("Workspace Test User");
  });

  test("14. Non-members cannot retrieve another user's workspace", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test("15. Invalid workspace IDs are rejected", async () => {
    const response = await request(app)
      .get("/api/workspaces/invalid")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });



  test("OWNER can update workspace name", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Updated Personal Workspace" });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.workspace.name).toBe("Updated Personal Workspace");
    expect(response.body.workspace.role).toBe("OWNER");
  });

  test("ADMIN can update workspace name", async () => {
    await prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: firstWorkspace.id,
          userId: testUsers[0].id,
        },
      },
      data: { role: "ADMIN" },
    });

    try {
      const response = await request(app)
        .patch(`/api/workspaces/${firstWorkspace.id}`)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ name: "Admin Updated Workspace" });

      expect(response.status).toBe(200);
      expect(response.body.workspace.name).toBe("Admin Updated Workspace");
      expect(response.body.workspace.role).toBe("ADMIN");
    } finally {
      await prisma.workspaceMember.update({
        where: {
          workspaceId_userId: {
            workspaceId: firstWorkspace.id,
            userId: testUsers[0].id,
          },
        },
        data: { role: "OWNER" },
      });
    }
  });

  test("MEMBER cannot update workspace name", async () => {
    await prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: firstWorkspace.id,
          userId: testUsers[0].id,
        },
      },
      data: { role: "MEMBER" },
    });

    try {
      const response = await request(app)
        .patch(`/api/workspaces/${firstWorkspace.id}`)
        .set("Authorization", `Bearer ${accessToken}`)
        .send({ name: "Member Attempted Update" });

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    } finally {
      await prisma.workspaceMember.update({
        where: {
          workspaceId_userId: {
            workspaceId: firstWorkspace.id,
            userId: testUsers[0].id,
          },
        },
        data: { role: "OWNER" },
      });
    }
  });

  test("Non-member cannot update another workspace", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Unauthorized Update" });

    expect(response.status).toBe(404);
  });

  test("Rejects invalid workspace ID when updating", async () => {
    const response = await request(app)
      .patch("/api/workspaces/invalid")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Updated Workspace" });

    expect(response.status).toBe(400);
  });

  test("Rejects unauthenticated workspace update", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${firstWorkspace.id}`)
      .send({ name: "Updated Workspace" });

    expect(response.status).toBe(401);
  });

  test("Rejects workspace update without a name", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({});

    expect(response.status).toBe(400);
  });

  test("Rejects empty workspace name during update", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "   " });

    expect(response.status).toBe(400);
  });

  test("Rejects workspace name longer than 100 characters", async () => {
    const response = await request(app)
      .patch(`/api/workspaces/${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "A".repeat(101) });

    expect(response.status).toBe(400);
  });


    test("OWNER can view workspace members", async () => {
    await prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId: firstWorkspace.id,
          userId: testUsers[1].id,
        },
      },
      update: { role: "MEMBER" },
      create: {
        workspaceId: firstWorkspace.id,
        userId: testUsers[1].id,
        role: "MEMBER",
      },
    });

    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}/members`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.members)).toBe(true);
    expect(response.body.members.length).toBe(2);
  });

  test("ADMIN can view workspace members", async () => {
    await prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: firstWorkspace.id,
          userId: testUsers[0].id,
        },
      },
      data: { role: "ADMIN" },
    });

    try {
      const response = await request(app)
        .get(`/api/workspaces/${firstWorkspace.id}/members`)
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    } finally {
      await prisma.workspaceMember.update({
        where: {
          workspaceId_userId: {
            workspaceId: firstWorkspace.id,
            userId: testUsers[0].id,
          },
        },
        data: { role: "OWNER" },
      });
    }
  });

  test("MEMBER can view workspace members", async () => {
    await prisma.workspaceMember.update({
      where: {
        workspaceId_userId: {
          workspaceId: firstWorkspace.id,
          userId: testUsers[0].id,
        },
      },
      data: { role: "MEMBER" },
    });

    try {
      const response = await request(app)
        .get(`/api/workspaces/${firstWorkspace.id}/members`)
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    } finally {
      await prisma.workspaceMember.update({
        where: {
          workspaceId_userId: {
            workspaceId: firstWorkspace.id,
            userId: testUsers[0].id,
          },
        },
        data: { role: "OWNER" },
      });
    }
  });

  test("Non-members cannot view workspace members", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${secondWorkspace.id}/members`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test("Rejects invalid workspace ID when retrieving members", async () => {
    const response = await request(app)
      .get("/api/workspaces/invalid/members")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test("Rejects unauthenticated workspace member requests", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}/members`);

    expect(response.status).toBe(401);
  });

  test("Workspace member response contains correct information", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}/members`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);

    const owner = response.body.members.find(
      (member) => member.userId === testUsers[0].id
    );

    expect(owner).toBeDefined();
    expect(owner.name).toBe("Workspace Test User");
    expect(owner.email).toBe(firstEmail);
    expect(owner.role).toBe("OWNER");
    expect(owner).toHaveProperty("joinedAt");
  });

  test("Workspace member response never exposes password hashes", async () => {
    const response = await request(app)
      .get(`/api/workspaces/${firstWorkspace.id}/members`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);

    for (const member of response.body.members) {
      expect(member).not.toHaveProperty("password");
      expect(member).not.toHaveProperty("passwordHash");
    }
  });
  

  test("OWNER can add an existing user as MEMBER", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: secondEmail,
      role: "MEMBER",
    });

  expect(response.status).toBe(201);
});


test("Added member appears in workspace members list", async () => {
  const response = await request(app)
    .get(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`);

  expect(response.status).toBe(200);
  expect(response.body.success).toBe(true);
  expect(response.body.members).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        userId: testUsers[1].id,
        email: secondEmail,
        role: "MEMBER",
      }),
    ])
  );
});


test("Adding an existing member again returns conflict", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: secondEmail,
      role: "MEMBER",
    });

  expect(response.status).toBe(409);
});

test("Adding an unregistered email returns not found", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: `unknown-${crypto.randomUUID()}@example.com`,
      role: "MEMBER",
    });

  expect(response.status).toBe(404);
});

test("Unauthenticated users cannot add workspace members", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .send({
      email: secondEmail,
      role: "MEMBER",
    });

  expect(response.status).toBe(401);
});

test("Invalid workspace ID is rejected when adding members", async () => {
  const response = await request(app)
    .post("/api/workspaces/invalid/members")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: secondEmail,
      role: "MEMBER",
    });

  expect(response.status).toBe(400);
  expect(response.body.success).toBe(false);
});

test("Invalid email is rejected when adding members", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: "invalid-email",
      role: "MEMBER",
    });

  expect(response.status).toBe(400);
  expect(response.body.success).toBe(false);
});


test("Invalid member role is rejected", async () => {
  const response = await request(app)
    .post(`/api/workspaces/${memberTestWorkspace.id}/members`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      email: secondEmail,
      role: "OWNER",
    });

  expect(response.status).toBe(400);
  expect(response.body.success).toBe(false);
});


});
