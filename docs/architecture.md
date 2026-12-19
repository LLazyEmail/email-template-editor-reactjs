# Architecture

This document describes how the email template editor is put together, checked against the code in
`app/`, `src/` and `proxy.ts` on `master`. It is a map of the implementation, not a product
description: for screenshots and features see [`README.md`](../README.md), and for the rules agents
should follow when changing the code see [`AGENTS.md`](../AGENTS.md) and
[`docs/AI_AGENT.md`](./AI_AGENT.md). When this document and the code disagree, the code is right;
please update this file in the same PR.

## 1. Overview

The editor is a Next.js 16 app (App Router, React 19, Ant Design 6) that runs in the browser and
talks to a separate backend (the `email-template-editor-nodejs` service, port 9000 by default)
over HTTP with axios. The AI assistant is different: it calls the LLM provider (Google Gemini,
OpenAI or Anthropic) **directly from the browser** with the user's own API key, through the Vercel AI
SDK. The backend never sees that key.

```mermaid
flowchart LR
subgraph Browser
Pages["app/ routes"] --> Shell["AppShell (nav, theme)"]
Shell --> UI["Templates / Editor (Main) / Sent emails"]
UI --> Client["src/api/main.ts (axios)"]
UI --> Chat["ChatPanel (lazy)"]
Chat --> Agent["src/ai/agent.ts → runAgent"]
Agent --> Tools["src/ai/tools.ts"]
Tools --> Client
end
Proxy["proxy.ts: per-request CSP nonce"] -.-> Pages
Client --> Backend[("Backend :9000")]
Agent --> LLM[("LLM provider API")]
```

Three external parties are involved, and each has its own trust boundary:

| Party           | Reached from                       | What it holds                                         |
| --------------- | ---------------------------------- | ----------------------------------------------------- |
| Backend         | `src/api/main.ts` (axios)          | Templates, trees, element libraries, sent-emails log  |
| LLM provider    | `src/ai/providers.ts` (AI SDK)     | Nothing of ours; receives the user's key and the chat |
| Browser storage | `src/ai/keyStore.ts`, theme cookie | The user's API key, AI preferences, theme preference  |

## 2. Routing and rendering

| Route             | File                          | Renders                                                          |
| ----------------- | ----------------------------- | ---------------------------------------------------------------- |
| `/`               | `app/page.tsx`                | `redirect("/templates")`                                         |
| `/templates`      | `app/templates/page.tsx`      | `TemplatesPage`: list, create (then open), rename, delete        |
| `/templates/[id]` | `app/templates/[id]/page.tsx` | `<Main key={id} templateId={id} />`: the editor for one template |
| `/sent`           | `app/sent/page.tsx`           | `SentEmailsPage`: sent-emails log and a drawer with the email    |

- The route components are thin: they only pick a client component from `src/`. The
  `/templates/[id]` route awaits `params` (a Promise in Next 16) and renders `Main` with
  `key={id}`, so moving between templates resets the editor, its tree and its modals.
- `app/layout.tsx` sets `dynamic = "force-dynamic"`. The Content-Security-Policy nonce differs per
  request, and a prerendered page would carry no nonce, so its scripts would be blocked. For the same
  reason the app cannot be a static export.
- The layout resolves the theme on the server from the `theme` cookie and the
  `Sec-CH-Prefers-Color-Scheme` client hint, so the first paint already has the right colors.
  `AppShell` then keeps it in sync on the client and writes the cookie when the user changes it.

### Request pipeline (`proxy.ts`)

`proxy.ts` (Next 16's replacement for middleware) runs for page requests, but not for
`_next/static`, `_next/image`, `favicon.ico` or prefetches. For each request it:

1. creates a nonce (`btoa(crypto.randomUUID())`);
2. works out the browser-facing protocol and host, honoring `X-Forwarded-Proto` /
   `X-Forwarded-Host` behind a reverse proxy;
3. builds the policy with `buildContentSecurityPolicy()` from
   `src/security/contentSecurityPolicy.ts`, using the backend origins from `apiOriginsFor()`;
4. sets the policy on both the request (Next.js reads it there to nonce its own scripts) and the
   response, and asks Chromium for the color-scheme hint (`Accept-CH` / `Critical-CH`).

The policy allows only nonce'd scripts (`'strict-dynamic'`, plus `'unsafe-eval'` in dev), and
`connect-src` allows only `'self'`, the backend origins and the three provider origins in
`src/ai/providerOrigins.ts`. That file is kept separate from `providers.ts` so `proxy.ts` does not
bundle the AI SDK. Details and the threat model are in `docs/AI_AGENT.md`.

## 3. Application shell and theme

`src/shell/AppShell.tsx` is the frame around every page: a collapsible sidebar with **Templates**
and **Sent emails**, a header with `ThemeToggle`, and an antd `ConfigProvider` that applies the
light or dark algorithm. `navKey(pathname)` highlights **Templates** for `/templates` and every
`/templates/[id]`, and **Sent emails** for `/sent`.

`src/shell/themeMode.ts` holds the pure helpers shared by server and client:
`parseThemePreference()` (anything other than `light`/`dark` means `system`),
`parseColorSchemeHint()`, `resolveThemeMode()` and `themeCookie()` (one-year cookie,
`SameSite=Lax`). `AppShell` also sets `document.documentElement.style.colorScheme` and themes the
static `notification.*` holders, which render outside the React tree.

## 4. State and template model

### Templates

A template is a `TemplateSummary` (`id`, `name`, `createdAt`, `updatedAt`). Each template owns
**its own tree** and **its own element library**; node and element keys are unique only within a
template. `TemplatesPage` lists them and, after creating one, navigates to its editor.
`TemplateNameModal` is shared by create and rename; names are required, non-blank and at most
`TEMPLATE_NAME_MAX_LENGTH` (200) characters.

### The tree

The tree is an array of nodes (`TreeNodeData` in `src/api/main.types.ts`, generated from the
backend's OpenAPI contract). Each node has:

| Field      | Meaning                                                                           |
| ---------- | --------------------------------------------------------------------------------- |
| `key`      | Stable id, unique within the template                                             |
| `title`    | For a child node, the **placeholder** (e.g. `{{content}}`) it fills in its parent |
| `value`    | The node's HTML (may itself contain placeholders)                                 |
| `children` | Child nodes                                                                       |

The root is the first element of the array (`tree[0]`). Rendering walks the tree: in each parent's
`value`, the first remaining occurrence of a child's `title` is replaced by that child's rendered
HTML. Consequences that show up throughout the code:

- One placeholder occurrence holds exactly one child. A child whose placeholder is missing, or already
  filled by an earlier sibling, is not rendered.
- A placeholder that appears N times can hold N children.
- The replacement is literal: `renderTemplate()` uses a replacer **function**, so `$&`, `$$` and
  similar sequences in HTML are not expanded by `String.prototype.replace`.

### The element library

An `Element` also has `key`, `title` and `value`. Elements are reusable HTML snippets whose
placeholders become child nodes when the element is inserted into the tree.

### Node construction (`src/editor/Main/TemplateTree/nodeBuilders.ts`)

The manual tree UI and the AI tools build nodes with the same helpers:

- `extractPlaceholders(html)`: unique `{{name}}` placeholders (letters and digits only), in order
  of first appearance.
- `createNodeKey()`: `crypto.randomUUID()`, or a time + random fallback when it is missing
  (plain-http, non-localhost origins are not secure contexts).
- `buildHtmlNode()`: a leaf node with raw HTML.
- `buildElementItem()` / `buildElementNode()`: a node from a library element, with one child per
  placeholder, filled from `fills` (text), a `slots` node (another element), or left empty.

### Where state lives

There is no global store. Each page keeps its own React state and reloads from the backend after
changes:

- `Main` holds `template`, `templateTree`, `notFound`, `generatedTemplateLink`, the open
  state of the root and send modals, and `elementsVersion`. When the assistant changes the tree,
  `onAssistantChange("tree")` reloads it; when it changes the library, `elementsVersion` is bumped
  so the `Elements` panel refetches.
- `TemplateTree` keeps the open/closed state of its add and edit modals and the node they act on.
- `ChatPanel` keeps the conversation (`ModelMessage[]`), the visible log, busy/status state, the
  pending delete confirmation and an `AbortController` for **Stop**. `Main` renders it with
  `key={templateId}`, so each template gets a fresh chat.
- AI settings and the API key are the only state kept in browser storage (`src/ai/keyStore.ts`).

## 5. The editor page (`src/editor/Main/Main.tsx`)

`Main` loads the template (`getTemplate`) and its tree (`getTree`). A 404 from either shows a
"Template not found" result with a link back to `/templates`; other errors become an antd error
notification through `notifyError()`.

Layout:

- **Header row**: back link to `/templates`, the template name, **Add root element** (enabled only
  while the tree is empty), **Generate**, **Send email** (enabled only when the tree has content) and
  the generated link.
- **Left column**: the AI assistant. `ChatPanel` is loaded with `next/dynamic` and `ssr: false`,
  so the AI SDK is not part of the initial bundle.
- **Right column**: the live `Preview`, then collapsed **Template tree** and **Elements** panels for
  manual editing.

Actions:

| Action           | Code path                                                                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Add root element | `AddRootElementForm` → `saveTree(id, { treeData: [{ title: "root", key: "1", value, children: [] }] })`                                      |
| Generate         | `generate(id)` → `POST /templates/:id/generate`; shows a success notice and the returned URL, which opens in a new tab                       |
| Send email       | `SendEmailModal` → `sendEmail(id, { to, subject })`; 1–50 recipients (`MAX_RECIPIENTS`), subject up to 300 characters (`SUBJECT_MAX_LENGTH`) |

### Manual tree editing (`TemplateTree/`)

Each node title has a right-click menu with **Add**, **Edit** and **Delete**:

- **Add** opens `TemplateTree/AddElementForm`, which offers a library element (with fills for its
  placeholders) or raw HTML. `TemplateTree.onSubmitModalAdd` turns the form values into a request with
  `buildElementNode()` or `buildHtmlNode()` and calls `addTreeNode()`.
- **Edit** opens `TemplateTree/EditElementForm`, prefilled with the node's title and HTML. On submit
  it returns the form values plus the node's `key`; `TemplateTree` sends `title` and `value`
  with `updateTreeNode()`. The title is required; the HTML may be empty.
- **Delete** calls `deleteTreeNode()` straight away.

Every successful change calls `refresh` (which is `Main.getTreeData`), and every failure shows
`notifyError(...)` instead of failing silently.

`TemplateTree/treeDataElements.ts` is a leftover sample data module that nothing imports; it is
listed here only so readers do not mistake it for part of the model.

### Element library (`Elements/`)

`Elements.tsx` lists the template's library and supports add, edit and delete through its own
`AddElementForm` and `EditElementForm` (a different pair from the tree's forms), calling
`getAllElements`, `addElement`, `updateElement` and `deleteElement`.

## 6. Preview, generate, send and export

### Live preview

`Preview.tsx` renders the current tree **in the browser** with `renderTemplate()`
(`src/editor/Main/Preview/renderTemplate.ts`). It follows the same rules as the backend's
`POST /templates/:id/generate` (`generate-html.ts` in the backend repo), so the two must be changed
together. Rendering locally makes the preview update as soon as `Main` reloads the tree, without
writing the generated file. An empty tree shows "No email yet. Ask the assistant to build one, or add
a root element."

The HTML goes into `EmailFrame`, an `<iframe sandbox="" srcDoc={html} referrerPolicy="no-referrer">`.
Email HTML is untrusted (users, the assistant, stored sent emails), and the empty `sandbox` blocks
scripts, forms, popups and top navigation and gives the frame an opaque origin that cannot read the
editor's storage, where the API key lives. The sent-emails drawer uses the same component. A `srcdoc`
frame inherits the page's CSP, which is why `img-src`, `font-src` and `style-src` allow `https:`.

### Generate (export)

**Generate** asks the backend to render the template and store the HTML; the backend answers with a
URL, and the editor shows it as a link. The AI tool `generate` does the same from the chat. The
frontend does not download or post-process the HTML itself.

### Send and sent emails

**Send email** renders the template on the backend and records it in the sent-emails log
(`status: "logged"`); delivery is not configured yet. `/sent` lists the log newest first (without
HTML) with a client-side template filter, and opening a row fetches that entry with its HTML snapshot
and shows it in `EmailFrame`.

## 7. AI assistant and tools

```mermaid
sequenceDiagram
participant U as User
participant C as ChatPanel
participant A as runAgent
participant M as LLM provider
participant T as Editor tools
participant B as Backend
U->>C: message
C->>A: runAgent({ model, messages, tools, abortSignal, locale })
loop up to MAX_STEPS (12)
A->>M: generateText step
M-->>A: text or tool calls
A->>T: execute tool
T->>B: read / write tree or elements
T-->>C: onToolEvent (activity log), onChange (reload)
T-->>A: { ok, ... } or { ok: false, error }
end
A-->>C: text, hitStepLimit, responseMessages
```

### Modules

| File                        | Responsibility                                                                                                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/ai/agent.ts`           | System prompt (`buildSystemPrompt`, with a reply-language fallback from the browser locale), `MAX_STEPS = 12`, `runAgent()` around AI SDK `generateText` (at most one retry) |
| `src/ai/providers.ts`       | `PROVIDERS` (Google, OpenAI, Anthropic: labels, default and suggested models, key page), retired-model replacement, `createModel()` with a 60 s per-request timeout          |
| `src/ai/providerOrigins.ts` | Provider API origins allowed by the CSP                                                                                                                                      |
| `src/ai/keyStore.ts`        | The user's key in `memory`, `session` (default) or `local` storage; non-secret provider/model settings in `localStorage`                                                     |
| `src/ai/tools.ts`           | `createEditorTools({ templateId, confirm, onChange, onToolEvent })` and tree helpers (`freePlaceholders`, `findNode`)                                                        |
| `src/ai/compose.ts`         | Pure planning for `compose_blocks`: validation, placeholder insertion, node building, `replaceNode()`                                                                        |
| `src/editor/Main/Chat/`     | `ChatPanel` (chat UI, confirmations, stop, clear, errors) and `AiSettingsModal`                                                                                              |

### Tools

All tools are bound to one `templateId`. Each runs through the internal `run()` helper, which turns
thrown errors into `{ ok: false, error }` the model can read and reports every call to the chat log
through `onToolEvent`. Successful writes call `onChange("tree")` or `onChange("elements")`.

| Tool               | What it does                                                              | Confirms   |
| ------------------ | ------------------------------------------------------------------------- | ---------- |
| `get_tree`         | Tree overview with `freePlaceholders` and `notRendered` markers           |            |
| `get_node`         | One node's HTML, or snippets for nodes over 20,000 characters             |            |
| `list_elements`    | The template's library                                                    |            |
| `get_element`      | One or more library elements                                              |            |
| `create_root`      | Creates the root node                                                     |            |
| `add_html_node`    | Adds a raw-HTML child node                                                |            |
| `add_element_node` | Adds a node built from a library element                                  |            |
| `compose_blocks`   | Adds several library blocks in one call; `replace: true` replaces content | on replace |
| `update_node`      | Replaces a node's title and/or HTML                                       |            |
| `edit_node_text`   | Small text replacement inside a node                                      |            |
| `delete_node`      | Deletes a node and its children                                           | yes        |
| `create_element`   | Adds a library element                                                    |            |
| `update_element`   | Changes a library element                                                 |            |
| `delete_element`   | Deletes a library element                                                 | yes        |
| `generate`         | Generates the template and returns the URL                                |            |

There is no tool for sending email; that stays a user action.

`compose_blocks` validates every block before changing anything and reports all errors at once. It
then builds the new tree locally and saves it with one `saveTree()` (`PUT /templates/:id/tree`),
which the backend writes atomically. See `docs/AI_AGENT.md` for the full compose flow.

### Chat behaviour

- Destructive actions call `confirm()`, which `ChatPanel` shows as an inline confirmation; stopping
  the run resolves a pending confirmation as declined.
- **Stop** aborts the run through its `AbortController`; the chat then shows "Stopped.".
- When the model still wants to call tools after `MAX_STEPS`, `runAgent` sets `hitStepLimit` and
  the chat says the task may be unfinished.
- Model replies and tool output are rendered as text only, never as HTML, because the model can echo
  untrusted node HTML and an XSS could expose the user's key.

## 8. API client

`src/api/main.ts` is the only module that talks to the backend (ESLint forbids importing axios
elsewhere). Template ids and keys in paths are URL-encoded.

| Function         | Request                                        |
| ---------------- | ---------------------------------------------- |
| `listTemplates`  | `GET /templates`                               |
| `createTemplate` | `POST /templates`                              |
| `getTemplate`    | `GET /templates/:id`                           |
| `renameTemplate` | `PATCH /templates/:id`                         |
| `deleteTemplate` | `DELETE /templates/:id`                        |
| `getTree`        | `GET /templates/:id/tree`                      |
| `saveTree`       | `PUT /templates/:id/tree` (replace whole tree) |
| `addTreeNode`    | `POST /templates/:id/tree/nodes`               |
| `updateTreeNode` | `PATCH /templates/:id/tree/nodes/:key`         |
| `deleteTreeNode` | `DELETE /templates/:id/tree/nodes/:key`        |
| `getAllElements` | `GET /templates/:id/elements`                  |
| `addElement`     | `POST /templates/:id/elements`                 |
| `updateElement`  | `PATCH /templates/:id/elements/:key`           |
| `deleteElement`  | `DELETE /templates/:id/elements/:key`          |
| `generate`       | `POST /templates/:id/generate` → the URL       |
| `sendEmail`      | `POST /templates/:id/send`                     |
| `listSentEmails` | `GET /sent-emails`                             |
| `getSentEmail`   | `GET /sent-emails/:id`                         |

- **Backend URL** (`src/api/apiUrl.ts`): `http://localhost:9000` in development; otherwise the
  page's own protocol and hostname on port 9000. During server rendering it uses
  `NEXT_PUBLIC_API_URL` or the dev default. The CSP uses the same function.
- **Types**: `src/api/openapi.json` is a copy of the backend contract; `openapi.types.ts` is
  generated from it (`npm run api:sync`), and `main.types.ts` only aliases those types.
- **Errors**: `errorMessage()` prefers the backend's `{ error: { message } }`; `isNotFound()`
  detects a 404.

## 9. Layering rules

ESLint enforces the architecture rules from `AGENTS.md` (`eslint.config.mjs`):

- axios may only be imported by `src/api/`.
- `src/ai/` and `src/api/` may not import React, React DOM or Ant Design.
- `src/ai/` and `src/api/` may not depend on editor UI, except shared logic such as
  `TemplateTree/nodeBuilders`.
- `console.log` is not allowed; `console.warn` and `console.error` are.

## 10. Directory layout

```
app/
layout.tsx Root layout, theme from cookie + client hint, force-dynamic
page.tsx Redirects / to /templates
templates/page.tsx /templates → TemplatesPage
templates/[id]/page.tsx /templates/[id] → <Main key={id} templateId={id} />
sent/page.tsx /sent → SentEmailsPage
proxy.ts Per-request nonce CSP, color-scheme hint
src/
api/
main.ts All backend calls
main.types.ts Aliases over the generated OpenAPI types
openapi.json Copy of the backend contract
openapi.types.ts Generated types (do not edit by hand)
apiUrl.ts Backend URL resolution (shared with the CSP)
errors.ts errorMessage(), isNotFound()
ai/
agent.ts System prompt, MAX_STEPS, runAgent()
providers.ts Provider list, retired models, createModel()
providerOrigins.ts Provider origins for the CSP
keyStore.ts API key and AI settings storage
tools.ts Editor tools for the model
compose.ts Pure planning for compose_blocks
editor/Main/
Main.tsx Editor page for one template
notifyError.ts .catch handler that shows a failed call
AddRootElementForm/ Root node form
Chat/ ChatPanel, AiSettingsModal
Elements/ Library list and its add/edit forms
Preview/ Preview, EmailFrame, renderTemplate
SendEmailModal/ Recipients and subject
TemplateTree/ Tree, context menu, add/edit modals, nodeBuilders
security/contentSecurityPolicy.ts CSP builder
sent/SentEmailsPage.tsx Sent-emails log
shell/ AppShell, ThemeToggle, themeMode
templates/ TemplatesPage, TemplateNameModal
types/index.ts `TemplateTree` type used by the tree UI (`Record<string, string | object>`)
setupTests.ts Vitest/jsdom setup
e2e/ Playwright specs (backend and providers mocked)
scripts/pull-openapi.mjs Downloads the backend contract
docs/ This file, AI_AGENT.md, deployment, devcontainer, Playwright notes
```

## 11. Build, test and deployment

- **Checks**: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`
  (workflow `CI`), `npm run test:coverage` (workflow `Tests`, with coverage thresholds that act as
  a ratchet) and `npm run test:e2e` (workflow `E2E`, Playwright). `CI` also builds the Docker
  image.
- **Unit tests**: Vitest with jsdom; API modules are mocked, never called over the network.
- **Docker**: multi-stage `node:24-alpine` build using Next's `output: "standalone"`; serves on
  port 3000 as the `node` user. `NEXT_PUBLIC_API_URL` is inlined at build time.
