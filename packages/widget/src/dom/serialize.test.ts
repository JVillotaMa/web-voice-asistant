import { describe, it, expect, beforeEach } from "vitest";
import { serialize } from "./serialize";

function setBody(html: string) {
  document.body.innerHTML = html;
}

describe("serialize", () => {
  beforeEach(() => setBody(""));

  it("indexes visible interactive + semantic elements", () => {
    setBody(`
      <h1>Welcome</h1>
      <nav><a href="/pricing">Pricing</a></nav>
      <button>Sign in</button>
      <p>ignored paragraph</p>
    `);
    const snap = serialize();
    const names = snap.entries.map((e) => e.name);
    expect(names).toContain("Welcome");
    expect(names).toContain("Pricing");
    expect(names).toContain("Sign in");
    // a bare <p> is neither interactive nor semantic landmark
    expect(names).not.toContain("ignored paragraph");
  });

  it("excludes hidden nodes (display:none, hidden, aria-hidden)", () => {
    setBody(`
      <button>Visible</button>
      <button style="display:none">Hidden CSS</button>
      <button hidden>Hidden attr</button>
      <button aria-hidden="true">Hidden aria</button>
    `);
    const names = serialize().entries.map((e) => e.name);
    expect(names).toEqual(["Visible"]);
  });

  it("redacts password values but keeps the field", () => {
    setBody(`<input type="password" name="Contraseña" value="s3cret" />`);
    const [entry] = serialize().entries;
    expect(entry).toBeDefined();
    expect(entry!.type).toBe("password");
    expect(entry!.value).toBeUndefined();
    expect(entry!.name).toBe("Contraseña");
  });

  it("keeps non-password input values", () => {
    setBody(`<input type="email" name="Correo" value="a@b.com" />`);
    const [entry] = serialize().entries;
    expect(entry!.value).toBe("a@b.com");
  });

  it("excludes [data-va-ignore] subtrees entirely", () => {
    setBody(`
      <button>Keep</button>
      <div data-va-ignore>
        <button>Drop me</button>
        <input value="secret" />
      </div>
    `);
    const names = serialize().entries.map((e) => e.name);
    expect(names).toContain("Keep");
    expect(names).not.toContain("Drop me");
  });

  it("resolve() returns the live node for an index", () => {
    setBody(`<button>Click target</button>`);
    const snap = serialize();
    const el = snap.resolve(snap.entries[0]!.index);
    expect(el).toBeInstanceOf(HTMLButtonElement);
    expect(el!.textContent).toBe("Click target");
    expect(snap.resolve(999)).toBeUndefined();
  });
});
