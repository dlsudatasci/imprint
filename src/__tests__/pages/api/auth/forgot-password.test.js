import { describe, it, expect, vi, beforeEach } from "vitest";
import { createMockReq, createMockRes, createMockCollection, createMockDb } from "@/test-utils/api-helpers";

const mockSendMail = vi.fn().mockResolvedValue({ messageId: "test-id" });
vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("nodemailer", () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: mockSendMail })) },
}));

import { connectToDatabase } from "@/util/mongodb";
import handler from "@/pages/api/auth/forgot-password.js";

function setupMocks({ userExists = true } = {}) {
  const usersCol = createMockCollection({
    findOne: vi.fn().mockResolvedValue(
      userExists ? { email: "user@example.com", username: "testuser", hashedPassword: "hash" } : null
    ),
  });
  const db = createMockDb({ users: usersCol });
  connectToDatabase.mockResolvedValue({ db });
  return { db, usersCol };
}

beforeEach(() => { vi.clearAllMocks(); });

describe("POST /api/auth/forgot-password", () => {
  it("returns 200 when user exists and email is sent", async () => {
    setupMocks();
    const req = createMockReq({ body: { email: "user@example.com" } });
    const res = createMockRes();
    await handler(req, res);
    expect(res._status).toBe(200);
    expect(mockSendMail).toHaveBeenCalledTimes(1);
  });

  it("returns 200 with same message when user does not exist", async () => {
    setupMocks({ userExists: false });
    const req = createMockReq({ body: { email: "nobody@example.com" } });
    const res = createMockRes();
    await handler(req, res);
    expect(res._status).toBe(200);
    expect(mockSendMail).not.toHaveBeenCalled();
  });

  it("stores hashed token on user record", async () => {
    const mocks = setupMocks();
    const req = createMockReq({ body: { email: "user@example.com" } });
    const res = createMockRes();
    await handler(req, res);
    const updateCall = mocks.usersCol.updateOne.mock.calls[0];
    expect(updateCall[0]).toEqual({ email: "user@example.com" });
    expect(updateCall[1].$set).toHaveProperty("resetPasswordToken");
    expect(updateCall[1].$set).toHaveProperty("resetPasswordExpire");
    expect(updateCall[1].$set.resetPasswordToken).toHaveLength(64);
  });

  it("returns 405 for non-POST methods", async () => {
    const req = createMockReq({ method: "GET" });
    const res = createMockRes();
    await handler(req, res);
    expect(res._status).toBe(405);
  });

  it("returns 422 for invalid email", async () => {
    const req = createMockReq({ body: { email: "not-an-email" } });
    const res = createMockRes();
    await handler(req, res);
    expect(res._status).toBe(422);
  });

  it("returns 422 for non-string email", async () => {
    const req = createMockReq({ body: { email: { $gt: "" } } });
    const res = createMockRes();
    await handler(req, res);
    expect(res._status).toBe(422);
  });
});

// Email verification (S9): addresses are compared trimmed and lowercased
describe("POST /api/auth/forgot-password address normalization", () => {
  it("finds the account and sends to the address trimmed and lowercased", async () => {
    const mocks = setupMocks();
    const res = createMockRes();
    await handler(createMockReq({ body: { email: "  User@Example.COM " } }), res);
    expect(res._status).toBe(200);
    expect(mocks.usersCol.findOne).toHaveBeenCalledWith({ email: "user@example.com" });
    expect(mocks.usersCol.updateOne.mock.calls[0][0]).toEqual({ email: "user@example.com" });
    expect(mockSendMail.mock.calls[0][0].to).toBe("user@example.com");
  });
});

describe("POST /api/auth/forgot-password for a Google account", () => {
  it("sends nothing and gives the same answer: a password would lock the person out of Google sign-in", async () => {
    const mocks = setupMocks();
    mocks.usersCol.findOne.mockResolvedValue({ email: "user@example.com", username: "testuser" });
    const res = createMockRes();
    await handler(createMockReq({ body: { email: "user@example.com" } }), res);
    expect(res._status).toBe(200);
    expect(res._json.message).toBe("If that email exists, a reset link has been sent.");
    expect(mockSendMail).not.toHaveBeenCalled();
    expect(mocks.usersCol.updateOne).not.toHaveBeenCalled();
  });
});
