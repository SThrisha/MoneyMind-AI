
const request = require("supertest");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const {
  hashToken,
} = require("../utils/tokenUtils");

// Generate a unique email for every test run.
const testEmail = `jest-auth-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

let testUser;
let accessToken;
let refreshToken;
let oldRefreshToken;


// Register a test user before running the tests.
beforeAll(async () => {
  const response = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Jest Test User",
      email: testEmail,
      password: testPassword,
    });

  expect(response.status).toBe(201);

  testUser = response.body.user;

  // Verify password hashing.
  const storedUser = await prisma.user.findUnique({
    where: { id: testUser.id },
  });

  expect(storedUser).not.toBeNull();
  expect(storedUser.password).not.toBe(testPassword);
  expect(
    await bcrypt.compare(testPassword, storedUser.password)
  ).toBe(true);

  // Verify personal workspace creation.
  const workspace = await prisma.workspace.findFirst({
    where: { createdById: testUser.id },
  });

  expect(workspace).not.toBeNull();
  expect(workspace.type).toBe("PERSONAL");

  // Verify OWNER membership.
  const membership = await prisma.workspaceMember.findFirst({
    where: {
      userId: testUser.id,
      workspaceId: workspace.id,
    },
  });

  expect(membership).not.toBeNull();
  expect(membership.role).toBe("OWNER");
});

afterAll(async () => {
  if (testUser) {
    // Find only workspaces created by this test user.
    const workspaces = await prisma.workspace.findMany({
      where: { createdById: testUser.id },
      select: { id: true },
    });

    const workspaceIds = workspaces.map((workspace) => workspace.id);

    // Transactions must be removed before deleting accounts
    // because account relationships use onDelete: Restrict.
    if (workspaceIds.length > 0) {
      await prisma.transaction.deleteMany({
        where: {
          workspaceId: { in: workspaceIds },
          createdById: testUser.id,
        },
      });

      // Delete only workspaces owned by this test user.
      // Dependent records cascade according to the schema.
      await prisma.workspace.deleteMany({
        where: {
          id: { in: workspaceIds },
          createdById: testUser.id,
        },
      });
    }

    // Delete only the unique test user.
    await prisma.user.deleteMany({
      where: {
        id: testUser.id,
        email: testEmail,
      },
    });
  }

  await prisma.$disconnect();
});

describe("Authentication Integration Tests", () => {
  test("1. Registration succeeds", async () => {
    expect(testUser).toBeDefined();
    expect(testUser.email).toBe(testEmail);
  });

  test("2. Duplicate registration is rejected", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Duplicate User",
        email: testEmail,
        password: testPassword,
      });

    expect(response.status).toBe(409);
  });

  test("3. Login succeeds with valid credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: testEmail,
        password: testPassword,
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.accessToken).toBeDefined();
    expect(response.body.refreshToken).toBeDefined();

    accessToken = response.body.accessToken;
    refreshToken = response.body.refreshToken;
  });

  test("4. Login rejects invalid credentials", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({
        email: testEmail,
        password: "WrongPassword123!",
      });

    expect(response.status).toBe(401);
  });

  test("5. Protected /me endpoint returns authenticated user", async () => {
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(testEmail);
  });

  test("6. /me rejects missing access token", async () => {
    const response = await request(app)
      .get("/api/auth/me");

    expect(response.status).toBe(401);
  });

  test("7. Refresh token succeeds", async () => {
    oldRefreshToken = refreshToken;
    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken });

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toBeDefined();
    expect(response.body.refreshToken).toBeDefined();

    accessToken = response.body.accessToken;
    refreshToken = response.body.refreshToken;
  });

  test("8. Refresh token rotation rejects the old token", async () => {
    const oldToken = oldRefreshToken;

    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: oldToken });

    expect(response.status).toBe(401);
  });

  test("9. New refresh token remains valid after rotation", async () => {
    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken });

    expect(response.status).toBe(200);

    refreshToken = response.body.refreshToken;
    accessToken = response.body.accessToken;
  });

  test("10. Missing refresh token returns HTTP 400", async () => {
    const response = await request(app)
      .post("/api/auth/refresh")
      .send({});

    expect(response.status).toBe(400);
  });

  test("11. Malformed refresh token returns HTTP 401", async () => {
    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: "invalid.token.value" });

    expect(response.status).toBe(401);
  });

  test("12. Expired JWT refresh token returns HTTP 401", async () => {
    const expiredToken = jwt.sign(
      { userId: testUser.id },
      process.env.JWT_REFRESH_SECRET,
      { expiresIn: -10 }
    );

    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken: expiredToken });

    expect(response.status).toBe(401);
  });

 test("13. Database-expired refresh token returns HTTP 401", async () => {
  const loginResponse = await request(app)
    .post("/api/auth/login")
    .send({
      email: testEmail,
      password: testPassword,
    });

  expect(loginResponse.status).toBe(200);
  expect(loginResponse.body.refreshToken).toBeDefined();

  const expiredDbToken = loginResponse.body.refreshToken;

  await prisma.refreshToken.update({
    where: {
      tokenHash: hashToken(expiredDbToken),
    },
    data: {
      expiresAt: new Date(Date.now() - 60_000),
    },
  });

  const response = await request(app)
    .post("/api/auth/refresh")
    .send({ refreshToken: expiredDbToken });

  expect(response.status).toBe(401);
});

  test("14. Logout succeeds", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });

  test("15. Logged-out refresh token is rejected", async () => {
    const response = await request(app)
      .post("/api/auth/refresh")
      .send({ refreshToken });

    expect(response.status).toBe(401);
  });

  test("16. Reusing logged-out token for logout is rejected", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken });

    expect(response.status).toBe(401);
  });

  test("17. Missing logout refresh token returns HTTP 400", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .send({});

    expect(response.status).toBe(400);
  });

  test("18. Logout rejects malformed refresh token", async () => {
    const response = await request(app)
      .post("/api/auth/logout")
      .send({ refreshToken: "invalid.token.value" });

    expect(response.status).toBe(401);
  });
});
