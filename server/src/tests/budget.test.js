const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-budget-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-budget-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let secondToken;
let firstWorkspace;
let secondWorkspace;
let account;
let foodCategory;
let salaryCategory;
let createdBudgetId;

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Budget Test User", email, password: testPassword });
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
    .send({ workspaceId: firstWorkspace.id, name: "Main Bank", type: "BANK" });
  account = accRes.body.account;

  const foodRes = await request(app)
    .post("/api/categories")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ workspaceId: firstWorkspace.id, name: "Food", type: "EXPENSE" });
  foodCategory = foodRes.body.data.category;

  const salRes = await request(app)
    .post("/api/categories")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ workspaceId: firstWorkspace.id, name: "Salary", type: "INCOME" });
  salaryCategory = salRes.body.data.category;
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

describe("Budget API Integration Tests", () => {
  test("1. Creates a monthly category budget", async () => {
    const res = await request(app)
      .post("/api/budgets")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        categoryId: foodCategory.id,
        name: "Monthly Food Budget",
        amount: 5000,
        period: "MONTHLY",
        startDate: "2026-12-01T00:00:00.000Z",
        endDate: "2026-12-31T23:59:59.999Z",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.budget.spent).toBe(0);
    expect(res.body.budget.remaining).toBe(5000);
    expect(res.body.budget.alertStatus).toBe("ON_TRACK");
    createdBudgetId = res.body.budget.id;
  });

  test("2. Rejects linking budget to an INCOME category", async () => {
    const res = await request(app)
      .post("/api/budgets")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        categoryId: salaryCategory.id,
        name: "Invalid Budget",
        amount: 2000,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("3. Tracks budget progress and warning/exceeded status from real expenses", async () => {
    await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: account.id,
        categoryId: foodCategory.id,
        type: "EXPENSE",
        amount: 4200,
        description: "Supermarket",
        date: "2026-12-10T10:00:00.000Z",
      });

    const listRes = await request(app)
      .get(`/api/budgets?workspaceId=${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(listRes.status).toBe(200);
    const budget = listRes.body.budgets.find((b) => b.id === createdBudgetId);
    expect(budget.spent).toBe(4200);
    expect(budget.remaining).toBe(800);
    expect(budget.percentUsed).toBe(84);
    expect(budget.alertStatus).toBe("WARNING");
  });

  test("4. Enforces workspace isolation on budgets", async () => {
    const res = await request(app)
      .get(`/api/budgets?workspaceId=${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(404);

    const updateRes = await request(app)
      .put(`/api/budgets/${createdBudgetId}`)
      .set("Authorization", `Bearer ${secondToken}`)
      .send({ amount: 9999 });
    expect(updateRes.status).toBe(404);
  });

  test("5. Updates and deletes a budget", async () => {
    const updateRes = await request(app)
      .put(`/api/budgets/${createdBudgetId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ amount: 6000, name: "Updated Food Budget" });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.budget.name).toBe("Updated Food Budget");
    expect(updateRes.body.budget.remaining).toBe(1800);
    expect(updateRes.body.budget.alertStatus).toBe("ON_TRACK");

    const delRes = await request(app)
      .delete(`/api/budgets/${createdBudgetId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);
  });
});
