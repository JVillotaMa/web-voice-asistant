"use client";

import { useCallback, useRef, useState, type CSSProperties } from "react";
import type { Action, Turn } from "@voice-assistant/shared";
import { runLoop } from "./loop";
import { startRecording, type Recording } from "./audio/record";

export type AssistantStatus = "idle" | "listening" | "thinking" | "acting" | "error";

export interface VoiceAssistantProps {
  /** Assistant turn — a React Server Function, or any async `(input) => output`. */
  chat: Turn;
  /** Speech-to-text — server-backed (Deepgram) or a client shim (Web Speech). */
  transcribe: (audio: Blob) => Promise<string>;
  /** Where to snapshot the DOM from. Defaults to `document.body`. */
  root?: () => ParentNode;
  /** Max assistant turns before the loop gives up. */
  maxTurns?: number;
  /** Gate for destructive actions; return truthy to proceed. Defaults to `window.confirm`. */
  confirm?: (label: string, action: Action) => boolean | Promise<boolean>;
  /** Override microphone capture (tests, or a Web Speech implementation). */
  record?: () => Promise<Recording>;
  /** Accessible label for the activation button. */
  title?: string;
}

interface Message {
  role: "user" | "assistant" | "system";
  text: string;
}

export function VoiceAssistant({
  chat,
  transcribe,
  root,
  maxTurns,
  confirm = defaultConfirm,
  record = startRecording,
  title = "Voice assistant",
}: VoiceAssistantProps) {
  const [status, setStatus] = useState<AssistantStatus>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recordingRef = useRef<Recording | null>(null);

  const push = (m: Message) => setMessages((prev) => [...prev, m]);

  const startListening = useCallback(async () => {
    setError(null);
    try {
      recordingRef.current = await record();
      setStatus("listening");
    } catch (e) {
      setError(micError(e));
      setStatus("error");
    }
  }, [record]);

  const stopAndRun = useCallback(async () => {
    const recording = recordingRef.current;
    recordingRef.current = null;
    if (!recording) return;
    setStatus("thinking");
    try {
      const audio = await recording.stop();
      const transcript = (await transcribe(audio)).trim();
      if (!transcript) {
        push({ role: "system", text: "Didn't catch that — try again." });
        setStatus("idle");
        return;
      }
      push({ role: "user", text: transcript });
      const { answer } = await runLoop({
        transcript,
        chat,
        root,
        maxTurns,
        confirm,
        onActing: () => setStatus("acting"),
      });
      push({ role: "assistant", text: answer || "(no response)" });
      setStatus("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, [transcribe, chat, root, maxTurns, confirm]);

  const onToggle = useCallback(() => {
    if (status === "listening") void stopAndRun();
    else if (status === "idle" || status === "error") void startListening();
  }, [status, startListening, stopAndRun]);

  const busy = status === "thinking" || status === "acting";

  return (
    <div style={styles.root} data-testid="voice-assistant">
      {messages.length > 0 && (
        <div style={styles.panel} role="log" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} style={{ ...styles.msg, ...roleStyle(m.role) }}>
              {m.text}
            </div>
          ))}
        </div>
      )}
      {error && (
        <div role="alert" style={styles.error}>
          {error}
        </div>
      )}
      <button
        type="button"
        onClick={onToggle}
        disabled={busy}
        aria-pressed={status === "listening"}
        aria-label={title}
        style={{ ...styles.button, ...(status === "listening" ? styles.listening : null) }}
      >
        {buttonLabel(status)}
      </button>
      <span style={styles.status} data-testid="status">
        {status}
      </span>
    </div>
  );
}

function buttonLabel(status: AssistantStatus): string {
  switch (status) {
    case "listening": return "⏹ Stop";
    case "thinking": return "…";
    case "acting": return "⚙ Acting";
    case "error": return "↻ Retry";
    default: return "🎙 Ask";
  }
}

function defaultConfirm(label: string): boolean {
  if (typeof window !== "undefined" && typeof window.confirm === "function") {
    return window.confirm(`Run this action on "${label}"?`);
  }
  return false;
}

function micError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone permission denied.";
  return e instanceof Error ? e.message : "Could not access the microphone.";
}

function roleStyle(role: Message["role"]): CSSProperties {
  if (role === "user") return { alignSelf: "flex-end", background: "#6d28d9", color: "#fff" };
  if (role === "system") return { alignSelf: "center", background: "transparent", color: "#888", fontStyle: "italic" };
  return { alignSelf: "flex-start", background: "#f1f1f4", color: "#111" };
}

const styles: Record<string, CSSProperties> = {
  root: {
    position: "fixed",
    right: 20,
    bottom: 20,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: 8,
    fontFamily: "system-ui, sans-serif",
    zIndex: 2147483000,
  },
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
    maxWidth: 320,
    maxHeight: 360,
    overflowY: "auto",
    padding: 12,
    background: "#fff",
    border: "1px solid #e4e4e7",
    borderRadius: 12,
    boxShadow: "0 8px 30px rgba(0,0,0,0.12)",
  },
  msg: { padding: "8px 12px", borderRadius: 10, fontSize: 14, lineHeight: 1.4, whiteSpace: "pre-wrap" },
  error: { maxWidth: 320, padding: "8px 12px", background: "#fee2e2", color: "#991b1b", borderRadius: 10, fontSize: 13 },
  button: {
    padding: "10px 16px",
    borderRadius: 999,
    border: "none",
    background: "#6d28d9",
    color: "#fff",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
  },
  listening: { background: "#dc2626" },
  status: { fontSize: 11, color: "#9ca3af" },
};
