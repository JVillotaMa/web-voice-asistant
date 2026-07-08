import { describe, it, expect, beforeEach, vi } from "vitest";
import type { TurnInput, TurnOutput } from "@voice-assistant/shared";
import { runLoop } from "./loop";

beforeEach(() => {
  document.body.innerHTML = "";
});

/** Build a chat turn that returns scripted outputs, one per call. */
function scriptedChat(outputs: TurnOutput[]) {
  const calls: TurnInput[] = [];
  let i = 0;
  const fn = vi.fn(async (input: TurnInput) => {
    calls.push(input);
    return outputs[Math.min(i++, outputs.length - 1)]!;
  });
  return { fn, calls };
}

describe("runLoop", () => {
  it("executes a multi-action sequence in order, then finishes", async () => {
    document.body.innerHTML = `<input name="email" /><button>Continue</button>`;
    const chat = scriptedChat([
      { actions: [{ name: "fill", args: { index: 0, text: "a@b.com" } }, { name: "click", args: { index: 1 } }] },
      { answer: "Done." },
    ]);

    let clicked = false;
    document.querySelector("button")!.addEventListener("click", () => (clicked = true));

    const res = await runLoop({ transcript: "log me in", chat: chat.fn });

    expect(res.answer).toBe("Done.");
    expect((document.querySelector("input") as HTMLInputElement).value).toBe("a@b.com");
    expect(clicked).toBe(true);
    expect(res.results.every((r) => r.ok)).toBe(true);
    // second turn received the results of the first turn's actions
    expect(chat.calls[1]!.priorResults).toHaveLength(2);
  });

  it("stops at maxTurns with a fallback answer", async () => {
    document.body.innerHTML = `<button>Loop</button>`;
    const chat = scriptedChat([{ actions: [{ name: "click", args: { index: 0 } }] }]); // never returns an answer
    const res = await runLoop({ transcript: "spin", chat: chat.fn, maxTurns: 3 });
    expect(res.answer).toMatch(/max steps/i);
    expect(chat.fn).toHaveBeenCalledTimes(3);
  });

  it("requires confirmation for destructive actions and records a decline", async () => {
    document.body.innerHTML = `<button>Delete account</button>`;
    let clicked = false;
    document.querySelector("button")!.addEventListener("click", () => (clicked = true));

    const chat = scriptedChat([
      { actions: [{ name: "click", args: { index: 0 } }] },
      { answer: "Cancelled." },
    ]);
    const confirm = vi.fn(async () => false); // user declines

    const res = await runLoop({ transcript: "delete it", chat: chat.fn, confirm });

    expect(confirm).toHaveBeenCalledOnce();
    expect(clicked).toBe(false); // never executed
    expect(res.results[0]).toMatchObject({ ok: false, error: "declined by user" });
  });

  it("returns a failure for a stale index without acting on the wrong node", async () => {
    document.body.innerHTML = `<button>Only</button>`;
    const chat = scriptedChat([
      { actions: [{ name: "click", args: { index: 99 } }] },
      { answer: "n/a" },
    ]);
    const res = await runLoop({ transcript: "x", chat: chat.fn });
    expect(res.results[0]!.ok).toBe(false);
  });

  it("rejects a non-conforming action before execution", async () => {
    document.body.innerHTML = `<button>Ok</button>`;
    const chat = scriptedChat([
      { actions: [{ name: "frobnicate", args: {} }] },
      { answer: "n/a" },
    ]);
    const res = await runLoop({ transcript: "x", chat: chat.fn });
    expect(res.results[0]).toMatchObject({ ok: false });
    expect(res.results[0]!.error).toMatch(/unknown action/);
  });
});
