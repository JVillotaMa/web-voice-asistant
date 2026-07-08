import type { Action } from "./types";

// Single source of truth for the DOM actions the assistant may request.
// The server derives LLM tool definitions from this; the client validates
// incoming actions against it. One definition, no drift.

export type ParamType = "number" | "string";

export interface ActionParam {
  type: ParamType;
  description: string;
  enum?: string[];
}

export interface ActionDef {
  name: string;
  description: string;
  params: Record<string, ActionParam>;
  required: string[];
}

export const ACTIONS: ActionDef[] = [
  {
    name: "click",
    description: "Click the interactive element at the given snapshot index.",
    params: { index: { type: "number", description: "Snapshot index of the element to click." } },
    required: ["index"],
  },
  {
    name: "fill",
    description: "Type text into the input, textarea, or select at the given snapshot index.",
    params: {
      index: { type: "number", description: "Snapshot index of the field." },
      text: { type: "string", description: "Text to enter (or option value for a select)." },
    },
    required: ["index", "text"],
  },
  {
    name: "scroll",
    description: "Scroll the page up/down, or to a specific element by snapshot index.",
    params: {
      direction: { type: "string", enum: ["up", "down"], description: "Direction to scroll." },
      to: { type: "number", description: "Optional snapshot index to scroll into view." },
    },
    required: [],
  },
  {
    name: "highlight",
    description: "Visually highlight the element at the given snapshot index (no side effects).",
    params: { index: { type: "number", description: "Snapshot index of the element to highlight." } },
    required: ["index"],
  },
];

const BY_NAME = new Map(ACTIONS.map((a) => [a.name, a]));

/** OpenAI-style tool definitions derived from ACTIONS. */
export function deriveTools() {
  return ACTIONS.map((a) => ({
    type: "function" as const,
    function: {
      name: a.name,
      description: a.description,
      parameters: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(a.params).map(([key, p]) => [
            key,
            p.enum
              ? { type: p.type, enum: p.enum, description: p.description }
              : { type: p.type, description: p.description },
          ]),
        ),
        required: a.required,
        additionalProperties: false,
      },
    },
  }));
}

export type ValidateResult = { ok: true; action: Action } | { ok: false; error: string };

/**
 * Minimal validator: known action name, required args present, arg types and
 * enums correct, no unknown args.
 * ponytail: shallow number/string/enum checks, not a full JSON-Schema validator —
 * enough for this contract; swap in ajv if params grow nested.
 */
export function validateAction(raw: unknown): ValidateResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "action must be an object" };
  const name = (raw as { name?: unknown }).name;
  if (typeof name !== "string") return { ok: false, error: "action name must be a string" };
  const def = BY_NAME.get(name);
  if (!def) return { ok: false, error: `unknown action: ${name}` };

  const args = ((raw as { args?: unknown }).args ?? {}) as Record<string, unknown>;
  if (typeof args !== "object" || Array.isArray(args)) return { ok: false, error: "args must be an object" };

  for (const key of def.required) {
    if (!(key in args)) return { ok: false, error: `missing required arg: ${key}` };
  }
  for (const [key, val] of Object.entries(args)) {
    const p = def.params[key];
    if (!p) return { ok: false, error: `unknown arg: ${key}` };
    if (p.type === "number" && typeof val !== "number") return { ok: false, error: `arg ${key} must be a number` };
    if (p.type === "string" && typeof val !== "string") return { ok: false, error: `arg ${key} must be a string` };
    if (p.enum && !p.enum.includes(val as string)) {
      return { ok: false, error: `arg ${key} must be one of: ${p.enum.join(", ")}` };
    }
  }
  return { ok: true, action: { name, args } };
}

/**
 * Heuristic destructive-action classifier based on the target element's label.
 * The confirmation gate uses this — clicking "Delete account" needs consent,
 * clicking "Next page" does not.
 * ponytail: keyword heuristic; extend DANGER_RE or add per-host overrides if it
 * misses cases. Better to over-confirm than to silently do something irreversible.
 */
export const DANGER_RE =
  /\b(delete|remove|destroy|deactivate|disable|unsubscribe|pay|purchase|buy|checkout|order|confirm|submit|send|cancel|borrar|eliminar|pagar|comprar|confirmar|enviar|cancelar|desactivar)\b/i;

export function isDestructive(label: string): boolean {
  return DANGER_RE.test(label ?? "");
}
