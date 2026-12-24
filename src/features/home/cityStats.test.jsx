// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import CityStats from "./CityStats";
import { STATS_FAILED } from "./cityStatsItems";

const stats = { totalImages: 5000, totalAnnotations: 3, avgAccessibilityRating: 3.4, totalContributors: 2, avgObstructionsPerImage: 1, commonObstructions: [] };
let host;
let root;
beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.IntersectionObserver = class { observe() {} unobserve() {} };
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});
async function open(answer, props) {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(globalThis, "fetch").mockImplementation(answer);
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(<CityStats selectedCity={null} {...props} />));
}

describe("the landing page's figures", () => {
  it("shows them, with no message", async () => {
    await open(async () => new Response(JSON.stringify(stats)));
    expect(host.textContent).toContain("5,000");
    expect(host.textContent).not.toContain(STATS_FAILED);
  });

  it.each([
    ["a server error", async () => new Response('{"error":"Internal Server Error"}', { status: 500 })],
    ["no connection", async () => { throw new TypeError("Failed to fetch"); }],
  ])("says they could not be loaded, never 0: %s", async (_name, answer) => {
    const onFirstLoad = vi.fn();
    await open(answer, { onFirstLoad });
    expect(host.querySelector('[role="status"]').textContent).toBe(STATS_FAILED);
    expect(host.textContent).not.toMatch(/0|Contributors/);
    // The page's loading screen still goes
    expect(onFirstLoad).toHaveBeenCalledTimes(1);
  });
});
