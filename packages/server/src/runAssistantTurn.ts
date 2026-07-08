import { deriveTools, type Action, type TurnInput, type TurnOutput, type SnapshotEntry } from "@voice-assistant/shared";

export interface TurnOptions {
  /** Defaults to `process.env.OPENAI_API_KEY`. Server-side only. */
  apiKey?: string;
  model?: string;
}

type ChatMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
};

const SYSTEM = `You are a voice assistant embedded in a web page. You receive a compact,
indexed snapshot of the page's interactive elements and the user's spoken request. To answer
a question about the page, reply in plain text in the user's language. To act on the user's
behalf, call the tools, referencing elements by their snapshot index.

Perform each requested action only once. After your tool calls run you will see their results
and the updated page; if the request is satisfied, reply with a short confirmation instead of
calling any more tools — never repeat an action you have already performed successfully.

Note: password field values are hidden from the snapshot for privacy, so a filled password
field will still look empty. Trust the tool result ("ok") that a fill succeeded rather than
expecting to see the value.`;

/**
 * One stateless assistant turn. Given the transcript, DOM snapshot, prior action results,
 * and opaque conversation state, call OpenAI (with tools from the shared contract) and return
 * either a final answer or DOM actions — plus updated `messages` for the next turn.
 *
 * The client carries `messages` verbatim between turns, so the model remembers what it already
 * did (and doesn't re-issue actions it can't confirm from a redacted snapshot).
 */
export async function runAssistantTurn(input: TurnInput, opts: TurnOptions = {}): Promise<TurnOutput> {
  const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
  const model = opts.model ?? "gpt-4o-mini";

  const messages = buildMessages(input);

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, tools: deriveTools(), tool_choice: "auto" }),
  });
  if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${await res.text()}`);

  const json = (await res.json()) as { choices?: { message?: ChatMessage }[] };
  const message = json.choices?.[0]?.message ?? { role: "assistant", content: "" };
  const nextMessages: unknown[] = [...messages, message];

  if (message.tool_calls && message.tool_calls.length > 0) {
    const actions: Action[] = message.tool_calls.map((tc) => ({
      name: tc.function.name,
      args: parseArgs(tc.function.arguments),
    }));
    return { actions, messages: nextMessages };
  }
  return { answer: message.content ?? "", messages: nextMessages };
}

function buildMessages(input: TurnInput): ChatMessage[] {
  const prior = input.messages as ChatMessage[] | undefined;

  // First turn: start a fresh conversation.
  if (!prior || prior.length === 0) {
    return [
      { role: "system", content: SYSTEM },
      { role: "user", content: `User said: "${input.transcript}"\n\nPage snapshot:\n${renderSnapshot(input.snapshot)}` },
    ];
  }

  // Continuing turn: report the results of the last tool calls, then show the fresh page.
  const messages = [...prior];
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant" && (m.tool_calls?.length ?? 0) > 0);
  const results = input.priorResults ?? [];
  lastAssistant?.tool_calls?.forEach((tc, i) => {
    messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(results[i] ?? { ok: false, error: "no result" }) });
  });
  messages.push({ role: "user", content: `Updated page after those actions:\n${renderSnapshot(input.snapshot)}` });
  return messages;
}

function renderSnapshot(snapshot: SnapshotEntry[]): string {
  return snapshot
    .map((e) => {
      const value = e.value ? ` value="${e.value}"` : "";
      const type = e.type ? ` type=${e.type}` : "";
      return `[${e.index}] ${e.role}${type} "${e.name}"${value}`;
    })
    .join("\n");
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
