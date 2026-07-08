## Why

Websites lack a universal, voice-driven helper that can both answer questions about the page and act on it (click, fill, scroll) on the user's behalf. Existing options either require a heavy always-on realtime voice server (Pipecat/WebRTC) or leak provider API keys into the browser. We want a drop-in React component that any RSC-capable React app can install, where the LLM keys stay server-side via React Server Functions and no realtime voice infrastructure is needed.

## What Changes

- Introduce an embeddable React component (`<VoiceAssistant />`) activated by a button, using **push-to-talk request/response** (not streaming): record → speech-to-text → LLM turn → execute/answer → text bubble. No TTS in the MVP.
- Both STT (Deepgram) and the LLM turn (OpenAI) run behind **React Server Functions** passed to the component as props, reading their keys from the host's server-side `.env` (`DEEPGRAM_API_KEY`, `OPENAI_API_KEY`) — keys never reach the browser. A plain-`fetch` (BYOK) function is accepted through the same props as a fallback for non-RSC apps.
- The component **serializes the page's DOM** into a compact, indexed, redacted snapshot the LLM can reason over, and **executes DOM actions** (click, fill, scroll, highlight) the LLM requests, with confirmation required for destructive actions.
- A stateless server-side helper (`runAssistantTurn`) orchestrates one LLM tool-loop turn and returns either a final answer or a list of actions; the component runs the multi-step loop by re-snapshotting after each action.
- Ship the whole thing as a **pnpm monorepo**: publishable widget package + a reference server helper + an example app.
- Non-goals (MVP): streaming/interruptible voice, TTS, cross-origin navigation, iframes, shadow DOM, plain static SPAs without RSC (covered only by the BYOK fallback, not a first-class target).

## Capabilities

### New Capabilities
- `voice-input`: Activation button and push-to-talk microphone capture that produces a text transcript via Deepgram (key read server-side from `.env`), behind a swappable STT seam (Web Speech API available as a zero-key fallback).
- `dom-bridge`: Serialize the visible/interactive DOM into an indexed, redacted, LLM-friendly snapshot, and execute requested actions against it (click/fill/scroll/highlight) with destructive-action safety.
- `assistant-agent`: A stateless server-side turn (delivered as a React Server Function) that runs one LLM tool-loop step over the transcript + DOM snapshot + prior action results and returns either a final text answer or DOM actions to perform — keeping provider keys server-side.
- `assistant-widget`: The client component that ties the loop together — orchestrates capture → snapshot → agent call → execute → re-snapshot until done, renders the chat bubble and status, and wires the agent via a provider-agnostic prop (Server Function, with a BYOK `fetch` fallback).

### Modified Capabilities
<!-- None: greenfield project, no existing specs. -->

## Impact

- **New package** `@voice-assistant/widget` (client component); React declared as a `peerDependency` so it embeds in any host.
- **New reference server helpers** `@voice-assistant/server` exporting `transcribe` (Deepgram) and `runAssistantTurn` (OpenAI) as plain async functions; no `"use server"` directive shipped in the package — the host wraps them and injects keys from `.env`.
- **Dependencies**: STT = Deepgram, LLM = OpenAI, both called server-side with keys from `.env` (`DEEPGRAM_API_KEY`, `OPENAI_API_KEY`); Web Speech API available as a zero-key STT fallback; validation via a lightweight schema lib (zod/valibot).
- **Host requirement**: an RSC/Server-Functions-capable framework (Next.js App Router, React Router v7+, TanStack Start, Waku, Parcel/Vite RSC) to hide keys; otherwise the BYOK fallback exposes the key (prototype/internal only).
- **New repo structure**: pnpm workspace with `packages/widget`, `packages/server`, `examples/demo`.
- **Security surface**: the Server Function is a public endpoint (validate/authorize inside it); DOM redaction happens client-side before any data leaves the browser.
