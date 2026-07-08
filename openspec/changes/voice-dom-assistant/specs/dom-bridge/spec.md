## ADDED Requirements

### Requirement: Indexed DOM snapshot
The component SHALL serialize the current page into a compact snapshot containing only visible, interactive, or semantically meaningful elements (buttons, links, inputs, `[role]`, headings, landmarks), each assigned a stable integer index, and MUST retain an in-memory map from index to the live DOM node.

#### Scenario: Serialize interactive elements
- **WHEN** a snapshot is requested
- **THEN** each qualifying element appears in the snapshot as an indexed entry with its role/tag and accessible name, and hidden or off-screen elements are excluded

#### Scenario: Index resolves to a live node
- **WHEN** an action references an element by index
- **THEN** the component resolves that index to the live DOM node captured in the same snapshot

### Requirement: Sensitive data redaction
The component SHALL redact sensitive values from the snapshot before any data leaves the browser. Password input values MUST be omitted, and any element or subtree marked `[data-va-ignore]` MUST be excluded.

#### Scenario: Password value omitted
- **WHEN** a snapshot includes a `type="password"` input
- **THEN** the field's presence may be represented but its value is never included in the snapshot

#### Scenario: Opt-out subtree excluded
- **WHEN** an element carries the `data-va-ignore` attribute
- **THEN** that element and its descendants are excluded from the snapshot entirely

### Requirement: DOM action execution
The component SHALL execute actions against elements by their snapshot index, supporting at minimum click, fill, scroll, and highlight, and MUST return a result indicating success or failure for each action.

#### Scenario: Execute a click
- **WHEN** a `click` action targets a valid index
- **THEN** the component dispatches a click on the resolved node and returns a success result

#### Scenario: Fill an input
- **WHEN** a `fill` action targets an input index with text
- **THEN** the component sets the input's value, dispatches the appropriate input events, and returns success

#### Scenario: Stale or invalid index
- **WHEN** an action targets an index that no longer resolves to a node
- **THEN** the component returns a failure result rather than acting on the wrong element

### Requirement: Destructive-action confirmation
Actions flagged as destructive in the action contract MUST require explicit user confirmation before execution and MUST NOT be auto-executed.

#### Scenario: Destructive action awaits confirmation
- **WHEN** the assistant requests an action flagged destructive
- **THEN** the component prompts the user to confirm and only executes the action after explicit confirmation

#### Scenario: Destructive action declined
- **WHEN** the user declines the confirmation
- **THEN** the action is not executed and a declined result is returned to the assistant

### Requirement: Single action contract
Actions SHALL be defined in one shared schema (name, arguments, destructive flag) that is the single source of truth for both the LLM tool definitions and client-side validation.

#### Scenario: Client validates against the contract
- **WHEN** the assistant returns an action
- **THEN** the component validates the action's name and arguments against the shared schema before executing, rejecting actions that do not conform
