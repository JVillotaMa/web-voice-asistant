export interface TranscribeOptions {
  /** Defaults to `process.env.DEEPGRAM_API_KEY`. Server-side only. */
  apiKey?: string;
  /** Deepgram model. Defaults to `nova-3`. */
  model?: string;
  /** Deepgram language. Defaults to `multi` (nova-3 multilingual, auto-detects/mixes languages). */
  language?: string;
  /** MIME type of the audio payload. */
  mimetype?: string;
}

/**
 * Transcribe recorded audio with Deepgram. Runs server-side only — the key is
 * read from the environment and never returned to or reachable from the client.
 */
export async function transcribe(
  audio: ArrayBuffer | Uint8Array | Blob,
  opts: TranscribeOptions = {},
): Promise<string> {
  const apiKey = opts.apiKey ?? process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not set");

  const model = opts.model ?? "nova-3";
  const language = opts.language ?? "multi";
  const body = audio instanceof Blob ? new Uint8Array(await audio.arrayBuffer()) : audio;
  const mimetype = opts.mimetype ?? (audio instanceof Blob && audio.type ? audio.type : "audio/webm");

  const url = `https://api.deepgram.com/v1/listen?model=${model}&language=${language}&smart_format=true`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Token ${apiKey}`, "Content-Type": mimetype },
    body: body as BodyInit,
  });
  if (!res.ok) throw new Error(`Deepgram error ${res.status}: ${await res.text()}`);

  const json = (await res.json()) as {
    results?: { channels?: { alternatives?: { transcript?: string }[] }[] };
  };
  return json.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
}
