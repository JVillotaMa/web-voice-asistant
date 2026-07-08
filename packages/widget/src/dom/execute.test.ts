import { describe, it, expect, beforeEach } from "vitest";
import { serialize } from "./serialize";
import { execute } from "./execute";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("execute", () => {
  it("clicks the element at an index", () => {
    document.body.innerHTML = `<button>Go</button>`;
    let clicked = false;
    document.querySelector("button")!.addEventListener("click", () => (clicked = true));
    const snap = serialize();
    const res = execute({ name: "click", args: { index: 0 } }, snap);
    expect(res.ok).toBe(true);
    expect(clicked).toBe(true);
  });

  it("fills an input and fires input/change events", () => {
    document.body.innerHTML = `<input name="email" />`;
    const input = document.querySelector("input")!;
    const events: string[] = [];
    input.addEventListener("input", () => events.push("input"));
    input.addEventListener("change", () => events.push("change"));
    const snap = serialize();
    const res = execute({ name: "fill", args: { index: 0, text: "a@b.com" } }, snap);
    expect(res.ok).toBe(true);
    expect(input.value).toBe("a@b.com");
    expect(events).toEqual(["input", "change"]);
  });

  it("highlights without side effects", () => {
    document.body.innerHTML = `<a href="#">Pro plan</a>`;
    const snap = serialize();
    const res = execute({ name: "highlight", args: { index: 0 } }, snap);
    expect(res.ok).toBe(true);
    expect(document.querySelector("a")!.style.outline).toContain("solid");
  });

  it("fails on a stale/invalid index instead of acting on the wrong node", () => {
    document.body.innerHTML = `<button>Only</button>`;
    const snap = serialize();
    const res = execute({ name: "click", args: { index: 42 } }, snap);
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/no element at index 42/);
  });
});
