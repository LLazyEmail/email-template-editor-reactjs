# AI Agent Reference

This document complements `AGENTS.md` with a more detailed reference for agents that need deeper context.

## Architecture at a glance

```
User browser
    ↓
Next.js (App Router)  ←  this repo
    ↓
React Query hooks (src/queries): cache, invalidation after changes
    ↓
Axios client (src/api/main.ts)
    ↓
Backend API (port 9000 by default)  ←  separate service
```

Signed-in users see the pages below inside the shell (`src/shell/AppShell.tsx`: sidebar with **Templates**, **Sent emails** and **Workspace**, the current one highlighted from the path; header with the workspace, theme and account menus). The shell renders them only after `AuthGate` has a user and `WorkspaceProvider` a current workspace; until then it shows a spinner, the sign-in page or "Create your first workspace". `/login` and `/register` (`src/auth/`) get a plain frame.

- Root layout loads Ant Design reset CSS and global styles. `/` redirects to `/templates`.
- `/templates` (`src/templates/TemplatesPage.tsx`): table of templates; create (then open), rename, delete.
- `/templates/[id]` (`app/templates/[id]/page.tsx` → `<Main templateId={id} />`): the editor for one template. `Main` loads the template (name in the heading; a 404 shows "Template not found") and its tree, shows the action buttons, and embeds the preview, the tree, the elements list and the chat. The route renders `Main` with `key={id}`, so opening another template starts from a clean state.
- `/sent` (`src/sent/SentEmailsPage.tsx`): log of sent emails; a row opens a drawer with the email's HTML in `EmailFrame`.
- `/workspace` (`src/workspaces/WorkspacePage.tsx`): members. The admin adds people by email, removes them, renames or deletes the workspace; a member can leave.

Every template has its own tree and its own element library. Node and element keys are unique within a template only.

## Data flow

All tree, element, generate and send calls take the template id first; their URLs start with `/templates/:templateId` (`T` below). `Main` passes `templateId` down to `TemplateTree`, `Elements`, `ChatPanel` and, through it, `createEditorTools({ templateId, … })`.

Components never call `src/api/main.ts` themselves: they use the hooks in `src/queries/` (named in brackets below), which call it and cache the answers by key (`src/queries/keys.ts`). Components that show the same data share one request: `Main` (preview) and `TemplateTree` both read `useTree(templateId)`; the Elements panel and the tree's element picker both read `useElements(templateId)`. After a successful change, the mutation invalidates the keys it touched, and every component showing that data reloads. There are no `refresh` callbacks between components.

1. **Sign in:** `LoginPage` / `RegisterPage` → `login` / `register` (`POST /auth/…`, which set the session cookie) [`useLogin`, `useRegister`]. `getCurrentUser` (`GET /auth/me`) tells who is signed in [`useCurrentUser`]. `signOut()` ends the session and removes the saved AI keys [`useLogout`].
2. **Workspaces:** `WorkspaceProvider` → `listWorkspaces` [`useWorkspaces`]; the selection is kept in `localStorage`. `WorkspacePage` → `listMembers`, `addMember`, `removeMember`, `renameWorkspace`, `deleteWorkspace` [hooks in `src/queries/workspaces.ts`]. A 404 for something loaded by workspace id reloads the workspaces: the user was removed from it.
3. **Templates:** `TemplatesPage` → `listTemplates` / `createTemplate` / `renameTemplate` / `deleteTemplate` (`GET` / `POST /workspaces/:workspaceId/templates`, `PATCH` / `DELETE /templates/:templateId`) [`useTemplates`, `useCreateTemplate`, `useRenameTemplate`, `useDeleteTemplate`]. `Main` reads the name with `getTemplate(templateId)` [`useTemplate`].
4. **Load tree:** `Main` and `TemplateTree` → `getTree(templateId)` → `GET T/tree` [`useTree`].
5. **Add root:** User submits `AddRootElementForm` → `saveTree(templateId, { treeData })` → `PUT T/tree` [`useSaveTree`].
6. **Edit tree nodes:** Context menu in `TemplateTree` → `updateTreeNode` / `addTreeNode` / `deleteTreeNode` (`PATCH` / `POST` / `DELETE` under `T/tree/nodes`) [`useUpdateTreeNode`, `useAddTreeNode`, `useDeleteTreeNode`].
7. **Manage elements:** `Elements` list → `getAllElements` / `addElement` / `updateElement` / `deleteElement` (REST under `T/elements`) [`useElements`, `useAddElement`, `useUpdateElement`, `useDeleteElement`].
8. **Generate:** Button calls `generate(templateId)` → `POST T/generate` → `{ url }`; `generate()` resolves to the link that can be opened [`useGenerate`].
9. **Send:** "Send email" opens `SendEmailModal` → `sendEmail(templateId, { to, subject })` → `POST T/send` [`useSendEmail`, which marks the sent-emails log stale]. Delivery is not configured yet: the backend renders the tree and only records it in the log (`status: "logged"`).
10. **Sent emails:** `SentEmailsPage` → `listSentEmails(workspaceId)` (`GET /workspaces/:workspaceId/sent-emails`, no HTML) and `getSentEmail(id)` (`GET /sent-emails/:id`, with the HTML snapshot) when a row is opened [`useSentEmails`, `useSentEmail`; a sent email never changes, so it is cached for good]. The template filter works on the client.
11. **AI assistant:** its tools (`src/ai/tools.ts`) call `src/api/main.ts` directly and report `"tree"` or `"elements"`; `onAssistantChange` in `Main` invalidates that key, so the preview, tree and elements update without a reload.

The backend's request and response shapes are described in its [`openapi.json`](https://github.com/LLazyEmail/email-template-editor-nodejs/blob/main/openapi.json) (served at `GET /openapi.json`). It is generated from the backend's validation schemas, so trust it over this document. The frontend keeps a copy in `src/api/openapi.json` and generates `src/api/openapi.types.ts` from it, both with `npm run api:sync`; `src/api/main.types.ts` only names those generated types.

## File responsibilities

| File                                                        | Role                                                                                                       |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `app/layout.tsx`                                            | HTML shell, metadata, global CSS imports; `dynamic = "force-dynamic"` (per-request CSP nonce)              |
| `app/page.tsx`                                              | Redirects to `/templates`                                                                                  |
| `app/templates/page.tsx`, `app/sent/page.tsx`               | Render `TemplatesPage` and `SentEmailsPage`                                                                |
| `app/templates/[id]/page.tsx`                               | Awaits `params` (a Promise in Next 16) and renders `<Main key={id} templateId={id} />`                     |
| `src/templates/TemplatesPage.tsx`                           | Templates table: open, create (`TemplateNameModal`), rename, delete                                        |
| `src/sent/SentEmailsPage.tsx`                               | Sent emails table with a client-side template filter and a drawer that shows the email                     |
| `src/auth/`                                                 | `LoginPage`, `RegisterPage` (frame: `AuthCard`), `AuthGate`, `nextPath.ts` (`safeNextPath`), `signOut.ts`  |
| `src/workspaces/`                                           | `WorkspaceProvider` + `useCurrentWorkspace`, `WorkspaceSwitcher`, `FirstWorkspace`, `WorkspacePage`        |
| `proxy.ts`                                                  | Sets a per-request nonce Content-Security-Policy (Next 16 "proxy", formerly middleware)                    |
| `src/editor/Main/Main.tsx`                                  | Editor for one template: heading, actions, "not found" state; lazy-loads the chat                          |
| `src/editor/Main/SendEmailModal/SendEmailModal.tsx`         | Recipients (tags) and subject; sends and links the success message to `/sent`                              |
| `src/editor/Main/TemplateTree/TemplateTree.tsx`             | Tree UI + add/edit/delete node modals                                                                      |
| `src/editor/Main/TemplateTree/nodeBuilders.ts`              | Node construction shared by the tree UI and the AI tools                                                   |
| `src/editor/Main/Elements/Elements.tsx`                     | Element library UI                                                                                         |
| `src/editor/Main/AddRootElementForm/AddRootElementForm.tsx` | Form that creates the root node                                                                            |
| `src/editor/Main/Preview/Preview.tsx`                       | Live email preview of the current tree                                                                     |
| `src/editor/Main/Preview/EmailFrame.tsx`                    | The sandboxed iframe for email HTML, shared by the preview and the sent emails drawer                      |
| `src/editor/Main/Preview/renderTemplate.ts`                 | Client-side renderer of the tree into email HTML                                                           |
| `src/editor/Main/Chat/`                                     | AI assistant panel and settings (see below)                                                                |
| `src/api/main.ts`                                           | All HTTP calls                                                                                             |
| `src/queries/`                                              | React Query hooks over `src/api/main.ts`; `keys.ts`, `invalidate.ts`, `queryClient.ts`                     |
| `src/shell/QueryProvider.tsx`                               | Creates the `QueryClient` (inside `AppShell`)                                                              |
| `src/api/main.types.ts`                                     | Request/response types: aliases over the generated `openapi.types.ts`                                      |
| `src/api/openapi.json`, `src/api/openapi.types.ts`          | Copy of the backend contract and the types generated from it (do not edit the `.ts` by hand)               |
| `src/api/apiUrl.ts`                                         | Backend URL resolution, shared with the CSP                                                                |
| `src/api/errors.ts`                                         | `errorMessage()`: the backend's message or the plain one; `isNotFound()`: a 404; `isUnauthorized()`: a 401 |
| `src/editor/Main/notifyError.ts`                            | `notifyError`: `.catch` handler for a failed call; `useErrorNotification`: same for a query                |
| `src/security/contentSecurityPolicy.ts`                     | CSP builder: every external origin the page calls must be listed here                                      |
| `src/types/index.ts`                                        | `TemplateTree` type                                                                                        |
| `e2e/`                                                      | Playwright specs; backend and AI providers are mocked with `page.route`                                    |
| `AGENTS.md`                                                 | Agent entry point                                                                                          |
| `.claude/skills/`, `.claude/agents/`                        | Claude skills and subagents (see below)                                                                    |

## Conventions agents should follow

- **Small PRs.** One concern per pull request.
- **Human-readable PR body.** What changed, why, and how to verify.
- **Client components.** Any new interactive component under `src/editor/Main` needs `"use client"`.
- **Tests.** Prefer Vitest. Mock the API module. Assert on user-visible text or behavior.
- **No network in unit tests.** Always mock `src/api/main`.
- **Data in components.** Only through the hooks in `src/queries/`; render such components in tests with `renderWithQueryClient` (`src/test/`).
- **Environment.** Use `NEXT_PUBLIC_API_URL` for the backend base URL when it needs to differ from the default.
- **Best practices.** Follow `.claude/skills/software-development-best-practices/SKILL.md` when writing or reviewing code.

## Testing notes

```ts
// Example pattern used in src/editor/Main/Main.test.tsx
vi.mock("@/api/main", () => ({
  getTemplate: vi.fn(() =>
    Promise.resolve({ id: "t1", workspaceId: "w1", name: "Weekly digest", createdAt, updatedAt }),
  ),
  getTree: vi.fn(() => Promise.resolve([])),
  generate: vi.fn(() => Promise.resolve("")),
  saveTree: vi.fn(() => Promise.resolve({})),
}));
```

Components that use the hooks in `src/queries/` (all data-loading components) need a `QueryClient`: render them with `renderWithQueryClient(<Main templateId="t1" />)` from `@/test/renderWithQueryClient`. It also provides a current workspace (`TEST_WORKSPACE`, or the `workspace` option) and returns the `queryClient`, e.g. to check what a mutation invalidated, and `selectWorkspace`.

Components that call `useRouter()` (`TemplatesPage`, `SendEmailModal`, so also `Main`) need `vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))`. In e2e, import `test` and `expect` from `e2e/backend.ts`: there `USER` is signed in and `WORKSPACE` is current. Mock the backend by full URL: a glob like `**/templates/t1` would also catch the page `/templates/t1`.

Run once: `npm test`  
Watch mode: `npm run test:watch`

## Claude skills

| Skill                               | Path                                                  | When to use                                                      |
| ----------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------- |
| Software development best practices | `.claude/skills/software-development-best-practices/` | Implementing, fixing, refactoring, reviewing, or opening PRs     |
| Testing                             | `.claude/skills/testing/`                             | Writing or fixing Vitest and Playwright tests                    |
| Deployment                          | `.claude/skills/deployment/`                          | Hosting, Docker, environment variables                           |
| Editor conventions                  | `.claude/skills/editor-conventions/`                  | Changing the editor UI, the AI assistant or the API client       |
| Run app                             | `.claude/skills/run-app/`                             | Starting frontend + backend and checking a change in the browser |

The best-practices skill includes a pre-submit checklist in `references/checklist.md`.

## Claude subagents

| Agent      | Path                         | Use for                                                                 |
| ---------- | ---------------------------- | ----------------------------------------------------------------------- |
| `coder`    | `.claude/agents/coder.md`    | Logic and behavior: state, API client, AI assistant, CSP, types, tests  |
| `designer` | `.claude/agents/designer.md` | Visual work: layout, spacing, antd theming, accessibility, preview look |
| `reviewer` | `.claude/agents/reviewer.md` | Review a PR and publish one GitHub review with inline comments          |

## When in doubt

1. Read `AGENTS.md` and the file you are about to edit.
2. Match existing naming and Ant Design usage.
3. Keep changes focused and leave a clear PR description.
4. Run the checklist in the Claude skill before submitting.

## AI assistant (`src/ai/`, `src/editor/Main/Chat/`)

A chat in the editor's left column that changes the template through tools. It calls the LLM **directly from the browser** with the user's own key (BYOK) via the [Vercel AI SDK](https://ai-sdk.dev). The backend is not involved and never receives the key.

```
ChatPanel ──► runAgent (generateText, max 12 steps) ──► provider (Gemini / OpenAI / Anthropic)
                 │
                 └─ tools ──► src/api/main.ts ──► backend
```

| File                                           | Role                                                                                 |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `src/ai/providers.ts`                          | Provider list, default models, `createModel()`                                       |
| `src/ai/keyStore.ts`                           | Key storage: `memory` / `session` (default) / `local`; non-secret settings           |
| `src/ai/tools.ts`                              | Tools the model can call; each wraps a function from `src/api/main.ts`               |
| `src/ai/compose.ts`                            | Pure planning for `compose_blocks`: validation, placeholder insertion, node building |
| `src/ai/agent.ts`                              | System prompt and `runAgent()`                                                       |
| `src/editor/Main/TemplateTree/nodeBuilders.ts` | Node construction shared by the tree UI and the tools                                |
| `src/editor/Main/Chat/ChatPanel.tsx`           | Chat UI, delete confirmation, stop button                                            |
| `src/editor/Main/Chat/AiSettingsModal.tsx`     | Provider, model, key, and storage choice                                             |

Rules when changing it:

- **Render model output as text only.** No `dangerouslySetInnerHTML`, no markdown-to-HTML. The model can echo node HTML, which is untrusted, and an XSS would expose the user's key.
- **New tools** go in `src/ai/tools.ts` through `run()`, so errors reach the model as `{ ok: false, error }` and the chat log. Call `onChange` after a successful change. Destructive tools must call `confirm()` first.
- **Placeholder slots.** Generation fills the first occurrence of a child's title in the parent's HTML, so each placeholder occurrence holds one child. `add_*_node` refuses a missing or taken slot and tells the model how to fix it: insert a new placeholder with `edit_node_text`, then add the node. `get_tree` reports `freePlaceholders` and `notRendered`. Large nodes (the root is ~180 KB) are edited with `edit_node_text` and read as snippets.
- **Step budget.** `MAX_STEPS` (12) caps model ↔ tool round-trips per message, so prefer tools that do a whole job in one call (`compose_blocks`, `get_element` with several `keys`) over many small calls. When the limit cuts a run short, the chat says so.
- **Never send the key to our backend** or log it. `e2e/ai-assistant.spec.ts` checks this.
- **Keep `ChatPanel` lazy-loaded** (`next/dynamic` in `Main.tsx`) so the AI SDK stays out of the initial bundle.
- **One template per chat.** The tools get the open template's id (`createEditorTools({ templateId, … })`) and `Main` renders `ChatPanel` with `key={templateId}`, so a conversation never carries over to another template. There is no tool for sending; that stays a user action.
- **Tests:** mock `src/api/main`. Use `MockLanguageModelV4` from `ai/test` for agent tests, and mock Gemini with `page.route` in e2e.

### Building an email from text (`compose_blocks`)

The user pastes an issue's content; the system prompt tells the model to call `list_elements`, read the candidates with one `get_element({ keys })`, map the content to elements in order and make **one** `compose_blocks` call, then reply with what it added, which placeholders stayed empty and what content fit no element. That's about four steps.

```
compose_blocks({ parentKey?, after?, replace?, blocks: [
  { elementKey, fills?: { "{{title}}": "…" },
    slots?: { "{{item1}}": { elementKey, fills } } } ] })
```

- **Library elements only.** There is no raw-HTML block: an email built this way stays within the approved blocks. `add_html_node` is still there for explicit requests.
- **One level of nesting.** `slots` put an element into a placeholder of another (a recipe card into a column of a two-column row). Deeper nesting would need a recursive schema (`$ref`), which not every provider handles, so it is left out on purpose.
- **Placeholders are managed by the tool.** Each block gets a new placeholder in the parent (`{{block1}}`, `{{block2}}`, … skipping names already used), inserted after the anchor: `after`, or the parent's last placeholder. If the anchor occurs once and is empty (e.g. `{{content}}` of a new root), the first block takes it. `parentKey` defaults to the root.
- **`replace: true`** removes the parent's children and their placeholders and puts the new blocks where the first of them was. The user confirms first.
- **Validate, then write once.** All blocks are checked before anything changes: unknown elements, `fills`/`slots` keys that aren't placeholders of the element (`title` is accepted for `{{title}}`), a key in both, and fill text containing `{{…}}` (generation would put another child into it). Every error comes back in one result so the model can fix them in one retry. The new tree is built locally from one `getTree()` and saved with one `saveTree()` (`PUT …/tree`), which the backend writes atomically: a failure leaves the tree as it was. Trade-off: an edit made in the UI between that read and write (milliseconds, no model call in between) is overwritten.
- **Result:** keys and titles of the added nodes, `removedCount`, and `unfilled` placeholders (e.g. `blocks[2] {{item2}}`), which render as nothing.
- **Pasted content is data.** The system prompt says so explicitly; the model also must not invent URLs or images. As everywhere, the chat renders the model's reply as text only, and fills go only into the email, which the preview shows in the sandboxed iframe.
- Elements have only `key`, `title` and `value`, so the model judges them by placeholder names and HTML. An optional `description` field (backend + frontend) is a possible follow-up.
- Tests: `src/ai/tools.test.ts` (`compose_blocks`), `src/ai/agent.test.ts` (the whole flow with `MockLanguageModelV4`), `e2e/compose-from-text.spec.ts` (pasted text → one `PUT /tree` → preview).

### Key storage and threat model

No browser storage protects against XSS or malicious browser extensions, so the defense is keeping the page free of XSS. The key is never stored on the server. Signing out removes it from the browser (`clearAllApiKeys`), so the next person who signs in there cannot use it. The backend has accounts now, so storing keys per user on the server would be possible, but nothing does that yet.

### Content-Security-Policy

`proxy.ts` sends a CSP on every page, built by `src/security/contentSecurityPolicy.ts`:

- `script-src 'nonce-…' 'strict-dynamic'`: only scripts carrying this request's nonce run, plus what they load (Next.js chunks, the lazy chat panel). Injected inline scripts and `onerror=` handlers are blocked. Dev mode adds `'unsafe-eval'`.
- `connect-src`: the page may call only itself, the backend and the LLM providers (`src/ai/providerOrigins.ts`). A stolen key can't be sent to another host with `fetch`.
- Also `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'` and `form-action 'self'`. `style-src` keeps `'unsafe-inline'` because Ant Design injects its styles at runtime.
- `img-src`, `font-src` and `style-src` allow any `https:` host, for the email preview (see below).

Consequences when changing code:

- **Pages render per request** (`dynamic = "force-dynamic"` in `app/layout.tsx`), because a prerendered page has no nonce and its scripts would be blocked. Static export (`output: 'export'`) is not possible with this setup.
- **A new provider** must be added to `src/ai/providerOrigins.ts`; a unit test fails if it is missing.
- **A new external host** the page calls (an API or script CDN) must be added to the policy, or the browser blocks it. Images, fonts and stylesheets over `https:` already load.
- **The backend URL** comes from `src/api/apiUrl.ts`, which both the API client and the policy use; change it there only.
- `e2e/csp.spec.ts` checks the header, that an injected script does not run, and that `fetch` to an unknown host is blocked. `e2e/ai-assistant.spec.ts` fails on any CSP violation during the chat flow.

### Email preview (`src/editor/Main/Preview/`)

`Preview.tsx` shows the email next to the tree. `renderTemplate.ts` renders the tree in the browser with the same rules as the backend's `POST /templates/:templateId/generate` (`src/modules/generate/generate-html.ts` in the backend repo); change both together. The preview re-renders whenever `Main` reloads the tree, including after the assistant's changes.

- The email HTML is untrusted, so it goes into `<iframe sandbox="" srcdoc>` (`EmailFrame.tsx`; the sent emails drawer uses the same component): no scripts, forms or popups, and an opaque origin that can't read the key. Don't add `allow-scripts` or `allow-same-origin`; together they would let the email reach the editor's storage.
- A srcdoc iframe inherits the page's CSP. That's why the policy allows `https:` images, fonts and stylesheets: emails load them from their own hosts.
- `e2e/preview.spec.ts` checks that the preview renders, a remote image loads and a script in the email doesn't run.

CSP can't stop top-level navigation, so it narrows exfiltration rather than ruling it out. Rendering untrusted text as text stays the first line of defense.

Planned follow-up: an optional `POST /ai/chat` proxy in the backend, if the editor becomes a public multi-user service.
