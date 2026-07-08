## ADDED Requirements

### Requirement: Embeddable component
The system SHALL expose a single React component `<VoiceAssistant />` that any host React app can render, with React declared as a peer dependency so it does not bundle its own copy.

#### Scenario: Drop-in render
- **WHEN** a host renders `<VoiceAssistant chat={...} transcribe={...} />`
- **THEN** the assistant UI mounts and is usable without further wiring

### Requirement: Provider-agnostic wiring
The component SHALL accept its STT and assistant-turn functions as props and MUST NOT contain hardcoded API keys or endpoints. The same props MUST accept either a React Server Function or a plain `fetch`-based async function.

#### Scenario: Server Function injected
- **WHEN** the host passes Server Functions for `transcribe` and `chat`
- **THEN** the component calls them as normal async functions and no key is present client-side

#### Scenario: No key in the bundle
- **WHEN** the component is built for production
- **THEN** the client bundle contains no provider API key

### Requirement: Orchestration loop
The component SHALL drive the full turn loop: capture transcript, take a DOM snapshot, call the assistant turn, execute any returned actions, re-snapshot, and repeat until the turn returns a final answer. The loop MUST terminate.

#### Scenario: Multi-step action sequence
- **WHEN** the assistant returns actions across several turns (e.g. fill then click)
- **THEN** the component executes each action, re-snapshots after mutating actions, feeds the results back, and continues until an answer is returned

#### Scenario: Loop bound
- **WHEN** the turn count reaches a configured maximum without a final answer
- **THEN** the component stops the loop and surfaces a fallback message rather than looping indefinitely

### Requirement: Read mode without actions
The component SHALL support answering questions about the page using only the snapshot, with no DOM actions performed.

#### Scenario: Question answered from the page
- **WHEN** the user asks a question about page content and the turn returns an answer with no actions
- **THEN** the component renders the answer and performs no DOM mutation

### Requirement: Conversation surface and status
The component SHALL render the transcript and the assistant's text response in a chat surface and reflect the current state (idle, listening, thinking, acting, error).

#### Scenario: Response shown as text
- **WHEN** the assistant returns a final answer
- **THEN** the answer is displayed in the chat surface as text (no audio playback is required in the MVP)

#### Scenario: State is visible
- **WHEN** the assistant transitions between idle, listening, thinking, and acting
- **THEN** the component reflects the current state in its UI
