---
name: testing
description: "Write and fix tests for the email template editor. Use when adding Vitest unit tests, Playwright e2e tests, or debugging a failing test."
---

# Testing

## Unit tests (Vitest)

- Config: `vitest.config.mts`. Setup: `src/setupTests.ts`.
- Mock `src/api/main` completely. Never hit the network.
- Ant Design needs `window.matchMedia`. The setup file already polyfills it.
- Assert on visible text (`getByText`, `findByText`), not internals.

```ts
// Mock every function the component under test (and its children) imports.
// Tree, element, generate and send functions take the template id first: getTree("t1").
vi.mock("@/api/main", () => ({
  getTemplate: vi.fn(() =>
    Promise.resolve({ id: "t1", name: "Weekly digest", createdAt: "", updatedAt: "" }),
  ),
  getTree: vi.fn(() => Promise.resolve([])),
  saveTree: vi.fn(() => Promise.resolve({})),
  generate: vi.fn(() => Promise.resolve("")),
  getAllElements: vi.fn(() => Promise.resolve([])),
  addElement: vi.fn(() => Promise.resolve({})),
  updateElement: vi.fn(() => Promise.resolve({})),
  deleteElement: vi.fn(() => Promise.resolve({})),
  addTreeNode: vi.fn(() => Promise.resolve({})),
  updateTreeNode: vi.fn(() => Promise.resolve({})),
  deleteTreeNode: vi.fn(() => Promise.resolve({})),
}));
```

- Tests live next to the code (`Foo.test.tsx` beside `Foo.tsx`). Examples: `src/editor/Main/Main.test.tsx`, `src/editor/Main/Chat/ChatPanel.test.tsx`.
- AI agent tests: use `MockLanguageModelV4` from `ai/test` instead of a real provider (see `src/ai/agent.test.ts`).

Run: `npm test`. Coverage: `npm run test:coverage` (HTML report in `coverage/`).

## Coverage

- Thresholds in `vitest.config.mts` are a ratchet: CI fails if coverage drops below them.
- New code comes with tests, so coverage does not fall. When it goes up noticeably, raise the thresholds in the same PR. Never lower them to get green.

## E2E (Playwright)

- Config: `playwright.config.ts`. Specs: `e2e/`.
- Import `test` and `expect` from `e2e/backend.ts`, not from `@playwright/test`: a user is signed in and has a workspace.
- Intercept the backend with `page.route` so tests do not need it. The editor is at `/templates/t1`: mock `GET /templates/t1` with `mockTemplate(page)` from `e2e/backend.ts`, and `**/templates/t1/tree` / `**/templates/t1/elements`. Give backend URLs in full (`API_URL` from `e2e/backend.ts`) when the path could also match a page, e.g. `/templates` or `/templates/t1`.
- Components that use `useRouter()` (`TemplatesPage`, `SendEmailModal`, and so `Main`) need `vi.mock("next/navigation", …)` in unit tests.
- Mock AI providers with `page.route` too (see `e2e/ai-assistant.spec.ts`), and check the key never reaches our backend.
- `e2e/csp.spec.ts` guards the Content-Security-Policy; update it when adding an origin.
- Run: `npm run test:e2e`

## Checklist

- [ ] New behavior has a test
- [ ] API is mocked
- [ ] `npm test` and `npm run test:coverage` pass
