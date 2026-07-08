## 1. Monorepo scaffold

- [x] 1.1 Initialize pnpm workspace with `packages/widget`, `packages/server`, `examples/demo`
- [x] 1.2 Configure `packages/widget` build with tsup (ESM+CJS+d.ts); declare `react`/`react-dom` as peerDependencies
- [x] 1.3 Add TypeScript (strict) config shared across packages
- [x] 1.4 Add `.env.example` with `DEEPGRAM_API_KEY` and `OPENAI_API_KEY`; document that keys are server-side only
- [x] 1.5 Set up the test runner (Vitest) + a `test` script per package, wired into CI/`pnpm test`

## 2. Shared action contract (single source of truth)

- [x] 2.1 Define the action schema (zod/valibot): `click`, `fill`, `scroll`, `highlight`, each with args and a `destructive` flag
- [x] 2.2 Export a helper that derives LLM tool definitions from the schema
- [x] 2.3 Export a client-side validator that checks an incoming action against the schema
- [x] 2.4 Test: tool definitions and validator stay in sync for every action; valid actions pass and malformed ones are rejected

## 3. DOM perception (read foundation)

- [x] 3.1 Implement `serialize()`: walk the DOM, keep visible + interactive/semantic nodes, emit indexed entries (role + accessible name)
- [x] 3.2 Maintain an in-memory `Map<index, Node>` per snapshot; expose `resolve(index) → Node`
- [x] 3.3 Implement redaction: omit `type=password` values, exclude `[data-va-ignore]` subtrees
- [x] 3.4 Test (jsdom): snapshot of a sample DOM excludes hidden nodes, redacts a password field, drops `[data-va-ignore]` subtrees, and `resolve` returns the right node

## 4. Server helpers + host wiring

- [x] 4.1 Implement `transcribe(audio)` in `packages/server`: send audio to Deepgram using `DEEPGRAM_API_KEY`, return transcript
- [x] 4.2 Implement `runAssistantTurn({ transcript, snapshot, priorResults, history })`: call OpenAI with contract-derived tools; return `{ answer }` or `{ actions }`
- [x] 4.3 Ensure inputs/outputs are RSC-serializable (plain data; audio as FormData/Blob)
- [x] 4.4 Provide a reference `"use server"` wrapper in `examples/demo` that injects keys from `.env` and passes the functions as props
- [x] 4.5 Test (mocked providers): a mocked LLM tool call maps to an action that validates against the contract; a mocked answer returns `{ answer }`; no key appears in any client-facing output

## 5. Widget — read mode (first shippable value)

- [x] 5.1 Build `<VoiceAssistant chat transcribe />` shell with state machine (idle/listening/thinking/acting/error)
- [x] 5.2 Push-to-talk toggle: MediaRecorder capture with mic-permission and cleanup handling
- [x] 5.3 Wire capture → `transcribe` → transcript; handle empty/denied cases
- [x] 5.4 Read flow: snapshot → `chat` turn → render answer in chat bubble (no actions)
- [x] 5.5 Test (RTL): mocked transcript + mocked answer renders in the chat surface; permission-denied and empty-transcript paths reach the error/idle states without calling `chat`
- [ ] 5.6 Verify end-to-end read mode against the demo app (ask a question about the page, get the answer as text) — needs live Deepgram/OpenAI keys + a browser with a mic (manual run)

## 6. Widget — act mode (safe actions) + orchestration loop

- [x] 6.1 Implement `execute(action)` for `click`, `scroll`, `highlight`; return success/failure per action
- [x] 6.2 Orchestration loop: turn → execute actions → re-snapshot → feed results back → repeat until `answer`
- [x] 6.3 Enforce a max-turn bound with a fallback message to guarantee termination
- [x] 6.4 Handle stale/invalid index → failure result instead of acting on the wrong node
- [x] 6.5 Test: loop with a scripted multi-action turn sequence terminates and executes in order; the max-turn bound trips the fallback; a stale index yields a failure result, not a wrong click
- [ ] 6.6 Verify a multi-step command (e.g. "scroll to pricing and highlight the pro plan") end-to-end — needs live keys + browser (manual run)

## 7. Fill + destructive-action safety

- [x] 7.1 Implement `fill`/`select` execution with proper input events
- [x] 7.2 Confirmation gate: destructive actions require explicit user confirmation before executing; declined → declined result
- [x] 7.3 Validate every incoming action against the shared contract before executing
- [x] 7.4 Test: a destructive action does not execute without confirmation and yields a declined result when refused; a non-conforming action is rejected before execution; `fill` sets value and fires input events
- [ ] 7.5 Verify a destructive action is blocked until confirmed and a form fill completes end-to-end — needs live keys + browser (manual run)

## 8. Example app, docs, publish

- [x] 8.1 Flesh out `examples/demo` (RSC-capable app) showing read + act modes and the `"use server"` wiring
- [x] 8.2 Document install: peer deps, the `"use server"` wrapper, `.env` keys, and the BYOK fallback for non-RSC hosts
- [x] 8.3 Add a Web Speech zero-key `transcribe` example as the STT fallback
- [x] 8.4 Prepare `packages/widget` for npm publish (exports, types, README)
- [x] 8.5 Ensure `pnpm test` is green across all packages before publishing
