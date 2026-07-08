## Context

We are building a drop-in React component that acts as a voice helper for any web page: the user presses a button, speaks an order or a question, and the assistant either answers about the page or performs an action on it (click, fill, scroll). The component is greenfield — an empty repo with a pnpm toolchain.

Two hard constraints shaped the architecture during exploration:

1. **API keys cannot live in the browser.** A pure frontend cannot keep a secret. Hiding an LLM/STT key requires something server-side.
2. **Install must stay trivial.** We do not want a heavy always-on realtime voice server (Pipecat + WebRTC + TURN + stateful per-session processes).

The resolution is **React Server Functions** (`"use server"`): the component calls an async function that the host provides; the RSC bundler turns the call into an RPC to the host's server, where the key lives. No hand-written fetch, endpoint, or proxy. This trades away support for plain static SPAs (no RSC) — accepted, with a BYOK `fetch` fallback through the same prop.

The interaction model is **push-to-talk request/response**, not streaming. For a "hear an order → act on the DOM" helper this is a better UX fit than always-on conversation and removes WebRTC, VAD, barge-in, and TTS from the MVP.

## Goals / Non-Goals

**Goals:**
- Embeddable `<VoiceAssistant />` usable by any RSC-capable React app.
- LLM key stays server-side via a Server Function passed as a prop.
- Two modes: **read** (answer about the page) and **act** (perform DOM actions), with the read mode shippable first.
- STT via Deepgram and LLM via OpenAI, both called server-side with keys read from `.env` (`DEEPGRAM_API_KEY`, `OPENAI_API_KEY`), behind swappable seams (Web Speech API as a zero-key STT fallback).
- Safety: destructive actions require confirmation; sensitive DOM values are redacted before leaving the browser.

**Non-Goals (MVP):**
- Streaming/interruptible voice, barge-in, TTS (text output only; native `speechSynthesis` is a trivial later add).
- Cross-origin navigation, iframes, shadow DOM traversal, multi-page flows.
- Plain static SPAs without RSC as a first-class target (BYOK fallback only).
- Multi-tenant SaaS hosting, auth, billing.

## Decisions

### D1: React Server Functions over Pipecat / client-side keys / proxy
The component receives the LLM turn as a `chat` prop that is a Server Function. React auto-creates the RPC; the key stays in the host's server env.
- **Alternatives considered:**
  - *Pipecat self-hosted*: gives streaming voice we do not need; costs TLS + UDP media + STUN/TURN + stateful per-session processes. Rejected for MVP; kept as the upgrade path if fluid interruptible voice is ever required.
  - *Key in the browser bundle*: zero backend but leaks the key; only acceptable for internal/prototype use → offered as the BYOK fallback, not the default.
  - *Hand-written serverless proxy*: works, but a Server Function is the same thing written idiomatically in the host's framework, with no separate deploy.
- **Why:** hides the key with the least host wiring (one small `"use server"` wrapper), and works across Next.js, React Router v7+, TanStack Start, Waku, Parcel/Vite RSC.

### D2: Component receives the Server Function as a prop; the package does not ship `"use server"`
The package exports a client `<VoiceAssistant chat={...} />` plus a plain-async server helper `runAssistantTurn`. The host writes the `"use server"` wrapper that injects its key and calls the helper.
- **Alternative:** ship `"use server"` functions inside the npm package. Rejected: bundlers handle a directive buried in `node_modules` inconsistently (transpile allowlists, env coupling) — fragile across frameworks. Authoring the wrapper in the host app is robust everywhere.
- **Consequence:** the same prop accepts a plain `fetch` function for BYOK/non-RSC hosts — one seam covers both worlds, zero component change.

### D3: DOM perception = indexed accessibility-style snapshot, not raw DOM
Walk the DOM, keep only visible + interactive/semantic nodes (buttons, links, inputs, `[role]`, headings, landmarks), emit a compact indexed list (`[i] role "accessible name"`), and hold an in-memory `Map<index, Node>`. The LLM references elements by index; we resolve index → node to act.
- **Alternative:** send serialized HTML or CSS selectors. Rejected: token-heavy and selectors are fragile across re-renders. Index→Node captured per snapshot is stable within a turn; we re-snapshot after each mutating action.
- **This is the WebVoyager / browser-use pattern** — adopt it, do not reinvent.

### D4: Actions defined by one shared contract (single source of truth)
A single `actions.schema` (name, args, `destructive` flag) is the one place actions are defined. The server derives LLM tool schemas from it; the client validates incoming actions against the same schema before executing. No drift between what the LLM can request and what the client can do.

### D5: The tool-loop spans client and server; the server turn is stateless
`runAssistantTurn({ transcript, snapshot, priorResults })` runs one LLM step and returns `{ answer }` or `{ actions: [...] }`. The **client** owns the loop: call turn → if actions, execute them in the DOM → re-snapshot → call turn again with results → until an `answer` comes back. Keeping the server turn stateless avoids per-session server state and fits Server Functions (each call is an independent RPC).
- **Serialization constraint:** everything crossing the boundary must be RSC-serializable — the snapshot is plain data, audio (if server STT) crosses as `FormData`/`Blob`.

### D6: STT via Deepgram through a Server Function; keys from `.env`
STT and the LLM turn follow the **same pattern**: both run server-side via Server Functions that read their keys from the host's `.env`. `transcribe(audio) → transcript` sends the recorded audio (as `FormData`/`Blob`) to a Server Function that calls Deepgram with `DEEPGRAM_API_KEY`; the LLM turn calls OpenAI with `OPENAI_API_KEY`. Keys are never in the browser.
- The provider stays behind a swappable `stt(audio) → transcript` seam so a zero-key **Web Speech API** implementation can replace Deepgram for prototyping, and other providers can drop in without changing the component.
- Justified seam (not speculative): the proposal explicitly requires swappable providers.
- **Trade-off vs Web Speech default:** routing STT through the server adds a round-trip and a key requirement, but keeps one consistent "keys live in `.env`, server-side" model instead of mixing a client-only STT path with a server-only LLM path.

### D7: Push-to-talk toggle, text output
Click to start, click to stop (accessible toggle). Response rendered in a chat bubble — no TTS. Removes streaming/VAD/barge-in/TTS latency and cost from the MVP.

## Risks / Trade-offs

- **LLM triggers a destructive action** (e.g. "delete account") → actions carry a `destructive` flag in the contract; destructive actions MUST get explicit user confirmation before executing, and are never auto-run.
- **Sensitive data leaks to the LLM** (passwords, PII in the DOM) → redact `type=password` and `[data-va-ignore]` subtrees client-side, before the snapshot leaves the browser. Non-negotiable trust boundary.
- **Server Function is a public endpoint** (Dec 2025 RCE in RSC implementations) → validate/authorize inside the wrapper; keep the RSC framework patched; never trust that "only our UI calls it."
- **Large pages blow the token budget** → snapshot only visible + interactive + landmark nodes; chunk or offer "reveal more" later. No raw DOM ever.
- **"Any web" is ambitious** → MVP scoped to same-origin single SPA; iframes/shadow DOM/cross-origin nav are named non-goals, not silent gaps.
- **Web Speech browser gaps** (Safari partial, Firefox off by default) → Deepgram swap for cross-browser; document the limitation.
- **Serial pipeline latency** (record → STT → LLM) → acceptable for command UX; streaming STT / token streaming is a later optimization, not MVP.

## Migration Plan

Greenfield — no migration. Rollout is phased delivery (see tasks.md): scaffold → read mode → safe actions → fill + destructive confirmation → demo + publish. Read mode is independently shippable and demonstrable before any action code exists. "Rollback" for a consuming host is removing the component; no server-side state is introduced.

## Open Questions

- **Confirmation UX for destructive actions**: voice ("say yes") vs an explicit UI button? Leaning UI button for unambiguous consent.
- **Snapshot cadence**: snapshot once per user turn vs on every DOM mutation via `MutationObserver`. Leaning per-turn + re-snapshot after each executed action, to bound cost.
- **Deepgram STT mode**: pre-recorded (send the full blob after capture) is the MVP; streaming Deepgram is a later latency optimization.
