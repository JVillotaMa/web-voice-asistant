## ADDED Requirements

### Requirement: Stateless assistant turn
The system SHALL provide a stateless server-side turn `runAssistantTurn({ transcript, snapshot, priorResults, history })` that runs a single LLM step over the inputs and returns either a final text answer or a list of DOM actions to perform. Each call MUST be independent (no server-side session state between calls).

#### Scenario: Turn returns an answer
- **WHEN** the LLM decides the request is satisfied
- **THEN** the turn returns `{ answer: string }` and no actions

#### Scenario: Turn returns actions
- **WHEN** the LLM decides one or more DOM actions are needed
- **THEN** the turn returns `{ actions: [...] }` conforming to the shared action contract

### Requirement: Keys stay server-side
The assistant turn SHALL call the LLM provider (OpenAI) using a key read from the environment (`OPENAI_API_KEY`). The key MUST NOT be shipped in the client bundle or returned to the client.

#### Scenario: LLM key read from env
- **WHEN** the turn calls the LLM
- **THEN** it authenticates using `OPENAI_API_KEY` from the server environment, and the key never crosses to the browser

### Requirement: Tools derived from the action contract
The LLM tool definitions SHALL be generated from the shared action contract so the model can only request actions the client is able to validate and execute.

#### Scenario: Tools match the contract
- **WHEN** the turn constructs the LLM request
- **THEN** the available tools correspond exactly to the actions defined in the shared contract, including their arguments

### Requirement: Delivered as a React Server Function
The turn SHALL be consumable by the component as an injected async function, such that a host can wrap it in a `"use server"` function and pass it as a prop, with all inputs and outputs RSC-serializable.

#### Scenario: Host wraps and injects the turn
- **WHEN** the host wraps `runAssistantTurn` in a `"use server"` function that injects its key and passes it to the component
- **THEN** the component invokes it as a normal async call and React performs the client-to-server RPC

#### Scenario: BYOK fallback through the same prop
- **WHEN** the host instead passes a plain async function that calls the provider via `fetch`
- **THEN** the component behaves identically, without requiring RSC support
