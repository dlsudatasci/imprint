// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { writeSession, writeTutorialFlag, readSessionData, readTutorialFlag, readReachedCount, writeReachedCount } from "@/util/sessionCache";
import { syncCachedSession } from "./syncCachedSession";

// The dashboard and navbar must not trust a saved copy of a session finished on another device
const batch = (...ids) => ({ imgRecords: ids.map((_id) => ({ _id })) });
const server = (body, ok = true) => { globalThis.fetch = vi.fn(async () => ({ ok, json: async () => body })); };

beforeEach(() => {
  window.localStorage.clear();
  writeSession({ total: 2, current: 2, data: batch("a", "b") });
});

describe("syncCachedSession", () => {
  it("keeps a saved copy that is still the current session", async () => {
    server({ isExistingSession: true, currentCount: 1, ...batch("a", "b") });
    expect(await syncCachedSession()).toEqual({ active: true, current: 2, total: 2 });
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/annotationGet", expect.objectContaining({ body: "{}" }));
  });

  it("does not put back a copy cleared while the server was answering", async () => {
    server({ isExistingSession: true, currentCount: 3, ...batch("a", "b") });
    const asked = syncCachedSession();
    window.localStorage.clear();
    expect(await asked).toEqual({ active: false });
    expect(readSessionData()).toBeNull();
  });

  it("clears a saved copy of a session that ended elsewhere", async () => {
    server({ imgRecords: [] });
    expect(await syncCachedSession()).toEqual({ active: false });
    expect(readSessionData()).toBeNull();
  });

  it("puts the current session in place of another one", async () => {
    writeTutorialFlag(true);
    server({ isExistingSession: true, currentCount: 3, ...batch("c", "d", "e") });
    expect(await syncCachedSession()).toEqual({ active: true, current: 3, total: 3 });
    expect(readSessionData().imgRecords.map((i) => i._id)).toEqual(["c", "d", "e"]);
    expect(readTutorialFlag()).toBe(false);
  });

  // The furthest image reached comes with the replacing session, never the old one's
  it("takes the furthest image reached from the replacing session", async () => {
    writeReachedCount(2);
    server({ isExistingSession: true, currentCount: 1, reachedCount: 3, ...batch("c", "d", "e") });
    await syncCachedSession();
    expect(readReachedCount()).toBe(3);
    server({ isExistingSession: true, currentCount: 2, ...batch("f", "g", "h") });
    await syncCachedSession();
    expect(readReachedCount()).toBe(2);
  });

  it("changes nothing when the server cannot be asked", async () => {
    server({}, false);
    expect(await syncCachedSession()).toBeNull();
    globalThis.fetch = vi.fn(async () => { throw new Error("offline"); });
    expect(await syncCachedSession()).toBeNull();
    expect(readSessionData()).not.toBeNull();
  });
});
