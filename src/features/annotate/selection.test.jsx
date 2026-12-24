// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readSessionData, readTotalCount, readCurrentCount } from "@/util/sessionCache";

const reload = vi.fn();
const replace = vi.fn();
const push = vi.fn();
vi.mock("next/router", () => ({ useRouter: () => ({ reload, replace, push }) }));
vi.mock("next/link", () => ({ default: ({ children }) => children }));
const prefetch = vi.hoisted(() => vi.fn());
vi.mock("./imagePrefetch", () => ({ prefetchImages: prefetch }));

import AnnotationSessionSelection, { STORAGE_FAILED } from "./selection";

/**
 * Starting a session: the length recorded is the images the server served,
 * which can be fewer than chosen when the pool runs short. Recording the size
 * chosen pointed the last position past the end.
 */
let root;
let host;

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

function serve(served) {
  globalThis.fetch = vi.fn(async (_url, init) => {
    const body = JSON.parse(init.body);
    if (!body.annotationTotalCount) return { ok: true, json: async () => ({ imgRecords: [], sessionSizes: [10, 25, 50], isAnnotator: true }) };
    const imgRecords = Array.from({ length: served }, (_, i) => ({ imageID: i + 1, url: `/corpus-images/${i + 1}.jpg` }));
    return { ok: true, json: async () => ({ imgRecords, isExistingSession: false, isAnnotator: true }) };
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  reload.mockClear();
  replace.mockClear();
  prefetch.mockClear();
  host = document.createElement("main");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function start(size, props = {}) {
  await act(async () => {
    root.render(<AnnotationSessionSelection {...props} />);
  });
  const option = [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(String(size)));
  await act(async () => option.click());
  const startButton = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Start Session");
  await act(async () => startButton.click());
}

describe("starting a session", () => {
  it("records the images served as the session's length when the pool runs short", async () => {
    serve(49);
    await start(50);
    expect(globalThis.fetch).toHaveBeenLastCalledWith("/api/annotationGet", expect.objectContaining({ body: JSON.stringify({ annotationTotalCount: 50 }) }));
    expect(readTotalCount()).toBe(49);
    expect(readCurrentCount()).toBe(1);
    expect(readSessionData().imgRecords).toHaveLength(49);
    expect(reload).toHaveBeenCalled();
  });

  it("records the size chosen when every image is served", async () => {
    serve(50);
    await start(50);
    expect(readTotalCount()).toBe(50);
  });

  it("reloads without onStarted, as before, with the moving-between-images flag and no prefetch", async () => {
    serve(10);
    await start(10);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("isNavigatingImages")).toBe("true");
    expect(prefetch).not.toHaveBeenCalled();
  });
});

// A session starts without a page reload
describe("starting a session with onStarted", () => {
  it("writes the cache as before, then hands the batch over once, with no reload and no flag", async () => {
    serve(10);
    const onStarted = vi.fn();
    await start(10, { onStarted });
    expect(onStarted).toHaveBeenCalledTimes(1);
    const [json] = onStarted.mock.calls[0];
    expect(json.imgRecords).toHaveLength(10);
    expect(readTotalCount()).toBe(10);
    expect(readCurrentCount()).toBe(1);
    expect(readSessionData()).toEqual(json);
    expect(reload).not.toHaveBeenCalled();
    // A stale flag would skip the next cold-visit check
    expect(window.sessionStorage.getItem("isNavigatingImages")).toBeNull();
  });

  it("starts the first photo downloading at high priority as soon as the batch arrives", async () => {
    serve(10);
    const order = [];
    prefetch.mockImplementation(() => order.push("prefetch"));
    await start(10, { onStarted: () => order.push("started") });
    expect(prefetch).toHaveBeenCalledWith(["/corpus-images/1.jpg"], { priority: "high" });
    expect(order).toEqual(["prefetch", "started"]);
  });

  it("is never called when the pool is exhausted or the server refuses", async () => {
    const onStarted = vi.fn();
    globalThis.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      if (!body.annotationTotalCount) return { ok: true, json: async () => ({ imgRecords: [], sessionSizes: [5, 10, 20, 40], isAnnotator: false }) };
      return { ok: true, json: async () => ({ imgRecords: [], poolExhausted: true }) };
    });
    await start(10, { onStarted });
    expect(onStarted).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("All images annotated");
  });
});

describe("the sizes on offer", () => {
  it("come from the page when it knows them, without asking again", async () => {
    globalThis.fetch = vi.fn();
    await act(async () => root.render(<AnnotationSessionSelection sessionSizes={[10, 25, 50]} />));
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("25");
    expect(document.body.textContent).not.toContain("40");
  });
});

describe("starting a session that cannot go on", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says when the browser cannot keep the photos, and keeps no half-saved copy", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
      if (key === "annotationSetData") throw new DOMException("full", "QuotaExceededError");
      setItem.call(this, key, value);
    });
    serve(10);
    const onStarted = vi.fn();
    await start(10, { onStarted });
    expect(alert).toHaveBeenCalledWith(STORAGE_FAILED);
    expect(STORAGE_FAILED).not.toMatch(/[—;]/);
    expect(onStarted).not.toHaveBeenCalled();
    expect(readTotalCount()).toBeNull();
  });

  it("goes to log in when the login ended", async () => {
    globalThis.fetch = vi.fn(async (_url, init) => (JSON.parse(init.body).annotationTotalCount
      ? { ok: false, status: 401, json: async () => ({}) }
      : { ok: true, json: async () => ({ imgRecords: [], sessionSizes: [10, 25, 50], isAnnotator: true }) }));
    const real = Object.getOwnPropertyDescriptor(window, "location");
    const assign = vi.fn();
    Object.defineProperty(window, "location", { configurable: true, value: { assign } });
    await start(10);
    Object.defineProperty(window, "location", real);
    // Never a move within the app: the login page would send them straight back
    expect(assign).toHaveBeenCalledWith("/login?next=%2Fcontribute%2Fannotate");
    expect(push).not.toHaveBeenCalled();
  });
});

// Email verification before annotation
describe("a contributor whose email address is not confirmed", () => {
  const refuse = () => ({
    ok: false,
    status: 403,
    json: async () => ({ message: "Confirm your email address to start annotating.", code: "EMAIL_NOT_VERIFIED" }),
  });

  it("is sent to Check your inbox as the picker opens", async () => {
    globalThis.fetch = vi.fn(async () => refuse());
    await act(async () => {
      root.render(<AnnotationSessionSelection />);
    });
    expect(replace).toHaveBeenCalledWith("/check-email");
  });

  it("is sent to Check your inbox from Start, with no alert and no session saved", async () => {
    globalThis.fetch = vi.fn(async (_url, init) => {
      const body = JSON.parse(init.body);
      if (!body.annotationTotalCount) return { ok: true, json: async () => ({ imgRecords: [], sessionSizes: [5, 10, 20, 40], isAnnotator: false }) };
      return refuse();
    });
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    await start(10);
    expect(replace).toHaveBeenCalledWith("/check-email");
    expect(alertSpy).not.toHaveBeenCalled();
    expect(readTotalCount()).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it("is not redirected by any other refusal", async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ message: "Forbidden" }) }));
    await act(async () => {
      root.render(<AnnotationSessionSelection />);
    });
    expect(replace).not.toHaveBeenCalled();
  });
});
