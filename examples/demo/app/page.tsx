import { VoiceAssistant } from "@voice-assistant/widget";
import { assistantChat, assistantTranscribe } from "./actions";
import { SignupForm } from "./SignupForm";

// A Server Component page: it imports the Server Functions and passes them as
// props to the client widget. That's the whole integration.
export default function Page() {
  return (
    <main style={{ maxWidth: 640, margin: "40px auto", fontFamily: "system-ui" }}>
      <h1>Acme Pricing</h1>
      <nav>
        <a href="#pro">Pro plan</a> · <a href="#team">Team plan</a>
      </nav>

      <section id="pro">
        <h2>Pro</h2>
        <p>$19/month. Everything you need to get started.</p>
        <button>Choose Pro</button>
      </section>

      <SignupForm />

      {/* Try: "what plans are there?" (read) or "fill my email with a@b.com" (act) */}
      <VoiceAssistant chat={assistantChat} transcribe={assistantTranscribe} />
    </main>
  );
}
