import { describe, it, expect, vi, afterEach } from "vitest";
import { askActiveSession } from "./activeSession";

afterEach(() => vi.unstubAllGlobals());

describe("askActiveSession", () => {
  it("shares one request between calls made at the same time, and asks again later", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ isExistingSession: true }) })));
    const [a, b] = await Promise.all([askActiveSession(), askActiveSession()]);
    expect(a).toEqual({ ok: true, status: 200, data: { isExistingSession: true } });
    expect(b).toBe(a);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/api/annotationGet", expect.objectContaining({ method: "POST", body: "{}" }));
    await askActiveSession();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("gives null data for an answer that is not JSON, and can be asked again after no connection", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 502, json: async () => { throw new SyntaxError("<"); } })));
    expect(await askActiveSession()).toEqual({ ok: false, status: 502, data: null });
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(askActiveSession()).rejects.toThrow("Failed to fetch");
    expect((await askActiveSession()).status).toBe(502);
  });
});
