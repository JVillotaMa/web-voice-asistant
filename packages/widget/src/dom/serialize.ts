import type { SnapshotEntry } from "@voice-assistant/shared";

export interface DomSnapshot {
  /** Serializable, LLM-facing view of the page. */
  entries: SnapshotEntry[];
  /** Resolve a snapshot index back to the live element captured in this snapshot. */
  resolve(index: number): Element | undefined;
}

const INTERACTIVE = new Set(["A", "BUTTON", "INPUT", "SELECT", "TEXTAREA"]);
const SEMANTIC = new Set([
  "H1", "H2", "H3", "H4", "H5", "H6",
  "NAV", "MAIN", "HEADER", "FOOTER", "ASIDE", "LABEL", "SUMMARY",
]);

const IMPLICIT_ROLE: Record<string, string> = {
  A: "link", BUTTON: "button", SELECT: "combobox", TEXTAREA: "textbox",
  NAV: "navigation", MAIN: "main", HEADER: "banner", FOOTER: "contentinfo",
  ASIDE: "complementary", LABEL: "label",
};

/**
 * Walk the DOM and emit a compact, indexed snapshot of the elements an LLM can
 * act on or reason about: interactive controls, headings, and landmarks that are
 * currently visible. Hidden nodes and `[data-va-ignore]` subtrees are excluded,
 * and password values are redacted, before anything leaves the browser.
 *
 * ponytail: visibility via style/attributes (works in jsdom + real browsers).
 * Add viewport/bounding-rect filtering in the browser if snapshots get noisy.
 */
export function serialize(root: ParentNode = typeof document !== "undefined" ? document.body : (undefined as never)): DomSnapshot {
  const map = new Map<number, Element>();
  const entries: SnapshotEntry[] = [];
  let i = 0;

  const walk = (el: Element): void => {
    if (isIgnored(el) || isHidden(el)) return; // skip element and its subtree
    if (qualifies(el)) {
      const entry = describe(el, i);
      entries.push(entry);
      map.set(i, el);
      i++;
    }
    for (const child of Array.from(el.children)) walk(child);
  };

  for (const child of Array.from((root as Element).children ?? [])) walk(child);
  return { entries, resolve: (index) => map.get(index) };
}

function isIgnored(el: Element): boolean {
  return el.hasAttribute("data-va-ignore");
}

function isHidden(el: Element): boolean {
  if ((el as HTMLElement).hidden) return true;
  if (el.getAttribute("aria-hidden") === "true") return true;
  if (el instanceof HTMLInputElement && el.type === "hidden") return true;
  const inline = (el as HTMLElement).style;
  if (inline && (inline.display === "none" || inline.visibility === "hidden")) return true;
  if (typeof getComputedStyle === "function") {
    const cs = getComputedStyle(el as HTMLElement);
    if (cs.display === "none" || cs.visibility === "hidden") return true;
  }
  return false;
}

function qualifies(el: Element): boolean {
  return (
    INTERACTIVE.has(el.tagName) ||
    SEMANTIC.has(el.tagName) ||
    el.hasAttribute("role") ||
    (el as HTMLElement).isContentEditable
  );
}

function describe(el: Element, index: number): SnapshotEntry {
  const entry: SnapshotEntry = {
    index,
    role: role(el),
    name: accessibleName(el),
    tag: el.tagName.toLowerCase(),
  };
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    const type = (el as HTMLInputElement).type;
    if (type) entry.type = type;
    const value = describeValue(el);
    if (value) entry.value = value;
  }
  return entry;
}

function role(el: Element): string {
  const explicit = el.getAttribute("role");
  if (explicit) return explicit;
  if (/^H[1-6]$/.test(el.tagName)) return "heading";
  if (el instanceof HTMLInputElement) {
    if (el.type === "checkbox") return "checkbox";
    if (el.type === "radio") return "radio";
    if (el.type === "button" || el.type === "submit") return "button";
    return "textbox";
  }
  return IMPLICIT_ROLE[el.tagName] ?? el.tagName.toLowerCase();
}

function accessibleName(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria) return clip(aria);

  const labelledby = el.getAttribute("aria-labelledby");
  if (labelledby) {
    const ref = el.ownerDocument.getElementById(labelledby);
    if (ref) return clip(ref.textContent ?? "");
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    if (el.id && typeof el.ownerDocument.querySelector === "function") {
      const esc = typeof CSS !== "undefined" && CSS.escape ? CSS.escape(el.id) : el.id;
      const label = el.ownerDocument.querySelector(`label[for="${esc}"]`);
      if (label) return clip(label.textContent ?? "");
    }
    const placeholder = (el as HTMLInputElement).placeholder;
    if (placeholder) return clip(placeholder);
    const name = el.getAttribute("name");
    if (name) return clip(name);
  }

  return clip(el.textContent ?? "");
}

function describeValue(el: Element): string | undefined {
  if (el instanceof HTMLInputElement) {
    if (el.type === "password") return undefined; // redact — never leaves the browser
    return el.value || undefined;
  }
  if (el instanceof HTMLTextAreaElement) return el.value || undefined;
  if (el instanceof HTMLSelectElement) return el.value || undefined;
  return undefined;
}

function clip(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}
