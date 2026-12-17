
const request = require("supertest");
const crypto = require("crypto");
const app = require("../app");
const prisma = require("../config/db");

describe("Category API Tests", () => {
  const password = "TestPassword123!";

  let user1;
  let user2;
  let accessToken;
  let workspace1;
  let workspace2;

  const createdUserIds = [];

  const registerUser = async () => {
    const email = `jest-category-${crypto.randomUUID()}@example.com`;

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Category Test User",
        email,
        password,
      });

    expect(response.status).toBe(201);

    createdUserIds.push(response.body.user.id);

    return response.body.user;
  };

  const loginUser = async (email) => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email, password });

    expect(response.status).toBe(200);

    return response.body.accessToken;
  };

  beforeAll(async () => {
    user1 = await registerUser();
    user2 = await registerUser();

    accessToken = await loginUser(user1.email);

    workspace1 = await prisma.workspace.findFirst({
      where: {
        createdById: user1.id,
        type: "PERSONAL",
      },
    });

    workspace2 = await prisma.workspace.findFirst({
      where: {
        createdById: user2.id,
        type: "PERSONAL",
      },
    });

    expect(workspace1).not.toBeNull();
    expect(workspace2).not.toBeNull();
  });

  afterAll(async () => {
    const workspaceIds = [workspace1?.id, workspace2?.id].filter(Boolean);

    if (workspaceIds.length > 0) {
      await prisma.category.deleteMany({
        where: {
          workspaceId: { in: workspaceIds },
        },
      });
    }

    if (createdUserIds.length > 0) {
      await prisma.workspace.deleteMany({
        where: {
          createdById: { in: createdUserIds },
        },
      });

      await prisma.user.deleteMany({
        where: {
          id: { in: createdUserIds },
        },
      });
    }

    await prisma.$disconnect();
  });

  describe("POST /api/categories", () => {
    test("should create an income category", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace1.id,
          name: "Salary",
          type: "INCOME",
          color: "#22AA88",
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);

      const category = await prisma.category.findFirst({
        where: {
          workspaceId: workspace1.id,
          name: "Salary",
        },
      });

      expect(category).not.toBeNull();
      expect(category.type).toBe("INCOME");
    });

    test("should create an expense category", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace1.id,
          name: "Food",
          type: "EXPENSE",
          color: "#FF6633",
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });

    test("should create a custom category", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace1.id,
          name: "Travel",
          type: "EXPENSE",
          color: "#3366FF",
        });

      expect(response.status).toBe(201);

      const category = await prisma.category.findFirst({
        where: {
          workspaceId: workspace1.id,
          name: "Travel",
        },
      });

      expect(category).not.toBeNull();
    });

    test("should reject an invalid category type", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace1.id,
          name: "Invalid",
          type: "OTHER",
        });

      expect(response.status).toBe(400);
    });

    test("should reject missing required fields", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace1.id,
          name: "Missing Type",
        });

      expect(response.status).toBe(400);
    });

    test("should reject unauthenticated requests", async () => {
      const response = await request(app)
        .post("/api/categories")
        .send({
          workspaceId: workspace1.id,
          name: "Unauthorized",
          type: "EXPENSE",
        });

      expect(response.status).toBe(401);
    });

    test("should reject users without workspace access", async () => {
      const response = await request(app)
        .post("/api/categories")
        .set("Authorization", `Bearer ${accessToken}`)
        .send({
          workspaceId: workspace2.id,
          name: "Unauthorized Workspace Category",
          type: "EXPENSE",
        });

      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/categories/:workspaceId", () => {
    test("should retrieve workspace categories", async () => {
      const response = await request(app)
        .get(`/api/categories/${workspace1.id}`)
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);

      expect(response.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: "Salary" }),
          expect.objectContaining({ name: "Food" }),
          expect.objectContaining({ name: "Travel" }),
        ])
      );
    });

    test("should reject access to another user's workspace", async () => {
      const response = await request(app)
        .get(`/api/categories/${workspace2.id}`)
        .set("Authorization", `Bearer ${accessToken}`);

      expect(response.status).toBe(404);
    });

    test("should reject unauthenticated listing requests", async () => {
      const response = await request(app)
        .get(`/api/categories/${workspace1.id}`);

      expect(response.status).toBe(401);
    });
  });
});
