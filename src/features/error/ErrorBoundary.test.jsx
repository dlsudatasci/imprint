// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import ErrorBoundary from "./ErrorBoundary";
import { ERROR_COPY } from "./errorCopy";

const Broken = () => { throw new Error("broken page"); };
let root;
beforeAll(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe("ErrorBoundary", () => {
  it("shows the page, and the error screen in place of one that breaks", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const host = document.createElement("div");
    root = createRoot(host);
    act(() => root.render(<ErrorBoundary key="/a"><p>fine</p></ErrorBoundary>));
    expect(host.textContent).toBe("fine");
    act(() => root.render(<ErrorBoundary key="/b"><Broken /></ErrorBoundary>));
    expect(host.textContent).toContain(ERROR_COPY.title);
    expect(host.textContent).toContain(ERROR_COPY.reload);
    // The next page is not hidden by the one that broke
    act(() => root.render(<ErrorBoundary key="/c"><p>next</p></ErrorBoundary>));
    expect(host.textContent).toBe("next");
  });
});
