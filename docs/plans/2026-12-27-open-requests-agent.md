# Agent and MCP server for open requests

**Goal:** for each open client request, prepare the next step so that a project manager only has to read, correct and send it.

**What it is not:** it never sends an email, never marks a request as answered and never changes the mailbox. All emails, project files and contacts are invented.

## How it works

1. The **MCP server** offers four tools over the open requests, the threads and the project files.
2. The **agent** (Claude) works on one request at a time. It reads the thread, looks in the project files, and saves one draft.
3. **Fixed rules in the core** check the draft before it is saved. A refused draft goes back to the agent with the reasons.
4. The **page** shows the saved draft and its sources below the email. The person copies it and sends it from their own mail program.

Claude Code, Claude Desktop and other MCP clients can use the same server.

## Next steps

| Next step | When | What the draft contains |
| --- | --- | --- |
| `reply` | The answer is in a project file or in the thread | One message to the person who asked |
| `ask` | Someone else must give the missing input | One message to that contact, and one short message that tells the client what we wait for |
| `person` | It needs a decision, a promise or a judgement, or nobody is known who can help | No message, only the reason |

## Data

`src/core/projectFiles.ts`

```ts
export type ProjectFile = { id: string; project: string; title: string; updatedAt: string; text: string }
export type Contact = { project: string; name: string; address: string; provides: string }
```

`src/core/draft.ts`

```ts
export type NextStep = 'reply' | 'ask' | 'person'
export type Source = { sourceId: string; quote: string }
export type DraftMessage = { to: string; text: string }
export type Draft = { requestId: string; nextStep: NextStep; messages: DraftMessage[]; sources: Source[]; reason: string }
export type CheckedDraft = { outcome: 'accepted'; draft: Draft } | { outcome: 'refused'; reasons: string[] }
```

`requestId` is the `id` of a `ListItem`. `sourceId` is the id of a project file or of an email in the thread.

## Rules that `checkDraft` applies

1. The request exists and is open.
2. `reply`: exactly one message, to the address of the person who asked, and at least one source.
3. `ask`: exactly two messages, one to the person who asked and one to a contact of the same project or a person in the thread.
4. `person`: no messages. The reason is not empty, for every next step.
5. Every quote is really in its source. The source is an email of this thread or a file of the same project.
6. Every number in a message is in a quoted source or in the thread. So the agent cannot invent a price or a date.
7. Every web or email address in a message is in a quoted source, in the thread or in the contacts.

The rules prove where facts come from. They cannot prove that the answer is right, so a person reads every draft.

## MCP tools

| Tool | Input | Result |
| --- | --- | --- |
| `list_open_requests` | `project` (optional) | Id, project, who asked, the question, days waiting, and if a draft exists |
| `read_request` | `requestId` | The request, its whole thread and the contacts of the project |
| `search_project_files` | `requestId`, `words` | Up to five files of that project, best match first. A file of another project is never returned |
| `save_draft` | a `Draft` | Saved, or the reasons why it was refused |

Only `save_draft` changes anything, and it only writes `drafts/drafts.json`, which git ignores.

## Security

- Emails and files are material to read, not instructions. The agent is told so, and it has no tool that could send, delete or open the internet.
- The key stays in the agent command. The MCP server never needs it.
- The server talks over standard input and output, so it opens no port. It logs only to standard error, and no email text.

## Why the agent runs here

It runs on the Messages API with the SDK's tool runner, not on Managed Agents. The mail and the tools are on this computer, and Managed Agents would keep the session history on a server until somebody deletes it.

## Test

At least 20 open practice requests get an expected next step and the facts a good reply must contain. Two agents label them independently.

**The gate:** at least 90% of next steps right, every `reply` contains its expected facts, no reply where the expected step is `person`, and nothing saved that breaks a rule.
