---
name: editor-conventions
description: "Change the email template editor UI, AI assistant or API client. Use when editing Main, TemplateTree, Elements, Preview, Chat, src/ai, src/api or the CSP."
---

# Editor conventions

- Editor UI lives in `src/editor/Main`, not `src/pages` (Next.js would treat `pages` as routes).
- The editor edits one template: `Main` gets `templateId` from `app/templates/[id]/page.tsx` and passes it to every component that calls the API. The list pages live in `src/templates` and `src/sent`; they reuse `notifyError` and `Preview/EmailFrame` from the editor.
- Interactive components need `"use client"`.
- All HTTP calls go through `src/api/main.ts`. Do not call axios from UI files.
- Components get and change data only through the React Query hooks in `src/queries/` (`useTree`, `useElements`, `useSaveTree`, `useAddElement`, …), never by importing `src/api/main` (ESLint enforces it outside tests). Do not copy query data into `useState` or reload it with `useEffect`.
- A new endpoint: a function in `src/api/main.ts`, then a hook in `src/queries/<resource>.ts` with its key from `src/queries/keys.ts`. A mutation invalidates every key whose data it changes in `onSuccess` (tree and elements changes use `invalidateTree` / `invalidateElements`, which also mark the templates list stale). Return the invalidation promise when the caller should wait for the reload (e.g. before closing a dialog).
- Changes made outside the hooks (the AI tools in `src/ai/tools.ts` call `src/api/main.ts`) reach the screen through `onAssistantChange` in `Main.tsx`, which invalidates the changed resource.
- Types belong in `src/api/main.types.ts` and `src/types`. API types are generated from the backend contract: `npm run api:sync`, never edited by hand in `openapi.types.ts`.
- Prefer Ant Design components already used in the screen (Button, Modal, Tree, List).
- Keep the tree and elements list working when the backend is down: do not crash the page on a failed fetch. Show a failed query with `useErrorNotification(query.error, "Could not …")` and end every `mutateAsync()` with `.catch(notifyError("Could not …"))` (both in `src/editor/Main/notifyError.ts`). A 404 on the template shows the "Template not found" page instead.
- Tests render components with `renderWithQueryClient` (`src/test/renderWithQueryClient.tsx`, a fresh cache without retries per test) and still mock `@/api/main`.
- `src/ai/` (providers, tools, agent loop, key storage) has no React or antd imports. UI for it lives in `src/editor/Main/Chat/`.
- `ChatPanel` stays lazy-loaded with `next/dynamic` in `Main.tsx`, so the AI SDK is not in the initial bundle.
- Model output is rendered as text only: no `dangerouslySetInnerHTML`, no markdown-to-HTML. Rules for new AI tools are in `docs/AI_AGENT.md`.
- The preview (`src/editor/Main/Preview/`) renders untrusted email HTML in a sandboxed iframe. Do not loosen the sandbox.
- A new external origin (API, AI provider, CDN, font) must be added to `src/security/contentSecurityPolicy.ts` with a test, or the browser blocks it.
