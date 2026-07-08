# voice-dom-assistant

A drop-in React voice assistant that **sees the page and acts on it**. A user presses
a button, speaks an order or a question, and the assistant either answers about the
page or performs a DOM action (click, fill, scroll, highlight) on their behalf.

- **Push-to-talk, request/response** — no streaming voice server, no WebRTC.
- **Your API keys stay server-side** via React Server Functions — nothing leaks to the browser.
- **Multilingual** — Deepgram `nova-3` multilingual STT + OpenAI, both swappable.

```
🎙 record → STT (Deepgram) → LLM turn (OpenAI, with tools) → execute in DOM / answer → text bubble
                     ▲ both run in Server Functions; keys read from .env, never shipped to the client
```

---

## Table of contents

1. [Requirements](#1-requirements)
2. [Get the packages into your project](#2-get-the-packages-into-your-project)
3. [Add your keys](#3-add-your-keys)
4. [Write the server wrapper](#4-write-the-server-wrapper)
5. [Drop the widget on a page](#5-drop-the-widget-on-a-page)
6. [Configuration (props)](#6-configuration-props)
7. [Privacy & redaction](#7-privacy--redaction)
8. [Destructive-action safety](#8-destructive-action-safety)
9. [Languages](#9-languages)
10. [No RSC? BYOK fallback](#10-no-rsc-byok-fallback)
11. [Zero-key STT (Web Speech)](#11-zero-key-stt-web-speech)
12. [Security checklist](#12-security-checklist)
13. [Troubleshooting](#13-troubleshooting)
14. [Scope & limitations](#14-scope--limitations)

---

## 1. Requirements

- An **RSC / Server-Functions-capable React framework** so keys can stay server-side:
  **Next.js (App Router)**, React Router v7+, TanStack Start, Waku, or Parcel/Vite with the RSC plugin.
  (No RSC? See the [BYOK fallback](#10-no-rsc-byok-fallback).)
- A **Deepgram** API key (speech-to-text) and an **OpenAI** API key (LLM).
- **HTTPS or `localhost`** — the microphone requires a secure browser context.
- A modern browser with `MediaRecorder` (Chrome, Edge, Firefox, Safari 14.1+).

## 2. Get the packages into your project

These packages are not on the public npm registry yet. Pick one:

**Option A — publish to your private registry** (recommended for a company):

```bash
# in this repo, after `pnpm build`
cd packages/shared && npm publish   # then packages/server, then packages/widget
```

**Option B — install from local tarballs** (quick, no registry):

```bash
# in this repo
pnpm build
cd packages/widget && npm pack   # produces voice-assistant-widget-0.0.0.tgz (repeat for server, shared)

# in your app
npm i /path/to/voice-assistant-widget-0.0.0.tgz /path/to/voice-assistant-server-0.0.0.tgz
```

Then, in your app:

```bash
npm i @voice-assistant/widget @voice-assistant/server
```

`react` and `react-dom` (>=18) are peer dependencies of the widget.

> **Next.js note:** `@voice-assistant/server` and `@voice-assistant/shared` ship TypeScript
> source, so add them to `transpilePackages` (the widget is prebuilt and doesn't need this):
>
> ```js
> // next.config.mjs
> export default { transpilePackages: ["@voice-assistant/server", "@voice-assistant/shared"] };
> ```

## 3. Add your keys

Put them in `.env` (or `.env.local`). **Server-side only** — never prefix with `NEXT_PUBLIC_`:

```
DEEPGRAM_API_KEY=your-deepgram-key
OPENAI_API_KEY=your-openai-key
```

## 4. Write the server wrapper

This is the **only integration code you write**. It runs on your server, reads the keys
from `.env`, and calls the two helpers. React turns each call from the client widget into an
RPC automatically — the keys never reach the browser.

```ts
// app/assistant-actions.ts
"use server";
import { runAssistantTurn, transcribe, type TurnInput } from "@voice-assistant/server";

export async function assistantChat(input: TurnInput) {
  return runAssistantTurn(input, { apiKey: process.env.OPENAI_API_KEY });
}

export async function assistantTranscribe(audio: Blob) {
  return transcribe(audio, {
    apiKey: process.env.DEEPGRAM_API_KEY,
    language: "multi", // multilingual; or "es", "en", …
  });
}
```

## 5. Drop the widget on a page

Render it anywhere and pass the two Server Functions as props. It floats in the bottom-right
corner and reads whatever page it's mounted on.

```tsx
// app/page.tsx
import { VoiceAssistant } from "@voice-assistant/widget";
import { assistantChat, assistantTranscribe } from "./assistant-actions";

export default function Page() {
  return (
    <>
      {/* ...your real page... */}
      <VoiceAssistant chat={assistantChat} transcribe={assistantTranscribe} />
    </>
  );
}
```

That's it. The user clicks 🎙, speaks (e.g. *"fill my email with jaime@acme.com and click sign
up"* or *"what does this page say about pricing?"*), and the assistant answers or acts.

## 6. Configuration (props)

| Prop | Type | Default | What |
|---|---|---|---|
| `chat` | `(input: TurnInput) => Promise<TurnOutput>` | — | **Required.** The assistant turn (your Server Function). |
| `transcribe` | `(audio: Blob) => Promise<string>` | — | **Required.** Speech-to-text (your Server Function). |
| `root` | `() => ParentNode` | `document.body` | Limit what the assistant can see/act on to a subtree. |
| `maxTurns` | `number` | `6` | Safety bound on the action loop. |
| `confirm` | `(label, action) => boolean \| Promise<boolean>` | `window.confirm` | Gate for destructive actions — plug in your own modal. |
| `title` | `string` | `"Voice assistant"` | Accessible label for the button. |
| `record` | `() => Promise<Recording>` | mic capture | Override capture (tests, or [Web Speech](#11-zero-key-stt-web-speech)). |

Scope the assistant to one region of your app:

```tsx
<VoiceAssistant chat={assistantChat} transcribe={assistantTranscribe}
  root={() => document.getElementById("app-shell")!} />
```

## 7. Privacy & redaction

The DOM snapshot is built **in the browser and redacted before it leaves**:

- **Password inputs** — the field is listed but its value is never included.
- **`[data-va-ignore]`** — any element with this attribute (and its whole subtree) is excluded
  from the snapshot entirely. Use it around anything the assistant should never see:

  ```html
  <section data-va-ignore>
    <!-- account numbers, PII, secrets — invisible to the assistant -->
  </section>
  ```

- Only **visible, interactive, and landmark** elements are sent — not the raw DOM — so you're
  not shipping the whole page or blowing the token budget.

## 8. Destructive-action safety

Actions whose target label looks destructive (delete, pay, confirm, submit, cancel, …) require
**explicit confirmation** before running and are never auto-executed. By default this uses
`window.confirm`; swap in your own UI:

```tsx
<VoiceAssistant
  chat={assistantChat}
  transcribe={assistantTranscribe}
  confirm={async (label, action) => {
    return await myConfirmModal({
      title: "Confirm action",
      body: `The assistant wants to ${action.name} "${label}". Allow?`,
    });
  }}
/>
```

The heuristic lives in `DANGER_RE` (in `@voice-assistant/shared`). It errs toward
over-confirming; tighten or extend it for your domain.

## 9. Languages

STT defaults to Deepgram **`nova-3` multilingual** (`language: "multi"`), which auto-detects and
mixes languages (Spanish/English/…). Pin a single language if you prefer:

```ts
transcribe(audio, { apiKey: process.env.DEEPGRAM_API_KEY, language: "es" }); // or "en", "fr", …
```

The LLM replies in the language the user spoke.

## 10. No RSC? BYOK fallback

The same props accept a plain `fetch`-based function, so a static SPA (Vite/CRA) can use the
widget too. **This exposes your key in the browser**, so it's for internal tools / prototypes
only — for production, front it with your own proxy endpoint:

```tsx
<VoiceAssistant
  transcribe={(audio) => fetch("/api/stt", { method: "POST", body: audio }).then((r) => r.text())}
  chat={(input) => fetch("/api/turn", { method: "POST", body: JSON.stringify(input) }).then((r) => r.json())}
/>
```

## 11. Zero-key STT (Web Speech)

To skip the Deepgram key entirely (Chrome/Edge only, best-effort), use the browser's Web Speech
API. See [`examples/demo/lib/webspeech.ts`](examples/demo/lib/webspeech.ts):

```tsx
"use client";
import { VoiceAssistant } from "@voice-assistant/widget";
import { webSpeechAdapter } from "./webspeech";

const speech = webSpeechAdapter();
<VoiceAssistant chat={assistantChat} record={speech.record} transcribe={speech.transcribe} />
```

## 12. Security checklist

A Server Function is a **public endpoint** — anyone can call it with any payload. Before you
ship to a real site:

- ☐ **Authorize inside the wrapper** — check the session/user; don't assume only your UI calls it.
- ☐ **Rate-limit** `assistantChat` / `assistantTranscribe` to cap LLM/STT spend and abuse.
- ☐ **Keep your RSC framework patched** (there have been RCE advisories in RSC implementations).
- ☐ **Never log secrets**; the demo's `console.log` lines are for local debugging only.
- ☐ **Rotate keys** if they ever end up client-side (BYOK mode) or in a shared channel.

## 13. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| "Didn't catch that" every time | Wrong STT language — set `language: "multi"` (or your language). Check the mic level. |
| Button does nothing / permission error | Mic needs a **secure context**: serve over HTTPS (or `localhost`), and allow the mic. |
| `DEEPGRAM_API_KEY is not set` / `OPENAI_API_KEY is not set` | Keys missing from `.env`; restart the dev server after adding them. |
| Deepgram 400/403 | `nova-3`/`multi` may not be on your plan — try `{ model: "nova-2", language: "es" }`. |
| Assistant repeats the same action | Make sure you're on the built widget (`pnpm --filter @voice-assistant/widget build`); the loop threads conversation state so it shouldn't repeat. |
| Module not found `./x.js` under Next | Add `@voice-assistant/server` + `@voice-assistant/shared` to `transpilePackages`. |

## 14. Scope & limitations

Designed for a **single, same-origin SPA/page**. Out of scope (for now): cross-origin
navigation, `<iframe>` content, shadow DOM traversal, and streaming/interruptible voice with
spoken replies (this MVP is push-to-talk with text output).

---

## Develop this repo

```bash
pnpm install
pnpm test        # unit/integration tests across all packages
pnpm typecheck
pnpm build       # builds the widget (ESM + CJS + d.ts)
```

Run the demo: keys in `examples/demo/.env.local`, then `pnpm --filter @voice-assistant/demo dev`
and open http://localhost:3000. See
[`openspec/changes/voice-dom-assistant/`](openspec/changes/voice-dom-assistant/) for the
proposal, design, specs, and tasks.
