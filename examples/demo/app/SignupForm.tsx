"use client";

import { useState } from "react";

// Client component so submitting doesn't navigate away (which would cut the
// assistant loop short). Purely demo UI.
export function SignupForm() {
  const [done, setDone] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setDone(true);
      }}
      style={{ display: "grid", gap: 8, maxWidth: 320, marginTop: 16 }}
    >
      <label htmlFor="email">Work email</label>
      <input id="email" name="email" type="email" placeholder="you@company.com" />

      {/* password value is redacted from the snapshot */}
      <label htmlFor="pw">Password</label>
      <input id="pw" name="password" type="password" />

      <button type="submit">Sign up</button>
      {done && <p role="status">✅ Signed up!</p>}
    </form>
  );
}
