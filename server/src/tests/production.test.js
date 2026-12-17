const request = require("supertest");
const { validateProductionEnv } = require("../config/env");

describe("Production Environment Validation", () => {
  const validProdEnv = {
    NODE_ENV: "production",
    DATABASE_PROVIDER: "postgresql",
    POSTGRES_DATABASE_URL: "postgresql://appuser:s3cur3pass@db.example.supabase.co:5432/postgres?sslmode=require",
    JWT_ACCESS_SECRET: "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
    JWT_REFRESH_SECRET: "z9y8x7w6v5u4t3s2r1q0p9o8n7m6l5k4",
    PORT: "10000",
  };

  test("skips production checks in development and test", () => {
    expect(() => validateProductionEnv({ NODE_ENV: "development" })).not.toThrow();
    expect(() => validateProductionEnv({ NODE_ENV: "test" })).not.toThrow();
  });

  test("passes with a valid production configuration", () => {
    expect(() => validateProductionEnv(validProdEnv)).not.toThrow();
  });

  test("requires DATABASE_PROVIDER=postgresql in production", () => {
    expect(() =>
      validateProductionEnv({ ...validProdEnv, DATABASE_PROVIDER: "" })
    ).toThrow(/DATABASE_PROVIDER/);
    expect(() =>
      validateProductionEnv({ ...validProdEnv, DATABASE_PROVIDER: "mysql" })
    ).toThrow(/DATABASE_PROVIDER/);
  });

  test("rejects missing, invalid, or placeholder POSTGRES_DATABASE_URL without leaking it", () => {
    const badUrl = "postgresql://USER:PASSWORD@HOST:5432/postgres?sslmode=require";
    let caught;
    try {
      validateProductionEnv({ ...validProdEnv, POSTGRES_DATABASE_URL: badUrl });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeDefined();
    expect(caught.message).toMatch(/POSTGRES_DATABASE_URL/);
    expect(caught.message).not.toContain("PASSWORD");

    expect(() =>
      validateProductionEnv({ ...validProdEnv, POSTGRES_DATABASE_URL: "" })
    ).toThrow(/POSTGRES_DATABASE_URL/);
    expect(() =>
      validateProductionEnv({ ...validProdEnv, POSTGRES_DATABASE_URL: "mysql://u:p@host:3306/db" })
    ).toThrow(/POSTGRES_DATABASE_URL/);
  });

  test("rejects missing, short, placeholder, or identical JWT secrets without leaking them", () => {
    const shortSecret = "short-secret";
    let caught;
    try {
      validateProductionEnv({ ...validProdEnv, JWT_ACCESS_SECRET: shortSecret });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeDefined();
    expect(caught.message).toMatch(/JWT_ACCESS_SECRET/);
    expect(caught.message).not.toContain(shortSecret);

    expect(() =>
      validateProductionEnv({
        ...validProdEnv,
        JWT_ACCESS_SECRET: "replace_with_access_secret",
      })
    ).toThrow(/JWT_ACCESS_SECRET/);

    expect(() =>
      validateProductionEnv({
        ...validProdEnv,
        JWT_REFRESH_SECRET: "your-very-long-placeholder-secret",
      })
    ).toThrow(/JWT_REFRESH_SECRET/);

    expect(() =>
      validateProductionEnv({
        ...validProdEnv,
        JWT_REFRESH_SECRET: validProdEnv.JWT_ACCESS_SECRET,
      })
    ).toThrow(/must be different/);
  });

  test("rejects invalid PORT values in production", () => {
    expect(() =>
      validateProductionEnv({ ...validProdEnv, PORT: "0" })
    ).toThrow(/PORT/);
    expect(() =>
      validateProductionEnv({ ...validProdEnv, PORT: "70000" })
    ).toThrow(/PORT/);
    expect(() =>
      validateProductionEnv({ ...validProdEnv, PORT: "abc" })
    ).toThrow(/PORT/);
  });
});

describe("Database Provider Selection", () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
    jest.resetModules();
  });

  test("selects PostgreSQL client in production when DATABASE_PROVIDER=postgresql", () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      DATABASE_PROVIDER: "postgresql",
    };

    let loadedClient;
    jest.isolateModules(() => {
      jest.doMock("../../generated/postgresql", () => ({
        PrismaClient: jest.fn(() => ({ provider: "postgresql" })),
      }));
      jest.doMock("@prisma/client", () => ({
        PrismaClient: jest.fn(() => ({ provider: "mysql" })),
      }));
      loadedClient = require("../config/db");
    });

    expect(loadedClient.provider).toBe("postgresql");
  });

  test("rejects missing or mysql provider in production", () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "production",
      DATABASE_PROVIDER: "mysql",
    };

    expect(() => {
      jest.isolateModules(() => {
        require("../config/db");
      });
    }).toThrow(/DATABASE_PROVIDER/);
  });

  test("selects MySQL client in test/development and rejects postgresql", () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "development",
      DATABASE_PROVIDER: "",
    };

    let loadedClient;
    jest.isolateModules(() => {
      jest.doMock("@prisma/client", () => ({
        PrismaClient: jest.fn(() => ({ provider: "mysql" })),
      }));
      loadedClient = require("../config/db");
    });
    expect(loadedClient.provider).toBe("mysql");

    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      DATABASE_PROVIDER: "postgresql",
    };
    expect(() => {
      jest.isolateModules(() => {
        require("../config/db");
      });
    }).toThrow(/DATABASE_PROVIDER/);
  });
});

describe("Production CORS and Health Endpoints", () => {
  const originalEnv = process.env;

  afterEach(() => {
    process.env = originalEnv;
    jest.resetModules();
  });

  function loadAppWithMockDb({ nodeEnv = "production", corsOrigin = "", dbQueryImpl }) {
    process.env = {
      ...originalEnv,
      NODE_ENV: nodeEnv,
      DATABASE_PROVIDER: nodeEnv === "production" ? "postgresql" : "mysql",
      CORS_ORIGIN: corsOrigin,
    };

    let isolatedApp;
    jest.isolateModules(() => {
      jest.doMock("../config/db", () => ({
        $queryRaw: dbQueryImpl || jest.fn().mockResolvedValue([{ "?column?": 1 }]),
      }));
      isolatedApp = require("../app");
    });
    return isolatedApp;
  }

  test("fails closed in production when CORS_ORIGIN is empty", async () => {
    const prodApp = loadAppWithMockDb({ nodeEnv: "production", corsOrigin: "" });

    const browserRes = await request(prodApp)
      .get("/api/health")
      .set("Origin", "https://untrusted.example.com");

    expect(browserRes.status).toBe(200);
    expect(browserRes.headers["access-control-allow-origin"]).toBeUndefined();
  });

  test("allows only configured origins in production", async () => {
    const prodApp = loadAppWithMockDb({
      nodeEnv: "production",
      corsOrigin: "https://app.example.com, https://admin.example.com",
    });

    const allowedRes = await request(prodApp)
      .get("/api/health")
      .set("Origin", "https://app.example.com");
    expect(allowedRes.headers["access-control-allow-origin"]).toBe("https://app.example.com");

    const blockedRes = await request(prodApp)
      .get("/api/health")
      .set("Origin", "https://evil.example.com");
    expect(blockedRes.headers["access-control-allow-origin"]).toBeUndefined();
  });

  test("health endpoints return safe responses without leaking secrets or stack traces", async () => {
    const prodApp = loadAppWithMockDb({ nodeEnv: "production" });

    const rootRes = await request(prodApp).get("/");
    expect(rootRes.status).toBe(200);
    expect(rootRes.body).toEqual({
      success: true,
      message: "Welcome to MoneyMind-AI API",
    });

    const healthRes = await request(prodApp).get("/api/health");
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({
      success: true,
      message: "MoneyMind-AI API is running",
    });

    const dbRes = await request(prodApp).get("/api/health/db");
    expect(dbRes.status).toBe(200);
    expect(dbRes.body).toEqual({
      success: true,
      message: "Database connection successful",
      database: "PostgreSQL",
    });
  });

  test("GET /api/health/db returns 503 without credentials or stack trace on DB failure", async () => {
    const prodApp = loadAppWithMockDb({
      nodeEnv: "production",
      dbQueryImpl: jest.fn().mockRejectedValue(new Error("postgresql://secret:pass@host/db failed")),
    });

    const consoleSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const res = await request(prodApp).get("/api/health/db");
    consoleSpy.mockRestore();

    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      success: false,
      message: "Database connection failed",
    });
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain("secret");
    expect(serialized).not.toContain("postgresql://");
  });
});
