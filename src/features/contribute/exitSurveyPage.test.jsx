// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";

vi.mock("@/util/mongodb", () => ({ connectToDatabase: vi.fn() }));
vi.mock("next-auth/next", () => ({ getServerSession: vi.fn() }));
vi.mock("next-auth/react", () => ({ useSession: () => ({ status: "authenticated" }) }));
vi.mock("next/router", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/ui/page", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/features/layout/contentSkeleton", () => ({ default: () => null }));

import ExitSurveyPage from "@/pages/contribute/exit-survey";
import { QUESTION_KEYS } from "@/util/validators/exitSurvey";

let root;
let host;

beforeAll(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

async function open(...answers) {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  for (const answer of answers) fetchMock.mockImplementationOnce(answer);
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(<ExitSurveyPage />));
}
const ok = (survey) => async () => new Response(JSON.stringify({ survey }), { status: 200 });
const button = (name) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);

describe("the exit questionnaire page", () => {
  it.each([
    ["the server fails", async () => new Response("{}", { status: 500 })],
    ["the connection fails", async () => { throw new TypeError("Failed to fetch"); }],
  ])("shows no form when %s, and Try again brings the saved answers", async (_name, failure) => {
    await open(failure, ok({ responses: { [QUESTION_KEYS[0]]: "Easy to use." } }));
    expect(host.querySelector("form")).toBeNull();
    expect(host.querySelector('[role="alert"]').textContent).toContain("could not be loaded");

    await act(async () => button("Try again").click());
    expect(host.querySelector("textarea").value).toBe("Easy to use.");
  });

  it("names each box after its question", async () => {
    await open(ok(null));
    for (const box of host.querySelectorAll("textarea")) {
      expect(host.querySelector(`label[for="${box.id}"]`).textContent).toMatch(/^\d+\. \S/);
      expect(host.querySelector(`#${box.getAttribute("aria-describedby")}`).textContent).not.toBe("");
    }
  });

  it("opens a blank form on a first visit", async () => {
    await open(ok(null));
    expect(host.querySelectorAll("textarea")).toHaveLength(QUESTION_KEYS.length);
    expect([...host.querySelectorAll("textarea")].every((t) => t.value === "")).toBe(true);
  });
});
