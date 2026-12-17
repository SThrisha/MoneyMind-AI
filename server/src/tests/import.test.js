const request = require("supertest");
const crypto = require("crypto");

const app = require("../app");
const prisma = require("../config/db");

const firstEmail = `jest-import-1-${crypto.randomUUID()}@example.com`;
const secondEmail = `jest-import-2-${crypto.randomUUID()}@example.com`;
const testPassword = "TestPassword123!";

const testUsers = [];
let accessToken;
let firstWorkspace;
let secondWorkspace;
let account;

const sampleCsv = [
  "Date,Description,Debit,Credit",
  "2026-12-01,Salary Deposit,,50000",
  "2026-12-02,Grocery Store,1200,",
  "2026-12-02,Grocery Store,1200,",
  "bad-date,Broken Row,abc,",
].join("\n");

beforeAll(async () => {
  for (const email of [firstEmail, secondEmail]) {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "Import Test User", email, password: testPassword });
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
    .send({ workspaceId: firstWorkspace.id, name: "Kotak Bank", type: "BANK" });
  account = accRes.body.account;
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

describe("CSV Bank Statement Import API Tests", () => {
  test("1. Previews CSV with auto-detected columns, validation errors, and duplicate detection", async () => {
    const res = await request(app)
      .post("/api/imports/preview")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: account.id,
        csvText: sampleCsv,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.preview.summary.totalRows).toBe(4);
    expect(res.body.preview.summary.validRows).toBe(3);
    expect(res.body.preview.summary.invalidRows).toBe(1);
    expect(res.body.preview.summary.duplicateRows).toBe(1);
  });

  test("2. Commits valid non-duplicate rows and updates account balance atomically", async () => {
    const res = await request(app)
      .post("/api/imports/commit")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: account.id,
        csvText: sampleCsv,
        skipDuplicates: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.importResult.importedCount).toBe(2);
    expect(res.body.importResult.skippedDuplicates).toBe(1);
    expect(res.body.importResult.invalidCount).toBe(1);
    expect(res.body.importResult.updatedBalance).toBe(48800);
  });

  test("3. Detects duplicates against already-imported database transactions", async () => {
    const res = await request(app)
      .post("/api/imports/preview")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: firstWorkspace.id,
        accountId: account.id,
        csvText: "Date,Description,Debit,Credit\n2026-12-01,Salary Deposit,,50000",
      });

    expect(res.status).toBe(200);
    expect(res.body.preview.summary.duplicateRows).toBe(1);
  });

  test("4. Enforces workspace isolation on CSV imports", async () => {
    const res = await request(app)
      .post("/api/imports/preview")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        workspaceId: secondWorkspace.id,
        accountId: account.id,
        csvText: sampleCsv,
      });

    expect(res.status).toBe(404);
  });
});
