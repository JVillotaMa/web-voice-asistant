import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Recording } from "./audio/record";
import { VoiceAssistant } from "./VoiceAssistant";

function fakeRecording(): Recording {
  return { stop: async () => new Blob(["audio"], { type: "audio/webm" }), cancel: () => {} };
}

describe("<VoiceAssistant />", () => {
  it("renders a transcript + answer through the read flow", async () => {
    const user = userEvent.setup();
    const transcribe = vi.fn(async () => "what is on this page?");
    const chat = vi.fn(async () => ({ answer: "This is the pricing page." }));

    render(<VoiceAssistant chat={chat} transcribe={transcribe} record={async () => fakeRecording()} />);
    const button = screen.getByRole("button", { name: "Voice assistant" });

    await user.click(button); // start
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("listening"));
    await user.click(button); // stop → transcribe → chat

    expect(await screen.findByText("This is the pricing page.")).toBeInTheDocument();
    expect(screen.getByText("what is on this page?")).toBeInTheDocument();
    expect(chat).toHaveBeenCalledOnce();
  });

  it("surfaces a permission-denied error and never calls chat", async () => {
    const user = userEvent.setup();
    const chat = vi.fn();
    const denied = Object.assign(new Error("denied"), { name: "NotAllowedError" });

    render(
      <VoiceAssistant
        chat={chat as never}
        transcribe={vi.fn()}
        record={async () => {
          throw denied;
        }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Voice assistant" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/permission denied/i);
    expect(chat).not.toHaveBeenCalled();
  });

  it("returns to idle on an empty transcript without calling chat", async () => {
    const user = userEvent.setup();
    const chat = vi.fn();
    const transcribe = vi.fn(async () => "   ");

    render(<VoiceAssistant chat={chat as never} transcribe={transcribe} record={async () => fakeRecording()} />);
    const button = screen.getByRole("button", { name: "Voice assistant" });

    await user.click(button);
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("listening"));
    await user.click(button);

    expect(await screen.findByText(/didn't catch that/i)).toBeInTheDocument();
    expect(chat).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId("status")).toHaveTextContent("idle"));
  });
});
