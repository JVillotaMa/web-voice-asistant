import { describe, it, expect, vi, afterEach } from "vitest";
import { validateAction, type TurnInput } from "@voice-assistant/shared";
import { runAssistantTurn } from "./runAssistantTurn";

const INPUT: TurnInput = {
  transcript: "click sign in",
  snapshot: [{ index: 0, role: "button", name: "Sign in", tag: "button" }],
};

function mockFetch(payload: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
    new Response(JSON.stringify(payload), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("runAssistantTurn", () => {
  it("maps LLM tool calls to actions that satisfy the contract", async () => {
    mockFetch({
      choices: [{ message: { tool_calls: [{ function: { name: "click", arguments: '{"index":0}' } }] } }],
    });

    const out = await runAssistantTurn(INPUT, { apiKey: "sk-test" });
    expect(out.actions).toHaveLength(1);
    expect(validateAction(out.actions![0]).ok).toBe(true);
    expect(out.answer).toBeUndefined();
  });

  it("returns a final answer when the LLM replies with content", async () => {
    mockFetch({ choices: [{ message: { content: "This is the checkout page." } }] });
    const out = await runAssistantTurn(INPUT, { apiKey: "sk-test" });
    expect(out.answer).toBe("This is the checkout page.");
    expect(out.actions).toBeUndefined();
  });

  it("never leaks the API key into the output", async () => {
    mockFetch({ choices: [{ message: { content: "ok" } }] });
    const out = await runAssistantTurn(INPUT, { apiKey: "sk-super-secret" });
    expect(JSON.stringify(out)).not.toContain("sk-super-secret");
  });

  it("sends the contract-derived tools and Bearer auth to OpenAI", async () => {
    const fetchMock = mockFetch({ choices: [{ message: { content: "ok" } }] });
    await runAssistantTurn(INPUT, { apiKey: "sk-test" });
    const init = fetchMock.mock.calls[0]![1]!;
    const body = JSON.parse(init.body as string);
    expect(body.tools.map((t: { function: { name: string } }) => t.function.name)).toContain("click");
    expect(init.headers).toMatchObject({ Authorization: "Bearer sk-test" });
  });

  it("throws when no key is configured", async () => {
    const prev = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    await expect(runAssistantTurn(INPUT)).rejects.toThrow(/OPENAI_API_KEY/);
    if (prev !== undefined) process.env.OPENAI_API_KEY = prev;
  });
});
