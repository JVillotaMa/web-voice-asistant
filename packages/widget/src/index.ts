export { VoiceAssistant } from "./VoiceAssistant";
export type { VoiceAssistantProps, AssistantStatus } from "./VoiceAssistant";
export { serialize, type DomSnapshot } from "./dom/serialize";
export { execute } from "./dom/execute";
export { runLoop, type LoopOptions, type LoopResult } from "./loop";
export { startRecording, type Recording } from "./audio/record";
// Re-export the wire contract so hosts can type their Server Functions.
export type { Turn, TurnInput, TurnOutput, Action, ActionResult, SnapshotEntry } from "@voice-assistant/shared";
