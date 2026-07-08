import type { Action, ActionResult } from "@voice-assistant/shared";
import type { DomSnapshot } from "./serialize";

/**
 * Execute a single validated action against the elements captured in `snapshot`.
 * Returns a per-action success/failure result — a stale or invalid index fails
 * loudly rather than acting on the wrong node.
 */
export function execute(action: Action, snapshot: DomSnapshot): ActionResult {
  const { name, args } = action;
  try {
    if (name === "scroll") return scroll(args, snapshot);

    const index = args.index as number;
    const el = snapshot.resolve(index);
    if (!el) return fail(name, `no element at index ${index} (stale snapshot?)`);

    switch (name) {
      case "click":
        (el as HTMLElement).click();
        return ok(name);
      case "highlight":
        highlight(el as HTMLElement);
        return ok(name);
      case "fill":
        return fill(el, typeof args.text === "string" ? args.text : "");
      default:
        return fail(name, `unsupported action: ${name}`);
    }
  } catch (err) {
    return fail(name, err instanceof Error ? err.message : String(err));
  }
}

function scroll(args: Record<string, unknown>, snapshot: DomSnapshot): ActionResult {
  if (typeof args.to === "number") {
    const el = snapshot.resolve(args.to);
    if (!el) return fail("scroll", `no element at index ${args.to}`);
    scrollTo(el);
    return ok("scroll");
  }
  const dir = args.direction === "up" ? -1 : 1;
  const amount = (typeof window !== "undefined" ? window.innerHeight : 600) * 0.8;
  try {
    window.scrollBy({ top: dir * amount, behavior: "smooth" });
  } catch {
    /* not implemented in some environments (jsdom) — scrolling is cosmetic */
  }
  return ok("scroll");
}

function fill(el: Element, text: string): ActionResult {
  if (el instanceof HTMLSelectElement) {
    el.value = text;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return ok("fill");
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    setNativeValue(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return ok("fill");
  }
  return fail("fill", "target is not an input, textarea, or select");
}

function highlight(el: HTMLElement): void {
  el.style.outline = "3px solid #6d28d9";
  el.style.outlineOffset = "2px";
  scrollTo(el);
}

// scrollIntoView is cosmetic and unimplemented in jsdom — never let it fail an action.
function scrollTo(el: Element): void {
  try {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  } catch {
    /* ignore */
  }
}

// Use the prototype's native setter so React's controlled inputs observe the change.
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) setter.call(el, value);
  else (el as HTMLInputElement).value = value;
}

const ok = (name: string): ActionResult => ({ name, ok: true });
const fail = (name: string, error: string): ActionResult => ({ name, ok: false, error });
