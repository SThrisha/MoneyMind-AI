
const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-account-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-account-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let firstWorkspace;
let secondWorkspace;

beforeAll(async () => {
  // Register two independent test users.
  for (const email of [firstEmail, secondEmail]) {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Account Test User",
        email,
        password: testPassword,
      });

    expect(response.status).toBe(201);
    testUsers.push(response.body.user);
  }

  // Authenticate as the first user.
  const loginResponse = await request(app)
    .post("/api/auth/login")
    .send({
      email: firstEmail,
      password: testPassword,
    });

  expect(loginResponse.status).toBe(200);
  accessToken = loginResponse.body.accessToken;

  // Find automatically created personal workspaces.
  firstWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[0].id },
  });

  secondWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[1].id },
  });

  expect(firstWorkspace).not.toBeNull();
  expect(secondWorkspace).not.toBeNull();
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

    const workspaceIds = workspaces.map(
      (workspace) => workspace.id
    );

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
        id: { in: userIds },
      },
    });
  }

  await prisma.$disconnect();
});

describe("Account Management", () => {
  test("should create a bank account successfully", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "SBI Savings",
        type: "BANK",
        institution: "State Bank of India",
        accountNumberLast4: "1234",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.account.name).toBe("SBI Savings");
    expect(response.body.account.type).toBe("BANK");
    expect(response.body.account.currency).toBe("INR");
    expect(response.body.account.accountNumberLast4).toBe("1234");
  });

  test("should create a cash account without optional fields", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "My Cash",
        type: "CASH",
      });

    expect(response.status).toBe(201);
    expect(response.body.account.name).toBe("My Cash");
    expect(response.body.account.type).toBe("CASH");
    expect(response.body.account.institution).toBeNull();
    expect(response.body.account.accountNumberLast4).toBeNull();
  });

  test("should reject an invalid account name", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "   ",
        type: "BANK",
      });

    expect(response.status).toBe(400);
  });

  test("should reject an invalid account type", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "Test Account",
        type: "INVALID",
      });

    expect(response.status).toBe(400);
  });

  test("should reject an invalid workspace ID", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: -1,
        name: "Test Account",
        type: "BANK",
      });

    expect(response.status).toBe(400);
  });

  test("should reject access to another user's workspace", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: secondWorkspace.id,
        name: "Unauthorized Account",
        type: "BANK",
      });

    expect(response.status).toBe(404);
  });

  test("should reject an invalid last four digits value", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "Test Account",
        type: "BANK",
        accountNumberLast4: "12AB",
      });

    expect(response.status).toBe(400);
  });

  test("should reject an institution exceeding 100 characters", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "Test Account",
        type: "BANK",
        institution: "A".repeat(101),
      });

    expect(response.status).toBe(400);
  });

  test("should reject unauthenticated requests", async () => {
    const response = await request(app)
      .post("/api/accounts")
      .send({
        workspaceId: firstWorkspace.id,
        name: "Test Account",
        type: "BANK",
      });

    expect(response.status).toBe(401);
  });

  
  // GET workspace accounts tests.

  test("should retrieve accounts belonging to a workspace", async () => {
    const response = await request(app)
      .get(`/api/accounts?workspaceId=${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.accounts)).toBe(true);

    const accountNames = response.body.accounts.map(
      (account) => account.name
    );

    expect(accountNames).toEqual(
      expect.arrayContaining(["SBI Savings", "My Cash"])
    );

    expect(
      response.body.accounts.every(
        (account) => account.workspaceId === firstWorkspace.id
      )
    ).toBe(true);
  });

  test("should reject an invalid workspace ID when listing accounts", async () => {
    const response = await request(app)
      .get("/api/accounts?workspaceId=invalid")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(400);
  });

  test("should reject access to another user's workspace when listing accounts", async () => {
    const response = await request(app)
      .get(`/api/accounts?workspaceId=${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(404);
  });

  test("should return 404 for a nonexistent workspace", async () => {
    const response = await request(app)
      .get("/api/accounts?workspaceId=2147483647")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(404);
  });

  test("should reject unauthenticated account listing requests", async () => {
    const response = await request(app)
      .get(`/api/accounts?workspaceId=${firstWorkspace.id}`);

    expect(response.status).toBe(401);
  });

});
