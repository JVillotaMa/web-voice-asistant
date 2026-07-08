import { describe, it, expect } from "vitest";
import { ACTIONS, deriveTools, validateAction, isDestructive } from "./index";

describe("action contract", () => {
  it("derives one tool per action, in sync with the schema", () => {
    const tools = deriveTools();
    expect(tools.map((t) => t.function.name).sort()).toEqual(ACTIONS.map((a) => a.name).sort());

    for (const def of ACTIONS) {
      const tool = tools.find((t) => t.function.name === def.name)!;
      expect(tool.function.parameters.required).toEqual(def.required);
      expect(Object.keys(tool.function.parameters.properties).sort()).toEqual(Object.keys(def.params).sort());
    }
  });

  it("accepts a well-formed instance of every action", () => {
    const samples: Record<string, Record<string, unknown>> = {
      click: { index: 3 },
      fill: { index: 1, text: "hello@example.com" },
      scroll: { direction: "down" },
      highlight: { index: 0 },
    };
    for (const def of ACTIONS) {
      const res = validateAction({ name: def.name, args: samples[def.name] });
      expect(res.ok, `${def.name} should validate`).toBe(true);
    }
  });

  it("rejects malformed actions", () => {
    expect(validateAction({ name: "nope", args: {} }).ok).toBe(false); // unknown action
    expect(validateAction({ name: "click", args: {} }).ok).toBe(false); // missing required
    expect(validateAction({ name: "click", args: { index: "x" } }).ok).toBe(false); // wrong type
    expect(validateAction({ name: "fill", args: { index: 1, text: 2 } }).ok).toBe(false); // wrong type
    expect(validateAction({ name: "scroll", args: { direction: "sideways" } }).ok).toBe(false); // bad enum
    expect(validateAction({ name: "click", args: { index: 1, bogus: true } }).ok).toBe(false); // unknown arg
    expect(validateAction("not an object").ok).toBe(false);
  });

  it("flags destructive labels for the confirmation gate", () => {
    expect(isDestructive("Delete account")).toBe(true);
    expect(isDestructive("Pagar ahora")).toBe(true);
    expect(isDestructive("Confirm order")).toBe(true);
    expect(isDestructive("Next page")).toBe(false);
    expect(isDestructive("Learn more")).toBe(false);
    expect(isDestructive("")).toBe(false);
  });
});
