// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

vi.mock("@/ui/page", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));

import AdminDashboard from "@/pages/admin/index";

let host;
let root;
beforeAll(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});
const button = (label) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
const alertText = () => host.querySelector('[role="alert"]')?.textContent;

describe("the admin tabs when a request fails", () => {
  it.each([
    ["a server error", { ok: false, status: 500, json: async () => ({ message: "Internal Server Error" }) }, "Internal Server Error"],
    ["an answer that is not JSON", { ok: false, status: 502, json: async () => { throw new SyntaxError("<html>"); } }, "Request failed (502)."],
  ])("every tab says so: %s", async (_name, answer, message) => {
    vi.stubGlobal("fetch", vi.fn(async () => answer));
    host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root.render(<AdminDashboard />));
    for (const tab of ["Overview", "Contributors", "Pool Status", "NASA-TLX", "Quality", "Retraining", "Accounts"]) {
      await act(async () => button(tab).click());
      expect(alertText(), tab).toBe(`This could not be loaded: ${message}`);
    }
  });

  it("Try again loads the tab", async () => {
    const nasa = { totalSubmitted: 0, totalDismissed: 0, totalResponses: 7, dismissalRate: 0 };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })));
    host = document.createElement("div");
    root = createRoot(host);
    await act(async () => root.render(<AdminDashboard />));
    await act(async () => button("NASA-TLX").click());
    fetch.mockResolvedValue({ ok: true, status: 200, json: async () => nasa });
    await act(async () => button("Try again").click());
    expect(alertText()).toBeUndefined();
    expect(host.textContent).toContain("Total Responses7");
  });
});
