"use server";

// This is the ONLY wiring a host writes. These Server Functions run on the host's
// server and read the keys from .env — the keys never reach the browser bundle.
// React turns each call from the client component into an RPC automatically.
//
// The console.log lines are demo observability: watch the dev-server terminal to
// see the transcript that arrived and how the LLM responded.

import { runAssistantTurn, transcribe, type TurnInput } from "@voice-assistant/server";

export async function assistantTranscribe(audio: Blob): Promise<string> {
  const text = await transcribe(audio, {
    apiKey: process.env.DEEPGRAM_API_KEY,
    model: "nova-3",
    language: "multi", // multilingual (Spanish/English/…)
  });
  console.log(`\n[voice] 🎙  STT (${audio.size} bytes) → ${JSON.stringify(text)}`);
  return text;
}

export async function assistantChat(input: TurnInput) {
  console.log(`[voice] 🗣  transcript: ${JSON.stringify(input.transcript)}`);
  console.log(`[voice] 📄 snapshot: ${input.snapshot.length} elements` +
    (input.priorResults?.length ? ` | prior results: ${JSON.stringify(input.priorResults)}` : ""));

  const out = await runAssistantTurn(input, { apiKey: process.env.OPENAI_API_KEY });

  if (out.actions) console.log(`[voice] 🤖 LLM → actions: ${JSON.stringify(out.actions)}`);
  if (out.answer !== undefined) console.log(`[voice] 🤖 LLM → answer: ${JSON.stringify(out.answer)}`);
  return out;
}
