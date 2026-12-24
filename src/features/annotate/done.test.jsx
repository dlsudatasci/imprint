// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

vi.mock("next-auth/react", () => ({ useSession: () => ({ status: "authenticated", data: { user: { username: "ana" } } }) }));
vi.mock("next/router", () => ({ useRouter: () => ({ reload: vi.fn() }) }));
vi.mock("next/dynamic", () => ({ default: () => () => <i data-confetti /> }));
vi.mock("next/link", () => ({ default: ({ href, children }) => <a href={href}>{children}</a> }));
vi.mock("@/features/contribute/NasaTlx", () => ({ default: () => null }));

import AnnotationDone, { DONE_COPY } from "./done";
import { readTotalCount, writeSession } from "@/util/sessionCache";

const data = { imgRecords: [{ _id: "a", url: "/a.jpg" }] };
const answer = (status, body) => ({ ok: status < 300, status, json: async () => body });
let host;
let root;
beforeAll(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  writeSession({ total: 1, current: 2, data });
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});
async function open(...answers) {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  for (const a of answers) fetchMock.mockImplementationOnce(a);
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(<AnnotationDone data={data} total={1} />));
  return fetchMock;
}
const button = (label) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);

describe("the finished screen", () => {
  it("thanks the person once the session is saved, sending it once", async () => {
    const fetchMock = await open(async () => answer(200, { previousTotal: 0, newTotal: 1 }));
    expect(host.textContent).toContain("Incredible work, ana!");
    expect(host.querySelector("[data-confetti]")).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(readTotalCount()).toBeNull();
  });

  it("clears a saved copy put back while it was saving, so the next session starts fresh", async () => {
    await open(async () => {
      writeSession({ total: 1, current: 2, data });
      return answer(200, {});
    });
    expect(readTotalCount()).toBeNull();
  });

  it("says it is saving until the server answers", async () => {
    await open(() => new Promise(() => {}));
    expect(host.textContent).toBe(DONE_COPY.saving);
  });

  it.each([
    ["a server error", async () => answer(500, { message: "Internal Server Error" })],
    ["no connection", async () => { throw new TypeError("Failed to fetch"); }],
  ])("never says it is done when it is not, and Try again finishes it: %s", async (_name, failure) => {
    await open(failure, async () => answer(200, {}));
    expect(host.querySelector('[role="alert"]').textContent).toBe(DONE_COPY.failed);
    expect(host.textContent).not.toContain("Incredible");
    expect(host.querySelector("[data-confetti]")).toBeNull();
    await act(async () => button(DONE_COPY.retry).click());
    expect(host.textContent).toContain("Incredible work");
  });

  it("offers to go on with a session that has photos not sent", async () => {
    await open(async () => answer(409, { code: "SESSION_NOT_FINISHED" }));
    expect(host.querySelector('[role="alert"]').textContent).toBe(DONE_COPY.unsent);
    expect(button(DONE_COPY.goOn)).toBeDefined();
    expect(button(DONE_COPY.retry)).toBeUndefined();
  });

  it("has no em dashes and no semicolons in its words", () => {
    for (const line of Object.values(DONE_COPY)) expect(line).not.toMatch(/[—;]/);
  });
});
