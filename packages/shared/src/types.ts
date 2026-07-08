// Wire types shared between the widget (client) and the assistant turn (server).
// Everything here must stay RSC-serializable: plain objects, arrays, strings,
// numbers, booleans. No class instances, no functions, no DOM nodes.

export interface SnapshotEntry {
  /** Stable index within a single snapshot; the client maps it back to a live node. */
  index: number;
  /** ARIA role or implicit role (e.g. "button", "link", "textbox", "heading"). */
  role: string;
  /** Accessible name / visible text (truncated). */
  name: string;
  /** Lowercase tag name. */
  tag: string;
  /** Input type, when relevant. */
  type?: string;
  /** Current value for inputs — never set for password fields (redacted). */
  value?: string;
}

export interface Action {
  name: string;
  args: Record<string, unknown>;
}

export interface ActionResult {
  name: string;
  ok: boolean;
  error?: string;
}

export interface TurnInput {
  transcript: string;
  snapshot: SnapshotEntry[];
  priorResults?: ActionResult[];
  /**
   * Opaque provider conversation state, carried verbatim by the client between
   * turns of a single request so the model remembers what it already did. Empty
   * on the first turn; pass back whatever the previous TurnOutput returned.
   */
  messages?: unknown[];
}

export interface TurnOutput {
  /** Final natural-language answer. Present when the turn is done. */
  answer?: string;
  /** DOM actions to perform before the next turn. */
  actions?: Action[];
  /** Updated opaque conversation state to pass into the next turn. */
  messages?: unknown[];
}

/** The assistant-turn function the widget consumes (a Server Function or a fetch shim). */
export type Turn = (input: TurnInput) => Promise<TurnOutput>;
