"use client";

// Zero-key STT fallback using the browser Web Speech API (Chrome/Edge only).
// Web Speech transcribes the live mic itself, so it replaces BOTH the recorder
// and the transcribe step. Pass both to <VoiceAssistant record transcribe />.
//
// ponytail: best-effort demo fallback — no cross-browser support, no key.
// Use the Deepgram Server Function (see app/actions.ts) for production.

import type { Recording } from "@voice-assistant/widget";

type SpeechRecognitionCtor = new () => {
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
};

export function webSpeechAdapter() {
  let transcript = "";

  const record = async (): Promise<Recording> => {
    const Ctor = (window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor }).webkitSpeechRecognition;
    if (!Ctor) throw new Error("Web Speech API is not available in this browser");

    const recognition = new Ctor();
    transcript = "";
    recognition.onresult = (e) => {
      transcript = Array.from(e.results).map((r) => r[0]!.transcript).join("");
    };
    recognition.start();

    return {
      stop: () =>
        new Promise<Blob>((resolve) => {
          recognition.onend = () => resolve(new Blob()); // transcript already captured
          recognition.stop();
        }),
      cancel: () => recognition.abort(),
    };
  };

  // The Blob is empty; the transcript was captured live during recording.
  const transcribe = async (_audio: Blob): Promise<string> => transcript;

  return { record, transcribe };
}
