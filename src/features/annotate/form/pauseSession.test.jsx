// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readSessionData, writeSession } from "@/util/sessionCache";

// The tool itself is not under test here. It counts its mounts, so a test can
// tell whether the form kept it or built a new one.
const toolMounts = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/ui/annotation-tool/index", async () => {
  const { useEffect } = await import("react");
  return {
    ReactPictureAnnotation: (props) => {
      useEffect(() => {
        toolMounts.count += 1;
      }, []);
      return <div data-tool data-layout={props.layout} />;
    },
  };
});
vi.mock("next-auth/react", () => ({ useSession: () => ({ data: { user: { username: "test" } }, status: "authenticated" }) }));

import AnnotateForm from "./index";
import { SESSION_REQUEST_COPY } from "@/util/sessionRequests";

/**
 * Pause & Exit keeps the session cache, which holds the current image's
 * unsubmitted boxes and answers, so Resume on this device brings them back.
 * Stop Session still clears it.
 */
let root;
let host;

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  // The progress strip scrolls the current image into view
  Element.prototype.scrollIntoView = () => {};
});

beforeEach(() => {
  window.localStorage.clear();
  writeSession({ total: 3, current: 2, data: { imgRecords: [{ imageID: "A" }, { imageID: "B", annotationList: [{ id: "x", comment: "tree" }] }], isAnnotator: false } });
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  // Leaving the page is not implemented in jsdom
  Object.defineProperty(window, "location", { configurable: true, value: { href: "http://localhost/contribute/annotate", assign: vi.fn() } });
  host = document.createElement("main");
  document.body.appendChild(host);
  root = createRoot(host);
  const data = readSessionData();
  act(() => {
    root.render(<AnnotateForm data={{ ...data.imgRecords[1], url: "/p.jpg" }} current={2} total={3} allImages={data.imgRecords} />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const clickText = async (text) => {
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
  if (!button) throw new Error(`No button "${text}"`);
  await act(async () => {
    button.click();
  });
};

describe("Pause Session", () => {
  it("keeps the session cache, with the current image's edits, and leaves for the dashboard", async () => {
    await clickText("Pause Session");
    expect(document.body.textContent).toContain("so is your work on this image on this device");
    await clickText("Pause & Exit");
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/updateSessionCount", expect.objectContaining({ method: "POST" }));
    expect(readSessionData().imgRecords[1].annotationList).toEqual([{ id: "x", comment: "tree" }]);
    expect(window.localStorage.getItem("annotationCurrentCount")).toBe("2");
    expect(window.location.href).toBe("/contribute");
  });
});

describe("Stop Session", () => {
  it("still clears the session cache", async () => {
    await clickText("Stop Session");
    await clickText("Yes, Stop Session");
    expect(globalThis.fetch).toHaveBeenCalledWith("/api/annotationAbandon", expect.objectContaining({ method: "POST" }));
    expect(readSessionData()).toBeNull();
  });
});

describe("Pause and Stop when the server does not answer", () => {
  const failures = [
    ["offline", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a server error", () => Promise.resolve({ ok: false, status: 500, json: async () => ({}) })],
  ];
  it.each(failures)("says so, keeps the answers and can be tried again: %s", async (_name, failure) => {
    for (const [open, confirm, message] of [
      ["Pause Session", "Pause & Exit", SESSION_REQUEST_COPY.pauseFailed],
      ["Stop Session", "Yes, Stop Session", SESSION_REQUEST_COPY.stopFailed],
    ]) {
      globalThis.fetch.mockImplementationOnce(failure);
      await clickText(open);
      await clickText(confirm);
      expect(document.querySelector('[role="dialog"] [role="alert"]').textContent).toBe(message);
      expect(readSessionData()).not.toBeNull();
      expect(window.location.href).toBe("http://localhost/contribute/annotate");
      await clickText("Cancel");
    }
    await clickText("Stop Session");
    expect(document.querySelector('[role="dialog"] [role="alert"]')).toBeNull();
    await clickText("Yes, Stop Session");
    expect(window.location.href).toBe("/contribute");
  });

  it("cannot be cancelled once the request is sent, so no message shows up later in the other dialog", async () => {
    let answer;
    globalThis.fetch.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    await clickText("Pause Session");
    await clickText("Pause & Exit");
    await clickText("Cancel");
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => answer({ ok: false, status: 500, json: async () => ({}) }));
    expect(document.querySelector('[role="dialog"] [role="alert"]').textContent).toBe(SESSION_REQUEST_COPY.pauseFailed);
    await clickText("Cancel");
    await clickText("Stop Session");
    expect(document.querySelector('[role="dialog"] [role="alert"]')).toBeNull();
  });

  it("leaves when the session was already stopped elsewhere, and goes to log in when the login ended", async () => {
    globalThis.fetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });
    await clickText("Stop Session");
    await clickText("Yes, Stop Session");
    expect(window.location.assign).toHaveBeenCalledWith("/login?next=%2Fcontribute%2Fannotate");
    expect(readSessionData()).not.toBeNull();
    globalThis.fetch.mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) });
    await clickText("Yes, Stop Session");
    expect(window.location.href).toBe("/contribute");
  });
});

// Contributors on a phone: the top bar's Pause and Stop open the same dialogs
describe("Pause Session in the sheet layout", () => {
  const realMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it("opens the same dialog from the top bar's Pause", async () => {
    act(() => root.unmount());
    window.matchMedia = (query) => ({
      matches: query === "(max-width: 1023.98px)",
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    root = createRoot(host);
    const data = readSessionData();
    act(() => {
      root.render(<AnnotateForm data={{ ...data.imgRecords[1], url: "/p.jpg" }} current={2} total={3} allImages={data.imgRecords} />);
    });
    // The phone screen: the top bar, no progress strip
    expect(document.body.textContent).toContain("Sidewalk 2 of 3");
    expect(document.body.textContent).not.toContain("Sidewalk #2");
    const pause = document.querySelector('button[aria-label="Pause Session"]');
    expect(pause).not.toBeNull();
    await act(async () => {
      pause.click();
    });
    expect(document.body.textContent).toContain("so is your work on this image on this device");
    await clickText("Pause & Exit");
    expect(readSessionData().imgRecords[1].annotationList).toEqual([{ id: "x", comment: "tree" }]);
    expect(window.location.href).toBe("/contribute");
  });
});

// An iPad turned mid-image: the form keeps the same tool, so its selection,
// unsaved edits and timers carry over
describe("turning a tablet between the layouts", () => {
  const realMatchMedia = window.matchMedia;

  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it("keeps the same tool and only changes its layout", () => {
    act(() => root.unmount());
    const listeners = [];
    let narrow = true;
    window.matchMedia = (query) => ({
      get matches() {
        return query === "(max-width: 1023.98px)" ? narrow : false;
      },
      media: query,
      addEventListener: (_, listener) => {
        if (query === "(max-width: 1023.98px)") listeners.push(listener);
      },
      removeEventListener: () => {},
    });
    toolMounts.count = 0;
    root = createRoot(host);
    const data = readSessionData();
    act(() => {
      root.render(<AnnotateForm data={{ ...data.imgRecords[1], url: "/p.jpg" }} current={2} total={3} allImages={data.imgRecords} />);
    });
    expect(document.querySelector("[data-tool]").dataset.layout).toBe("sheet");
    expect(toolMounts.count).toBe(1);
    // Turned to landscape: wider than 1024
    narrow = false;
    act(() => listeners.forEach((listener) => listener({ matches: false })));
    expect(document.querySelector("[data-tool]").dataset.layout).toBe("desktop");
    expect(document.body.textContent).toContain("Sidewalk #2");
    // And back
    narrow = true;
    act(() => listeners.forEach((listener) => listener({ matches: true })));
    expect(document.querySelector("[data-tool]").dataset.layout).toBe("sheet");
    expect(toolMounts.count).toBe(1);
  });
});
