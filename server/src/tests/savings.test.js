const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-savings-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-savings-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let secondToken;
let firstWorkspace;
let secondWorkspace;
let account;
let createdGoalId;

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Savings Test User", email, password: testPassword });
    expect(res.status).toBe(201);
    testUsers.push(res.body.user);
  }

  const login1 = await request(app)
    .post("/api/auth/login")
    .send({ email: firstEmail, password: testPassword });
  accessToken = login1.body.accessToken;

  const login2 = await request(app)
    .post("/api/auth/login")
    .send({ email: secondEmail, password: testPassword });
  secondToken = login2.body.accessToken;

  firstWorkspace = await prisma.workspace.findFirst({ where: { createdById: testUsers[0].id } });
  secondWorkspace = await prisma.workspace.findFirst({ where: { createdById: testUsers[1].id } });

  const accRes = await request(app)
    .post("/api/accounts")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ workspaceId: firstWorkspace.id, name: "Savings Bank", type: "BANK" });
  account = accRes.body.account;

  await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      accountId: account.id,
      type: "INCOME",
      amount: 20000,
      description: "Initial Deposit",
    });
});

afterAll(async () => {
  const userIds = testUsers.map((u) => u.id);
  if (userIds.length > 0) {
    const workspaces = await prisma.workspace.findMany({
      where: { createdById: { in: userIds } },
      select: { id: true },
    });
    const workspaceIds = workspaces.map((w) => w.id);
    if (workspaceIds.length > 0) {
      await prisma.transaction.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
      await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    }
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  await prisma.$disconnect();
});

describe("Savings Goal API Integration Tests", () => {
  test("1. Creates a savings goal", async () => {
    const res = await request(app)
      .post("/api/savings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        name: "Emergency Fund",
        targetAmount: 10000,
        targetDate: "2027-06-01T00:00:00.000Z",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.goal.remaining).toBe(10000);
    expect(res.body.goal.progressPercent).toBe(0);
    expect(res.body.goal.status).toBe("ACTIVE");
    createdGoalId = res.body.goal.id;
  });

  test("2. Contributes to a savings goal with account deduction and marks COMPLETED when target reached", async () => {
    const res1 = await request(app)
      .post(`/api/savings/${createdGoalId}/contribute`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ amount: 4000, accountId: account.id });

    expect(res1.status).toBe(200);
    expect(Number(res1.body.goal.currentAmount)).toBe(4000);
    expect(res1.body.goal.remaining).toBe(6000);
    expect(res1.body.goal.progressPercent).toBe(40);
    expect(res1.body.goal.status).toBe("ACTIVE");

    const accAfter1 = await prisma.account.findUnique({ where: { id: account.id } });
    expect(Number(accAfter1.balance)).toBe(16000);

    const res2 = await request(app)
      .post(`/api/savings/${createdGoalId}/contribute`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ amount: 6000 });

    expect(res2.status).toBe(200);
    expect(Number(res2.body.goal.currentAmount)).toBe(10000);
    expect(res2.body.goal.remaining).toBe(0);
    expect(res2.body.goal.progressPercent).toBe(100);
    expect(res2.body.goal.status).toBe("COMPLETED");
  });

  test("3. Lists savings goals and enforces workspace isolation", async () => {
    const listRes = await request(app)
      .get(`/api/savings?workspaceId=${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.goals.length).toBe(1);

    const forbiddenRes = await request(app)
      .get(`/api/savings?workspaceId=${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(forbiddenRes.status).toBe(404);

    const forbiddenContrib = await request(app)
      .post(`/api/savings/${createdGoalId}/contribute`)
      .set("Authorization", `Bearer ${secondToken}`)
      .send({ amount: 500 });
    expect(forbiddenContrib.status).toBe(404);
  });

  test("4. Updates and deletes a savings goal", async () => {
    const updateRes = await request(app)
      .put(`/api/savings/${createdGoalId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ name: "Emergency Fund 2027", status: "PAUSED" });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.goal.name).toBe("Emergency Fund 2027");
    expect(updateRes.body.goal.status).toBe("PAUSED");

    const delRes = await request(app)
      .delete(`/api/savings/${createdGoalId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);
  });
});
