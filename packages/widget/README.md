# @voice-assistant/widget

Embeddable React voice assistant that reads the page's DOM and acts on it. Press a
button, speak, and it answers about the page or performs an action (click, fill,
scroll, highlight). Push-to-talk, text output, keys stay server-side.

```bash
npm i @voice-assistant/widget @voice-assistant/server
```

`react` and `react-dom` (>=18) are peer dependencies.

## Usage

Pass an assistant-turn function and an STT function as props. In an RSC host these
are Server Functions, so your API keys never reach the browser:

```tsx
import { VoiceAssistant } from "@voice-assistant/widget";
import { assistantChat, assistantTranscribe } from "./actions"; // "use server"

<VoiceAssistant chat={assistantChat} transcribe={assistantTranscribe} />
```

See the root README for the `"use server"` wrapper and the BYOK fallback.

## Props

| Prop | Type | Notes |
|---|---|---|
| `chat` | `(input: TurnInput) => Promise<TurnOutput>` | Assistant turn (Server Function or fetch). Required. |
| `transcribe` | `(audio: Blob) => Promise<string>` | Speech-to-text. Required. |
| `root` | `() => ParentNode` | DOM subtree to snapshot. Defaults to `document.body`. |
| `maxTurns` | `number` | Loop safety bound. Default `6`. |
| `confirm` | `(label, action) => boolean \| Promise<boolean>` | Destructive-action gate. Defaults to `window.confirm`. |
| `record` | `() => Promise<Recording>` | Override mic capture (tests, Web Speech). |
| `title` | `string` | Accessible button label. |

## Also exported

`serialize`, `execute`, `runLoop`, `startRecording`, and the wire types
(`Turn`, `TurnInput`, `TurnOutput`, `Action`, `ActionResult`, `SnapshotEntry`).

## Security

Password values and `[data-va-ignore]` subtrees are stripped from the snapshot
before it leaves the browser. Destructive actions are gated on `confirm`.
