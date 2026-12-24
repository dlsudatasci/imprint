// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import Dialog from "./Dialog";

let host: HTMLElement;
let root: Root;
const onClose = vi.fn();
beforeAll(() => {
  (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
  onClose.mockClear();
  host = document.createElement("main");
  host.innerHTML = '<button id="opener">open</button><div id="app"></div>';
  document.body.appendChild(host);
  root = createRoot(host.querySelector("#app")!);
  host.querySelector<HTMLElement>("#opener")!.focus();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = (open: boolean, props = {}) => act(() => root.render(open && (
  <Dialog aria-label="Stop?" onClose={onClose} {...props}>
    <button id="first">Cancel</button>
    <button id="off" disabled>Off</button>
    <button id="last">Stop</button>
  </Dialog>
)));
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const at = () => document.activeElement?.id || document.activeElement?.getAttribute("role");
// The browser moves the focus on Tab unless the dialog has moved it
function tab(shiftKey = false) {
  const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true });
  act(() => { document.activeElement!.dispatchEvent(event); });
  return event.defaultPrevented;
}

describe("Dialog", () => {
  it("takes the focus itself, and gives it back when it closes", () => {
    show(true);
    expect(at()).toBe("dialog");
    show(false);
    expect(at()).toBe("opener");
  });

  it("keeps Tab inside, both ways, past anything disabled", () => {
    show(true);
    expect(tab()).toBe(true);
    expect(at()).toBe("first");
    // Between the two, the browser moves the focus
    expect(tab()).toBe(false);
    document.getElementById("last")!.focus();
    tab();
    expect(at()).toBe("first");
    tab(true);
    expect(at()).toBe("last");
    // The focus lost to the page comes back in
    document.getElementById("opener")!.focus();
    tab();
    expect(at()).toBe("first");
  });

  it("leaves the focus on a field that took it as the dialog opened", () => {
    act(() => root.render(<Dialog aria-label="Name" onClose={onClose}><input id="field" autoFocus /></Dialog>));
    expect(at()).toBe("field");
    show(false);
    expect(at()).toBe("opener");
  });

  it("closes on Escape and on a click beside it, never on a click inside", () => {
    show(true);
    act(() => document.getElementById("first")!.click());
    act(() => dialog().click());
    expect(onClose).not.toHaveBeenCalled();
    act(() => dialog().parentElement!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(onClose).toHaveBeenCalledTimes(2);
    show(true, { closeOnBackdrop: false });
    act(() => dialog().parentElement!.click());
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("keeps its keys from the page's own shortcuts", () => {
    const shortcut = vi.fn();
    window.addEventListener("keydown", shortcut);
    show(true);
    for (const key of ["Escape", "Enter"]) {
      act(() => { document.getElementById("first")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
    }
    window.removeEventListener("keydown", shortcut);
    expect(shortcut).not.toHaveBeenCalled();
  });

  it("stops the page behind from scrolling while it is open", () => {
    show(true);
    expect(document.body.style.overflow).toBe("hidden");
    show(false);
    expect(document.body.style.overflow).toBe("");
  });
});
