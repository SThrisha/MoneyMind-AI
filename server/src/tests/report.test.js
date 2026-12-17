const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-report-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-report-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let firstWorkspace;
let secondWorkspace;
let account;
let foodCategory;
let salaryCategory;

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Report Test User", email, password: testPassword });
    expect(res.status).toBe(201);
    testUsers.push(res.body.user);
  }

  const login1 = await request(app)
    .post("/api/auth/login")
    .send({ email: firstEmail, password: testPassword });
  accessToken = login1.body.accessToken;

  firstWorkspace = await prisma.workspace.findFirst({ where: { createdById: testUsers[0].id } });
  secondWorkspace = await prisma.workspace.findFirst({ where: { createdById: testUsers[1].id } });

  const accRes = await request(app)
    .post("/api/accounts")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ workspaceId: firstWorkspace.id, name: "SBI Bank", type: "BANK" });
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

  await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      accountId: account.id,
      categoryId: salaryCategory.id,
      type: "INCOME",
      amount: 40000,
      description: "Salary",
    });

  await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      accountId: account.id,
      categoryId: foodCategory.id,
      type: "EXPENSE",
      amount: 5000,
      description: "Groceries",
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

describe("Reports and Analytics API Integration Tests", () => {
  test("1. Returns real dashboard analytics for authorized workspace", async () => {
    const res = await request(app)
      .get(`/api/reports/dashboard?workspaceId=${firstWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.dashboard.summary.totalBalance).toBe(35000);
    expect(res.body.dashboard.summary.totalIncome).toBe(40000);
    expect(res.body.dashboard.summary.totalExpenses).toBe(5000);
    expect(res.body.dashboard.summary.monthlySavings).toBe(35000);
    expect(res.body.dashboard.categoryBreakdown.length).toBe(1);
    expect(res.body.dashboard.monthlyTrends.length).toBe(6);
  });

  test("2. Returns period financial report summary", async () => {
    const res = await request(app)
      .get(`/api/reports/summary?workspaceId=${firstWorkspace.id}&period=monthly`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.report.totals.income).toBe(40000);
    expect(res.body.report.totals.expenses).toBe(5000);
    expect(res.body.report.totals.netSavings).toBe(35000);
    expect(res.body.report.byAccount.length).toBe(1);
  });

  test("3. Exports financial report as CSV", async () => {
    const res = await request(app)
      .get(`/api/reports/export?workspaceId=${firstWorkspace.id}&period=monthly`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.text).toContain("Date,Type,Account,Destination Account,Category,Description,Amount");
    expect(res.text).toContain("Groceries");
  });

  test("4. Enforces workspace isolation on reports", async () => {
    const res = await request(app)
      .get(`/api/reports/dashboard?workspaceId=${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(404);
  });
});
