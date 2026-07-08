import { validateAction, isDestructive, type Action, type ActionResult, type Turn } from "@voice-assistant/shared";
import { serialize, type DomSnapshot } from "./dom/serialize";
import { execute } from "./dom/execute";

export interface LoopOptions {
  transcript: string;
  chat: Turn;
  /** Where to snapshot from. Defaults to `document.body`. */
  root?: () => ParentNode;
  /** Safety valve so the loop always terminates. */
  maxTurns?: number;
  /** Called before executing a destructive action; must resolve truthy to proceed. */
  confirm?: (label: string, action: Action) => boolean | Promise<boolean>;
  /** Progress hooks for the UI. */
  onActing?: (action: Action) => void;
}

export interface LoopResult {
  answer: string;
  results: ActionResult[];
}

/**
 * Drive the full turn loop: snapshot → assistant turn → execute returned actions
 * → re-snapshot → feed results back, until the turn returns a final answer or the
 * turn budget is exhausted. Destructive actions are gated on `confirm`.
 */
export async function runLoop(opts: LoopOptions): Promise<LoopResult> {
  const maxTurns = opts.maxTurns ?? 6;
  const all: ActionResult[] = [];
  let priorResults: ActionResult[] = [];
  let messages: unknown[] | undefined;

  for (let turn = 0; turn < maxTurns; turn++) {
    const snap = snapshot(opts.root);
    const out = await opts.chat({ transcript: opts.transcript, snapshot: snap.entries, priorResults, messages });
    messages = out.messages; // carry conversation state to the next turn

    // A final answer (or no actions) ends the loop.
    if (out.answer !== undefined || !out.actions || out.actions.length === 0) {
      return { answer: out.answer ?? "", results: all };
    }

    priorResults = [];
    for (const raw of out.actions) {
      const result = await runOne(raw, snap, opts);
      priorResults.push(result);
      all.push(result);
    }
  }

  return { answer: "Max steps reached before completing the request.", results: all };
}

async function runOne(raw: unknown, snap: DomSnapshot, opts: LoopOptions): Promise<ActionResult> {
  const parsed = validateAction(raw);
  if (!parsed.ok) {
    return { name: nameOf(raw), ok: false, error: parsed.error };
  }
  const action = parsed.action;

  const el = typeof action.args.index === "number" ? snap.resolve(action.args.index) : undefined;
  const label = el ? (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : "";

  if (isDestructive(label)) {
    const approved = opts.confirm ? await opts.confirm(label, action) : false;
    if (!approved) return { name: action.name, ok: false, error: "declined by user" };
  }

  opts.onActing?.(action);
  return execute(action, snap);
}

function snapshot(root?: () => ParentNode): DomSnapshot {
  return serialize(root ? root() : undefined);
}

function nameOf(raw: unknown): string {
  return raw && typeof raw === "object" && typeof (raw as { name?: unknown }).name === "string"
    ? (raw as { name: string }).name
    : "unknown";
}
