/**
 * auth.test.js — Authentication endpoint integration tests
 * Uses supertest against the Express app (no real DB needed — mocked).
 */

const request = require("supertest");

// Mock DB and Redis before requiring the app
jest.mock("../src/config/database", () => ({
  pool: { end: jest.fn() },
  query: jest.fn(),
  getClient: jest.fn(),
  withTransaction: jest.fn((fn) => fn({ query: jest.fn() })),
  checkDatabaseHealth: jest.fn().mockResolvedValue(true),
}));

jest.mock("../src/config/redis", () => ({
  redisClient: { quit: jest.fn(), connect: jest.fn() },
  cacheGet: jest.fn().mockResolvedValue(null),
  cacheSet: jest.fn().mockResolvedValue(true),
  cacheDel: jest.fn().mockResolvedValue(true),
  blacklistToken: jest.fn().mockResolvedValue(true),
  isTokenBlacklisted: jest.fn().mockResolvedValue(false),
  checkRedisHealth: jest.fn().mockResolvedValue(true),
  TTL: { TOKEN_BLACKLIST: 900, REFRESH_TOKEN: 604800 },
}));

jest.mock("../src/models/User", () => ({
  create: jest.fn(),
  findByEmail: jest.fn(),
  findById: jest.fn(),
  verifyPassword: jest.fn(),
  update: jest.fn(),
  deactivate: jest.fn(),
  list: jest.fn(),
}));

const app = require("../src/server");
const User = require("../src/models/User");

describe("POST /api/auth/register", () => {
  it("returns 201 and tokens on valid registration", async () => {
    User.findByEmail.mockResolvedValue(null);
    User.create.mockResolvedValue({
      id: 1,
      full_name: "Test User",
      email: "test@example.com",
      role: "passenger",
    });

    const res = await request(app).post("/api/auth/register").send({
      fullName: "Test User",
      email: "test@example.com",
      password: "Test@1234",
      phone: "07700900000",
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty("accessToken");
    expect(res.body.data).toHaveProperty("refreshToken");
  });

  it("returns 409 if email already exists", async () => {
    User.findByEmail.mockResolvedValue({ id: 1, email: "test@example.com" });

    const res = await request(app).post("/api/auth/register").send({
      fullName: "Test User",
      email: "test@example.com",
      password: "Test@1234",
    });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it("returns 422 for weak password", async () => {
    const res = await request(app).post("/api/auth/register").send({
      fullName: "Test User",
      email: "test@example.com",
      password: "weakpass",
    });

    expect(res.status).toBe(422);
  });

  it("returns 422 for missing fields", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "test@example.com",
    });

    expect(res.status).toBe(422);
  });
});

describe("POST /api/auth/login", () => {
  it("returns 401 for wrong password", async () => {
    User.findByEmail.mockResolvedValue({
      id: 1,
      email: "test@example.com",
      password_hash: "$2b$12$somehashedvalue",
      role: "passenger",
      is_active: true,
    });
    User.verifyPassword.mockResolvedValue(false);

    const res = await request(app).post("/api/auth/login").send({
      email: "test@example.com",
      password: "WrongPass@1",
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 401 for non-existent email", async () => {
    User.findByEmail.mockResolvedValue(null);

    const res = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "Test@1234",
    });

    expect(res.status).toBe(401);
  });

  it("returns 403 for deactivated account", async () => {
    User.findByEmail.mockResolvedValue({
      id: 2,
      email: "banned@example.com",
      password_hash: "hash",
      role: "passenger",
      is_active: false,
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "banned@example.com",
      password: "Test@1234",
    });

    expect(res.status).toBe(403);
  });
});

describe("GET /health", () => {
  it("returns 200 with service status", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty("status");
    expect(res.body).toHaveProperty("services");
  });
});
