const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-tx-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-tx-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let secondToken;
let firstWorkspace;
let secondWorkspace;
let sbiAccount;
let kotakAccount;
let otherUserAccount;
let salaryCategory;
let foodCategory;
let createdIncomeTxId;
let createdExpenseTxId;
let createdTransferTxId;

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Transaction Test User",
        email,
        password: testPassword,
      });

    expect(response.status).toBe(201);
    testUsers.push(response.body.user);
  }

  const login1 = await request(app)
    .post("/api/auth/login")
    .send({ email: firstEmail, password: testPassword });
  expect(login1.status).toBe(200);
  accessToken = login1.body.accessToken;

  const login2 = await request(app)
    .post("/api/auth/login")
    .send({ email: secondEmail, password: testPassword });
  expect(login2.status).toBe(200);
  secondToken = login2.body.accessToken;

  firstWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[0].id },
  });
  secondWorkspace = await prisma.workspace.findFirst({
    where: { createdById: testUsers[1].id },
  });

  const sbiRes = await request(app)
    .post("/api/accounts")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      name: "SBI Savings",
      type: "BANK",
      institution: "SBI",
      accountNumberLast4: "1111",
    });
  expect(sbiRes.status).toBe(201);
  sbiAccount = sbiRes.body.account;

  const kotakRes = await request(app)
    .post("/api/accounts")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      name: "Kotak Savings",
      type: "BANK",
      institution: "Kotak",
      accountNumberLast4: "2222",
    });
  expect(kotakRes.status).toBe(201);
  kotakAccount = kotakRes.body.account;

  const otherAccRes = await request(app)
    .post("/api/accounts")
    .set("Authorization", `Bearer ${secondToken}`)
    .send({
      workspaceId: secondWorkspace.id,
      name: "Other User Bank",
      type: "BANK",
    });
  expect(otherAccRes.status).toBe(201);
  otherUserAccount = otherAccRes.body.account;

  const salaryCatRes = await request(app)
    .post("/api/categories")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      name: "Salary",
      type: "INCOME",
      color: "#16a34a",
    });
  expect(salaryCatRes.status).toBe(201);
  salaryCategory = salaryCatRes.body.data.category;

  const foodCatRes = await request(app)
    .post("/api/categories")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      workspaceId: firstWorkspace.id,
      name: "Food",
      type: "EXPENSE",
      color: "#ef4444",
    });
  expect(foodCatRes.status).toBe(201);
  foodCategory = foodCatRes.body.data.category;
});

afterAll(async () => {
  const userIds = testUsers.map((user) => user.id);

  if (userIds.length > 0) {
    const workspaces = await prisma.workspace.findMany({
      where: { createdById: { in: userIds } },
      select: { id: true },
    });
    const workspaceIds = workspaces.map((w) => w.id);

    if (workspaceIds.length > 0) {
      await prisma.transaction.deleteMany({
        where: { workspaceId: { in: workspaceIds } },
      });
      await prisma.workspace.deleteMany({
        where: { id: { in: workspaceIds } },
      });
    }

    await prisma.user.deleteMany({
      where: { id: { in: userIds } },
    });
  }

  await prisma.$disconnect();
});

describe("Transaction API Integration Tests", () => {
  test("1. Rejects unauthenticated transaction creation", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        type: "INCOME",
        amount: 1000,
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test("2. Creates an INCOME transaction and increments account balance", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        categoryId: salaryCategory.id,
        type: "INCOME",
        amount: 50000,
        description: "Monthly Salary",
        date: "2026-12-01T10:00:00.000Z",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.transaction.type).toBe("INCOME");
    expect(Number(res.body.transaction.amount)).toBe(50000);
    createdIncomeTxId = res.body.transaction.id;

    const updatedSbi = await prisma.account.findUnique({
      where: { id: sbiAccount.id },
    });
    expect(Number(updatedSbi.balance)).toBe(50000);
  });

  test("3. Creates an EXPENSE transaction and decrements account balance", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        categoryId: foodCategory.id,
        type: "EXPENSE",
        amount: 2500.5,
        description: "Groceries",
        date: "2026-12-05T12:00:00.000Z",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(Number(res.body.transaction.amount)).toBe(2500.5);
    createdExpenseTxId = res.body.transaction.id;

    const updatedSbi = await prisma.account.findUnique({
      where: { id: sbiAccount.id },
    });
    expect(Number(updatedSbi.balance)).toBe(47499.5);
  });

  test("4. Creates a TRANSFER transaction and updates both source and destination balances", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        destinationAccountId: kotakAccount.id,
        type: "TRANSFER",
        amount: 10000,
        description: "Transfer to Kotak",
        date: "2026-12-06T09:00:00.000Z",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.transaction.type).toBe("TRANSFER");
    createdTransferTxId = res.body.transaction.id;

    const [updatedSbi, updatedKotak] = await Promise.all([
      prisma.account.findUnique({ where: { id: sbiAccount.id } }),
      prisma.account.findUnique({ where: { id: kotakAccount.id } }),
    ]);

    expect(Number(updatedSbi.balance)).toBe(37499.5);
    expect(Number(updatedKotak.balance)).toBe(10000);
  });

  test("5. Rejects mismatched category type for transaction", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        categoryId: salaryCategory.id,
        type: "EXPENSE",
        amount: 500,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("6. Rejects transfer to the same account", async () => {
    const res = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        destinationAccountId: sbiAccount.id,
        type: "TRANSFER",
        amount: 500,
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("7. Enforces workspace isolation on creation and listing", async () => {
    const createRes = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: otherUserAccount.id,
        type: "EXPENSE",
        amount: 100,
      });
    expect(createRes.status).toBe(404);

    const listRes = await request(app)
      .get(`/api/transactions?workspaceId=${secondWorkspace.id}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(listRes.status).toBe(404);
  });

  test("8. Lists transactions with filtering, search, date range, and pagination", async () => {
    const res = await request(app)
      .get(
        `/api/transactions?workspaceId=${firstWorkspace.id}&type=EXPENSE&search=Grocer&startDate=2026-12-01&endDate=2026-12-31&page=1&limit=10`
      )
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.transactions.length).toBe(1);
    expect(res.body.transactions[0].id).toBe(createdExpenseTxId);
    expect(res.body.pagination.total).toBe(1);
  });

  test("9. Gets a single transaction by ID and blocks unauthorized users", async () => {
    const res = await request(app)
      .get(`/api/transactions/${createdIncomeTxId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body.transaction.id).toBe(createdIncomeTxId);

    const forbiddenRes = await request(app)
      .get(`/api/transactions/${createdIncomeTxId}`)
      .set("Authorization", `Bearer ${secondToken}`);
    expect(forbiddenRes.status).toBe(404);
  });

  test("10. Updates a transaction and recalculates account balances atomically", async () => {
    // Update Groceries expense from 2500.5 to 1500.5
    const res = await request(app)
      .put(`/api/transactions/${createdExpenseTxId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        amount: 1500.5,
        description: "Groceries Updated",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Number(res.body.transaction.amount)).toBe(1500.5);
    expect(res.body.transaction.description).toBe("Groceries Updated");

    const updatedSbi = await prisma.account.findUnique({
      where: { id: sbiAccount.id },
    });
    // 50000 - 1500.5 - 10000 = 38499.5
    expect(Number(updatedSbi.balance)).toBe(38499.5);
  });

  test("11. Deletes a transfer transaction and reverses both account balances", async () => {
    const res = await request(app)
      .delete(`/api/transactions/${createdTransferTxId}`)
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const [updatedSbi, updatedKotak] = await Promise.all([
      prisma.account.findUnique({ where: { id: sbiAccount.id } }),
      prisma.account.findUnique({ where: { id: kotakAccount.id } }),
    ]);

    // 38499.5 + 10000 = 48499.5; Kotak back to 0
    expect(Number(updatedSbi.balance)).toBe(48499.5);
    expect(Number(updatedKotak.balance)).toBe(0);
  });

  test("12. Rejects invalid amount or invalid transaction ID", async () => {
    const invalidAmount = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: sbiAccount.id,
        type: "EXPENSE",
        amount: -50,
      });
    expect(invalidAmount.status).toBe(400);

    const invalidId = await request(app)
      .get("/api/transactions/not-an-id")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(invalidId.status).toBe(400);
  });
});
