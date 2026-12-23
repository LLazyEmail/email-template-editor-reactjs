# AI Agent Guide — email-template-editor-reactjs

> **Audience:** Other AI coding agents (Cursor, Copilot, Claude, Grok, etc.) working on this repository.
> **Purpose:** Give agents enough context to make safe, consistent changes without rediscovering the project layout or conventions.

## Read this first

1. This file — layout and rules.
2. [`docs/AI_AGENT.md`](docs/AI_AGENT.md) — data flow and file roles.
3. [`.claude/skills/software-development-best-practices/SKILL.md`](.claude/skills/software-development-best-practices/SKILL.md) — how to change code well.
4. [`README.md`](README.md) — product goal, problems solved, charts, screenshots.

## Project overview

This is a **visual email template editor**. Users build a tree of email elements, edit them, and generate HTML templates. The frontend talks to a separate backend API (default port `9000`).

**Stack:**

- Next.js 16 (App Router, Turbopack)
- React 19
- Ant Design 6
- Axios for API calls, TanStack Query (React Query 5) for loading and caching them in components
- TypeScript
- Vitest + Testing Library for tests

## Directory map

```
app/                          # Next.js App Router entry
  layout.tsx                  # Root layout (Ant Design reset + global CSS)
  page.tsx                    # Home page → redirects to /templates
  templates/page.tsx          # /templates → <TemplatesPage /> (list of templates)
  templates/[id]/page.tsx     # /templates/[id] → <Main templateId={id} /> (the editor)
  sent/page.tsx               # /sent → <SentEmailsPage /> (log of sent emails)
  workspace/page.tsx          # /workspace → <WorkspacePage /> (members; rename, delete, leave)
  login/, register/           # /login, /register → sign in, create an account (the only pages without a session)
proxy.ts                      # Per-request nonce Content-Security-Policy + color-scheme client hint (Next 16 "proxy", formerly middleware)


src/
  api/
    main.ts                   # Axios API client
    main.types.ts             # Request/response types (aliases over openapi.types.ts)
    openapi.json              # Copy of the backend's API contract (npm run api:sync)
    openapi.types.ts          # Generated from openapi.json (npm run api:sync), do not edit
    apiUrl.ts                 # Backend URL resolution (shared with the CSP)
    errors.ts                 # errorMessage(): readable message from a failed API call
  queries/                    # React Query hooks over src/api/main.ts: keys.ts, queryClient.ts, invalidate.ts, one file per resource
  ai/                         # AI assistant (no React): providers, tools, agent loop, keyStore
  editor/Main/                 # Editor UI (client components)
    Main.tsx                  # Editor screen for one template (templateId prop): header, toolbar, workspace
    Elements/                 # Element list + add/edit modals
    TemplateTree/             # Tree view + context-menu actions
    AddRootElementForm/       # Form to create the root node
    Chat/                     # AI assistant panel (left column) + settings (lazy-loaded)
    Preview/                  # Live email preview + client-side renderer; EmailFrame (sandboxed iframe, reused by src/sent)
    SendEmailModal/           # "Send email" dialog: recipients + subject → sendEmail()
  templates/                  # Templates list page: create, rename, delete, open in the editor
  sent/                       # Sent emails log page with a drawer that shows the sent HTML
  security/                   # Content-Security-Policy builder
  auth/                       # Sign-in and sign-up pages, AuthGate (redirects to /login), safeNextPath, signOut
  workspaces/                 # Current workspace (WorkspaceProvider, useCurrentWorkspace), switcher, members page
  shell/                      # App frame: sidebar navigation, header with the workspace, theme and account menus (theme: System/Light/Dark, cookie + OS hint, read in app/layout.tsx), QueryProvider
  test/                       # Test helpers: renderWithQueryClient
  types/                      # Shared types (e.g. TemplateTree)
  index.css                   # Global styles
  setupTests.ts               # Vitest setup (jest-dom, matchMedia/ResizeObserver polyfills)
e2e/                          # Playwright specs (backend and AI providers are mocked with page.route)
  backend.ts                  # Backend origin, a signed-in `test` to use instead of Playwright's, the sample template t1 and mockTemplate(); mock backend URLs in full
public/                       # favicon.ico, robots.txt

.claude/skills/               # Claude skills: best practices, testing, deployment, editor conventions, run-app
.claude/agents/               # Claude subagents: coder (logic, tests), designer (visual work), reviewer (PR review + comments)
.claude/settings.json         # Shared Claude Code settings: allowed commands, format+lint hook
.claude/hooks/                # Hook scripts (format-and-lint.sh)
.mcp.json                     # MCP servers: Next DevTools (dev-server errors/routes), Playwright (browser)
docs/AI_AGENT.md              # Extended agent reference
docs/screenshots/             # Screenshots for the README
.github/workflows/            # CI on Node 24 (.nvmrc): ci.yml (lint, typecheck, format, build, Docker), test.yml (Vitest), e2e.yml (Playwright)
.github/                      # PR template, issue forms (bug, feature), CODEOWNERS
Dockerfile                    # Node 24, multi-stage, runs the standalone server as user node (port 3000)
.nvmrc                        # Node major used by CI, Docker and the devcontainer
vitest.config.mts             # Vitest config (jsdom, setup file, path alias)
next.config.js
tsconfig.json                 # Paths: @/* → ./src/*
```

## Important conventions

### Client vs server components

- Anything that uses hooks, Ant Design, `window`, or browser APIs must be a **client component**.
- Add `"use client";` at the top of the file.
- Currently marked client: `Main.tsx`, `Elements.tsx`, `TemplateTree.tsx`, `Preview.tsx`, `Preview/EmailFrame.tsx`, `SendEmailModal/SendEmailModal.tsx`, `Chat/ChatPanel.tsx`, `Chat/AiSettingsModal.tsx`, `src/templates/TemplatesPage.tsx`, `src/templates/TemplateNameModal.tsx`, `src/sent/SentEmailsPage.tsx`, the components in `src/auth/` and `src/workspaces/`, `src/shell/AppShell.tsx`, `src/shell/UserMenu.tsx`, `src/shell/LoadState.tsx`, `src/shell/QueryProvider.tsx`.
- Routes (`app/`) stay server components that render one client page component. Dynamic `params` are a Promise in Next 16: `const { id } = await params`.
- Theme: colors come from antd tokens (`var(--ant-…)` in CSS, `theme.useToken()` in TSX) so they follow the dark theme; do not hard-code light colors.
- Pages are rendered per request (`export const dynamic = "force-dynamic"` in `app/layout.tsx`) because the CSP nonce changes on every request. Do not switch to static export (`output: "export"`).
- New interactive UI under `src/editor/Main/**`, `src/templates/`, `src/sent/`, `src/auth/` and `src/workspaces/` should also be client components.

### API client (`src/api/main.ts`)

- Default backend: `http://localhost:9000`.
- Override with `NEXT_PUBLIC_API_URL`.
- The URL helper avoids touching `document` during SSR.
- Do not import this module from pure server components without care.
- Do not call `axios` directly from UI components.

### Accounts and workspaces

- The backend decides who may do what; it checks every request. `AuthGate` and hidden buttons are only convenience, never the protection.
- The session is an `HttpOnly` cookie that the code cannot read. Every call must go through the axios instance in `src/api/main.ts` (`withCredentials`). Who is signed in: `useCurrentUser()` (null = nobody). Any 401 sets it to null (`src/queries/queryClient.ts`), and `AuthGate` then opens `/login?next=…`.
- Pages inside the shell always have a user and a workspace: `useCurrentWorkspace().current`. Lists (templates, sent emails, members) are loaded per workspace; a template or sent email by its id alone. Opening a template of another workspace switches to it.
- Roles: `admin` (created the workspace) manages members and the workspace; `member` works with the templates. Someone outside gets 404.
- `next` in the URL is untrusted: pass it through `safeNextPath()`.
- Anything personal kept in the browser must be removed in `src/auth/signOut.ts`, as the AI keys are.
- Open `http://localhost:3000` in development, not `127.0.0.1`: the cookie belongs to `localhost`.

### Data in components (`src/queries/`)

- Components load and change data **only through the React Query hooks in `src/queries/`**, never by importing `src/api/main` (ESLint enforces it in `src/editor`, `src/templates`, `src/sent`, `src/shell`, `src/auth`, `src/workspaces`; tests may import it to mock it). No `useEffect` + `useState` copies of server data.
- Hooks wrap the functions of `src/api/main.ts`; axios stays in `src/api/`. `src/queries/` may use React but not antd or editor UI.
- Keys come from `src/queries/keys.ts`. Each mutation invalidates what it changed: tree or elements → `tree(id)` / `elements(id)` + the templates list (its `updatedAt`); template create/rename/delete → the templates list; send → the sent-emails logs. Signing in or out drops the whole cache.
- The `QueryClient` is created in `src/shell/QueryProvider.tsx` (inside `AppShell`): one retry for network errors and 5xx, none for 4xx, no refetch on window focus. In `npm run dev` it also renders the TanStack Query Devtools (the button above Next's dev indicator, bottom-right).
- The AI tools (`src/ai/tools.ts`) call `src/api/main.ts` directly; `Main.tsx` invalidates what they report in `onAssistantChange`.

### Styling

- Ant Design 6 (`antd`). Reset CSS is imported in `app/layout.tsx`.
- Prefer Ant Design components over custom CSS when possible.
- Global styles live in `src/index.css`.

### Tests

- Runner: **Vitest** (`npm test` / `npm run test:watch`). `npm run test:coverage` checks coverage thresholds (CI runs it).
- Config: `vitest.config.mts`.
- Setup: `src/setupTests.ts` (jest-dom matchers + cleanup).
- Mock API calls with `vi.mock("@/api/main", …)` so tests do not hit the network.
- Render components that use `src/queries` hooks with `renderWithQueryClient` (`src/test/renderWithQueryClient.tsx`): a fresh cache per test, no retries, and `TEST_WORKSPACE` as the current workspace.
- Tests live next to the code (`*.test.ts(x)`). Example: `src/editor/Main/Main.test.tsx`.
- E2E: Playwright specs in `e2e/` (`npm run test:e2e`).

### Lint and format

- ESLint 9 flat config (`eslint.config.mjs`): `eslint-config-next` (core-web-vitals + typescript) plus import rules that enforce the layering below. Prettier formats everything (`.prettierrc.json`, width 100).
- `axios` is allowed only in `src/api/`. `src/ai/` and `src/api/` must not import React, antd or editor UI (`TemplateTree/nodeBuilders` is shared logic and allowed).
- No `console.log` (`no-console` is an error). `console.warn` and `console.error` are allowed for reporting real failures.
- Do not silence a rule to get green. If a rule is wrong for one line, use `// eslint-disable-next-line <rule> -- <reason>`.

### TypeScript

- TypeScript 6. Do not upgrade to 7 yet: `typescript-eslint` does not support it (Renovate is limited to `<7`).
- `openapi-typescript` declares a peer of TypeScript 5; `overrides` in `package.json` points it at the project's TypeScript. Remove the override once it supports 6.
- Strict mode is on.
- Path alias `@/*` maps to `src/*`.
- Prefer explicit types from `src/api/main.types.ts` and `src/types`. API types are aliases over the generated `src/api/openapi.types.ts`; do not hand-write payload shapes.

## Agent tooling

- **Claude Code settings** (`.claude/settings.json`): common checks (`npm run lint|typecheck|test|build`, `git status|diff|log`) run without a prompt; `.env` files cannot be read. Personal overrides go to `.claude/settings.local.json` (git-ignored).
- **Format + lint hook**: after every Edit/Write, `.claude/hooks/format-and-lint.sh` runs Prettier and `eslint --fix` on that file. Remaining ESLint errors come back to the agent; fix them, do not disable the rule.
- **MCP servers** (`.mcp.json`):
  - `next-devtools` — talks to the running `next dev` (`/_next/mcp`): `get_errors`, `get_logs`, `get_routes`, `compile_route`. Use it to check compilation while editing instead of `npm run build`.
  - `playwright` — a headless browser to open the editor, click through a flow and take screenshots.
- **Running the app**: see the `run-app` skill (frontend :3000 + backend :9000, reuse a running dev server).
- Other agents (Cursor, Copilot, Codex) read this file; the Claude-specific parts above are optional for them.

## Best practices (short)

- Small, focused changes. One concern per PR.
- Read the file you are about to edit.
- Keep public behavior covered by a test.
- Surface failures to the user; do not swallow errors.
- Match existing naming and patterns.
- Full checklist: `.claude/skills/software-development-best-practices/references/checklist.md`.

## Common tasks

### Add a new UI section

1. Create a component under `src/editor/Main/` (or a subfolder).
2. Add `"use client";` if it uses hooks/state/antd.
3. Import and render it from `Main.tsx`.
4. Add or update a Vitest smoke/interaction test if the change is user-facing.

### Change an API call

1. Get the backend's current contract and regenerate the types: `npm run api:sync` (`OPENAPI_URL=http://localhost:9000/openapi.json npm run api:sync` for a local backend or an unmerged backend branch). Commit both `src/api/openapi.json` and `src/api/openapi.types.ts`; a test fails if they disagree.
2. Update the function in `src/api/main.ts`; add or adjust an alias in `src/api/main.types.ts` if a new schema is needed.
3. Run `npm run typecheck`: callers that no longer match the contract fail here. Fix them in `Main.tsx`, `Elements.tsx`, `TemplateTree.tsx`, `SendEmailModal.tsx`, `src/templates/`, `src/sent/`, `src/auth/`, `src/workspaces/` or `src/ai/tools.ts`.
4. Keep the mock in tests in sync.

### Run locally

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint         # ESLint: Next.js rules + architecture import rules
npm run typecheck    # tsc --noEmit
npm run format       # Prettier
npm test
npm run build
```

### Docker

```bash
docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t email-template-editor .
docker run -p 3000:3000 email-template-editor
```

## CI

- Workflows in `.github/workflows/`: `ci.yml` (lint, typecheck, format check, build, Docker image), `test.yml` (Vitest with coverage thresholds), `e2e.yml` (Playwright; report uploaded on failure)
- Triggers: push and pull requests to `master`
- Node: 24 from `.nvmrc` (same as Dockerfile and devcontainer)
- Failures block merge. Keep the workflow green.

## Things to avoid

- Do not reintroduce Create React App (`react-scripts`).
- Do not call a new external host from the page without adding it to the CSP (`src/security/contentSecurityPolicy.ts`); the browser will block it. See `docs/AI_AGENT.md`.
- Do not use `document` or `window` at module scope in files that may be imported during SSR.
- Do not call the real backend from unit tests.
- Avoid large drive-by refactors in the same PR as a feature or bug fix.
- Prefer small, focused commits with clear messages.
- Do not commit secrets or local `.env` files.

## Suggested workflow for agents

1. Read this file and the relevant source files before editing.
2. Create a feature branch from `master`.
3. Make the change, keeping client/server boundaries in mind.
4. Update or add a Vitest test when behavior changes.
5. Open a PR. Fill in `.github/pull_request_template.md` (what, why, how to verify, checklist).
6. Ensure CI passes (build, Vitest, Playwright).

## Related

- Backend is a separate service (not in this repo): [email-template-editor-nodejs](https://github.com/LLazyEmail/email-template-editor-nodejs). Frontend expects its REST API:
  - Accounts: `POST /auth/register` `{ email, name, password }`, `POST /auth/login` `{ email, password }`, `POST /auth/logout`, `GET /auth/me`. Everything below needs the session cookie, else `401 UNAUTHORIZED`.
  - Workspaces: `GET /workspaces`, `POST /workspaces` `{ name }`, `PATCH` / `DELETE /workspaces/:workspaceId` (admin), `GET …/members`, `POST …/members` `{ email }` (admin), `DELETE …/members/:userId` (admin, or yourself)
  - Templates: `GET` / `POST /workspaces/:workspaceId/templates` `{ name }`, `GET /templates/:templateId`, `PATCH /templates/:templateId` `{ name }`, `DELETE /templates/:templateId`
  - Tree (per template): `GET /templates/:templateId/tree`, `PUT …/tree`, `POST …/tree/nodes`, `PATCH …/tree/nodes/:key`, `DELETE …/tree/nodes/:key`
  - Elements (per template): `GET /templates/:templateId/elements`, `POST …/elements`, `PATCH …/elements/:key`, `DELETE …/elements/:key`
  - `POST /templates/:templateId/generate` → `{ url }`
  - `POST /templates/:templateId/send` `{ to, subject }` → the log entry. Delivery is not configured: the email is only logged (`status: "logged"`); an empty tree is `422 TREE_EMPTY`.
  - Sent emails: `GET /workspaces/:workspaceId/sent-emails` (newest first, no HTML), `GET /sent-emails/:id` (with the HTML snapshot)
  - Template ids and keys in paths are URL-encoded. An unknown template, or one of a workspace the user is not in, is `404 NOT_FOUND`. The link from `generate` works without signing in. Errors are `{ error: { code, message, details?, requestId } }`.
  - **Contract:** the backend's [`openapi.json`](https://github.com/LLazyEmail/email-template-editor-nodejs/blob/main/openapi.json) (OpenAPI 3.1, also served at `GET http://localhost:9000/openapi.json`) is the source of truth. The frontend keeps a copy in `src/api/openapi.json` and generates its types from it (see "Change an API call").
- Product description, charts, and screenshots: `README.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
