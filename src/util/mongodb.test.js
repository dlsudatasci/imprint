import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const connect = vi.fn();
const created = vi.fn();
vi.mock("mongodb", () => ({
  MongoClient: class {
    constructor(uri) { created(uri); }
    connect() { return connect(); }
    db(name) { return { name }; }
  },
}));

beforeEach(() => {
  vi.resetModules();
  connect.mockReset().mockResolvedValue(undefined);
  created.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("connectToDatabase", () => {
  it("can be imported with no database set, as the production build does, and says what is missing on use", async () => {
    vi.stubEnv("MONGODB_URI", "");
    vi.stubEnv("MONGODB_DB", "");
    const { connectToDatabase } = await import("./mongodb");
    await expect(connectToDatabase()).rejects.toThrow("MONGODB_URI and MONGODB_DB");
    expect(created).not.toHaveBeenCalled();
  });

  it("shares one connection, and tries again after a failed one", async () => {
    vi.stubEnv("MONGODB_URI", "mongodb://db");
    vi.stubEnv("MONGODB_DB", "imprint");
    const { connectToDatabase } = await import("./mongodb");
    connect.mockRejectedValueOnce(new Error("down"));
    await expect(connectToDatabase()).rejects.toThrow("down");
    const [a, b] = await Promise.all([connectToDatabase(), connectToDatabase()]);
    expect(a).toBe(b);
    expect(a.db).toEqual({ name: "imprint" });
    expect(created.mock.calls).toEqual([["mongodb://db"], ["mongodb://db"]]);
  });
});
