const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-ai-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-ai-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let firstWorkspace;
let secondWorkspace;
let account;
let foodCategory;

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "AI Test User", email, password: testPassword });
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
    .send({ workspaceId: firstWorkspace.id, name: "Main Bank", type: "BANK" });
  account = accRes.body.account;

  const foodRes = await request(app)
    .post("/api/categories")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({ workspaceId: firstWorkspace.id, name: "Dining", type: "EXPENSE" });
  foodCategory = foodRes.body.data.category;

  await request(app)
    .post("/api/transactions")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      accountId: account.id,
      type: "INCOME",
      amount: 60000,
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
      amount: 30000,
      description: "Dining out",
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

describe("AI Financial Assistant API Tests", () => {
  test("1. Answers spending question with accurate database facts", async () => {
    const res = await request(app)
      .post("/api/ai/ask")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        question: "How much did I spend this month?",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.facts.currentMonth.expenses).toBe(30000);
    expect(res.body.facts.currentMonth.income).toBe(60000);
    expect(res.body.facts.topCategories[0].name).toBe("Dining");
    expect(res.body.answer).toContain("30,000");
    expect(res.body.suggestions.length).toBeGreaterThan(0);
    expect(res.body.disclaimer).toBeTruthy();
  });

  test("2. Enforces workspace isolation on AI assistant", async () => {
    const res = await request(app)
      .post("/api/ai/ask")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: secondWorkspace.id,
        question: "Give me a summary of my financial situation.",
      });

    expect(res.status).toBe(404);
  });

  test("3. Rejects empty or unauthenticated AI questions", async () => {
    const unauth = await request(app)
      .post("/api/ai/ask")
      .send({ workspaceId: firstWorkspace.id, question: "Summary" });
    expect(unauth.status).toBe(401);

    const empty = await request(app)
      .post("/api/ai/ask")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ workspaceId: firstWorkspace.id, question: "   " });
    expect(empty.status).toBe(400);
  });
});
