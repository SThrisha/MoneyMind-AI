const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const user1Email = `jest-e2e-1-${crypto.randomUUID()}@example.com`;
const user2Email = `jest-e2e-2-${crypto.randomUUID()}@example.com`;
const password = "E2ePassword123!";
const createdUserIds = [];

afterAll(async () => {
  if (createdUserIds.length > 0) {
    const workspaces = await prisma.workspace.findMany({
      where: { createdById: { in: createdUserIds } },
      select: { id: true },
    });
    const workspaceIds = workspaces.map((w) => w.id);
    if (workspaceIds.length > 0) {
      await prisma.transaction.deleteMany({ where: { workspaceId: { in: workspaceIds } } });
      await prisma.workspace.deleteMany({ where: { id: { in: workspaceIds } } });
    }
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  }
  await prisma.$disconnect();
});

describe("End-to-End MoneyMind-AI User Journey", () => {
  test("Completes full personal & shared finance journey with strict workspace isolation", async () => {
    // 1. Register user 1 and user 2
    const reg1 = await request(app)
      .post("/api/auth/register")
      .send({ name: "E2E Primary", email: user1Email, password });
    expect(reg1.status).toBe(201);
    createdUserIds.push(reg1.body.user.id);

    const reg2 = await request(app)
      .post("/api/auth/register")
      .send({ name: "E2E Secondary", email: user2Email, password });
    expect(reg2.status).toBe(201);
    createdUserIds.push(reg2.body.user.id);

    // 2. Login
    const login1 = await request(app)
      .post("/api/auth/login")
      .send({ email: user1Email, password });
    expect(login1.status).toBe(200);
    const token1 = login1.body.accessToken;

    const login2 = await request(app)
      .post("/api/auth/login")
      .send({ email: user2Email, password });
    const token2 = login2.body.accessToken;

    // 3. Get personal workspace
    const wsRes = await request(app)
      .get("/api/workspaces")
      .set("Authorization", `Bearer ${token1}`);
    expect(wsRes.status).toBe(200);
    const personalWs = wsRes.body.workspaces[0];

    // 4. Add bank account
    const accRes = await request(app)
      .post("/api/accounts")
      .set("Authorization", `Bearer ${token1}`)
      .send({ workspaceId: personalWs.id, name: "HDFC Salary", type: "BANK", institution: "HDFC" });
    expect(accRes.status).toBe(201);
    const account = accRes.body.account;

    // 5. Add categories
    const salCat = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token1}`)
      .send({ workspaceId: personalWs.id, name: "Salary", type: "INCOME" });
    const rentCat = await request(app)
      .post("/api/categories")
      .set("Authorization", `Bearer ${token1}`)
      .send({ workspaceId: personalWs.id, name: "Rent", type: "EXPENSE" });

    // 6. Create income & expense
    await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        workspaceId: personalWs.id,
        accountId: account.id,
        categoryId: salCat.body.data.category.id,
        type: "INCOME",
        amount: 80000,
        description: "December Salary",
      });

    await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        workspaceId: personalWs.id,
        accountId: account.id,
        categoryId: rentCat.body.data.category.id,
        type: "EXPENSE",
        amount: 20000,
        description: "Apartment Rent",
      });

    // 7. Verify updated account balance (80000 - 20000 = 60000)
    const accList = await request(app)
      .get(`/api/accounts?workspaceId=${personalWs.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(Number(accList.body.accounts[0].balance)).toBe(60000);

    // 8. Create budget
    const budgetRes = await request(app)
      .post("/api/budgets")
      .set("Authorization", `Bearer ${token1}`)
      .send({
        workspaceId: personalWs.id,
        categoryId: rentCat.body.data.category.id,
        name: "Housing Budget",
        amount: 25000,
      });
    expect(budgetRes.status).toBe(201);
    expect(budgetRes.body.budget.remaining).toBe(5000);

    // 9. Create savings goal and contribute
    const goalRes = await request(app)
      .post("/api/savings")
      .set("Authorization", `Bearer ${token1}`)
      .send({ workspaceId: personalWs.id, name: "Laptop Fund", targetAmount: 50000 });
    expect(goalRes.status).toBe(201);

    const contribRes = await request(app)
      .post(`/api/savings/${goalRes.body.goal.id}/contribute`)
      .set("Authorization", `Bearer ${token1}`)
      .send({ amount: 10000 });
    expect(contribRes.status).toBe(200);
    expect(contribRes.body.goal.progressPercent).toBe(20);

    // 10. Dashboard analytics
    const dashRes = await request(app)
      .get(`/api/reports/dashboard?workspaceId=${personalWs.id}`)
      .set("Authorization", `Bearer ${token1}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.dashboard.summary.totalBalance).toBe(60000);
    expect(dashRes.body.dashboard.summary.monthlySavings).toBe(60000);

    // 11. Financial report
    const repRes = await request(app)
      .get(`/api/reports/summary?workspaceId=${personalWs.id}&period=monthly`)
      .set("Authorization", `Bearer ${token1}`);
    expect(repRes.status).toBe(200);
    expect(repRes.body.report.totals.income).toBe(80000);

    // 12. AI Assistant
    const aiRes = await request(app)
      .post("/api/ai/ask")
      .set("Authorization", `Bearer ${token1}`)
      .send({ workspaceId: personalWs.id, question: "How much did I spend this month?" });
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.facts.currentMonth.expenses).toBe(20000);

    // 13. Shared workspace creation & isolation check
    const sharedRes = await request(app)
      .post("/api/workspaces")
      .set("Authorization", `Bearer ${token1}`)
      .send({ name: "Shared Household" });
    expect(sharedRes.status).toBe(201);

    const isolatedDash = await request(app)
      .get(`/api/reports/dashboard?workspaceId=${personalWs.id}`)
      .set("Authorization", `Bearer ${token2}`);
    expect(isolatedDash.status).toBe(404);
  });
});
