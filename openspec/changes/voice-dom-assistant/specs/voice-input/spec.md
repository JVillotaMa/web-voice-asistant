## ADDED Requirements

### Requirement: Push-to-talk activation
The component SHALL expose an activation control that starts and stops microphone capture as a toggle. Capture MUST NOT begin until the user activates the control.

#### Scenario: Start capture
- **WHEN** the user activates the control while idle
- **THEN** the component requests microphone permission (if not granted) and begins capturing audio, and the control reflects a "listening" state

#### Scenario: Stop capture
- **WHEN** the user activates the control while listening
- **THEN** the component stops capturing and hands the captured audio to speech-to-text

#### Scenario: Microphone permission denied
- **WHEN** the user denies microphone permission
- **THEN** the component surfaces an error state and returns to idle without capturing audio

### Requirement: Speech-to-text produces a transcript
The component SHALL convert captured audio into a text transcript via Deepgram before invoking the assistant. The Deepgram API key MUST be read server-side from the environment (`DEEPGRAM_API_KEY`) and MUST NOT be present in the browser bundle.

#### Scenario: Successful transcription
- **WHEN** capture stops and audio is available
- **THEN** the recorded audio is sent to the server-side transcription function, Deepgram returns a text transcript, and the transcript is passed to the assistant turn

#### Scenario: Key stays server-side
- **WHEN** the component performs transcription
- **THEN** the Deepgram key is used only in the server-side transcription function and never serialized to the client

#### Scenario: Empty or unintelligible audio
- **WHEN** transcription returns no usable transcript
- **THEN** the component surfaces a "didn't catch that" state and returns to idle without calling the assistant

### Requirement: Swappable STT provider
The STT step SHALL be injected through a single `transcribe(audio) → transcript` seam so the provider can be replaced without changing the component. Deepgram is the default; a zero-key Web Speech API implementation MUST be usable as a fallback.

#### Scenario: Alternate provider is injected
- **WHEN** a different `transcribe` function (e.g. Web Speech or another vendor) is provided
- **THEN** the component uses it in place of Deepgram without any other code change

#### Scenario: Zero-key fallback for prototyping
- **WHEN** the Web Speech implementation is selected
- **THEN** transcription runs in the browser and requires no API key
