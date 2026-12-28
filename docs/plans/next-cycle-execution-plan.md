# Next-cycle execution plan

Snapshot: 2026-12-29, based on `master` at `994e05b` (merge of #79). This is a plan only;
nothing below has been merged or changed by this document. Recheck open PRs and issues
before starting each item.

## Two-minute summary

1. **Milestone 1: clear the PR queue.** Six draft PRs (#72–#77) are open. All six are
   11 commits behind `master`, and their green checks date from 2026-12-19, before
   #78 (React Query) and #79 (sign-in and workspaces). Merged onto today's `master`,
   #74, #76 and #77 pass. #75 fails typecheck and tests, and #72 and #73 conflict.
2. **Milestone 2: verify pipeline integration.** The frontend uses the REST API of
   `email-template-editor-nodejs`, described by its OpenAPI contract. The copy in
   `src/api/openapi.json` matches the backend's `main` today, but no CI check compares
   the two.
3. **Milestone 3: CI, auto-rebase and agent-guide hardening.** The repo has no
   auto-rebase workflow, so PRs fall behind `master` without anyone noticing.
4. **Milestone 4: coverage.** After #73, #74 and #76 land, raise the coverage
   thresholds, then cover the files that are still low.

Arthur's decisions are in [Open decisions for Arthur](#4-open-decisions-for-arthur).

## 1. Current state snapshot

### Default branch and CI

- Default branch: `master` (not `main`). Branch protection is not enabled on `master`,
  and the repository has no rulesets.
- `.github/CODEOWNERS` requests `@vadim9999` on every pull request.
- Workflows in `.github/workflows/`, all triggered on push and pull requests to `master`:

| Workflow   | Jobs              | What it runs                                                                                           |
| ---------- | ----------------- | ------------------------------------------------------------------------------------------------------ |
| `ci.yml`   | `build`, `docker` | `npm ci`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build`; `docker build` |
| `test.yml` | `test`            | `npm run test:coverage` (Vitest with coverage thresholds)                                              |
| `e2e.yml`  | `playwright`      | `npm run test:e2e` (Playwright, Chromium)                                                              |

- Node 24 (`.nvmrc`, `engines.node` `>=24`, `Dockerfile`).
- Coverage thresholds in `vitest.config.mts`: lines 93, statements 91, functions 91,
  branches 81.
- Renovate is configured in `renovate.json` (patch updates of dev dependencies
  automerge on green CI).

### Auto-rebase

- There is **no auto-rebase workflow** in `.github/workflows/`. The last 40 workflow
  runs are only `CI`, `Tests` and `E2E`.
- Other LLazyEmail repositories (for example `template-runtime-display` and
  `_trying_simple_tags`) call
  `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml` from their
  `auto-rebase-prs.yml`. `template-runtime-display` pins it to commit
  `d21107a8e832694916967900df1aedb041fa0e50` (`v1.0.0`).
- Those callers trigger on pushes to `main`. Here the caller would have to trigger on
  `master`.

### Test and build health on `master` (`994e05b`)

Run locally on 2026-12-29 with Node 24.24.0:

| Check                   | Result                     |
| ----------------------- | -------------------------- |
| `npm run lint`          | pass                       |
| `npm run typecheck`     | pass                       |
| `npm run format:check`  | pass                       |
| `npm run test:coverage` | 32 files, 223 tests passed |
| `npm run build`         | pass                       |
| `npm run test:e2e`      | 19 passed                  |

Coverage on `master`: statements 92.89%, branches 83.09%, functions 92.66%, lines 94.06%.
The CI, Tests and E2E runs on `master` for `994e05b` (2026-12-23) all succeeded.

### Pipeline integration

- The backend is `email-template-editor-nodejs` (default branch `main`). `AGENTS.md`
  names its `openapi.json` as the source of truth for the API.
- `npm run api:sync` runs `scripts/pull-openapi.mjs`, which downloads the backend's
  `main` `openapi.json` into `src/api/openapi.json`, then runs `npm run api:types`.
- `src/api/openapi.types.test.ts` checks that `src/api/openapi.types.ts` was generated
  from the committed `src/api/openapi.json`. It does not compare the committed copy
  with the backend.
- On 2026-12-29, `src/api/openapi.json` is identical to
  `LLazyEmail/email-template-editor-nodejs/main/openapi.json`.
- The backend renders templates itself in `src/modules/generate/generate-html.ts`.
  Neither this repository nor the backend's `package.json` depends on
  `template-runtime-display`, and no file here mentions it. Any integration with
  `template-runtime-display` would go through the backend, not this frontend.

## 2. Open PR merge order and overlap audit

All six open PRs are drafts by `atherdon`, target `master`, have no reviews, and were
branched from `ef2a03f` (11 commits behind `master`).

| PR  | Title                                                                            | GitHub state            | Checks on PR head (2026-12-19)           | Merged onto `master` locally (2026-12-29)                       |
| --- | -------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------- | --------------------------------------------------------------- |
| #72 | fix(template-tree): notify the user when AddElementForm cannot load elements     | `CONFLICTING` / `DIRTY` | build, docker, test, playwright: success | Conflicts in `AddElementForm.tsx` and `AddElementForm.test.tsx` |
| #73 | test(ai): cover provider request timeout and createModel (#58)                   | `CONFLICTING` / `DIRTY` | all success                              | Conflicts in `vitest.config.mts`                                |
| #74 | test(ai): cover editor tool edge cases and element tools (#58)                   | `MERGEABLE` / `CLEAN`   | all success                              | Clean; lint, typecheck, format, coverage pass (253 tests)       |
| #75 | test(template-tree): cover missing element, element nodes and modal cancel (#58) | `MERGEABLE` / `CLEAN`   | all success                              | Clean merge, but **typecheck fails** and **9 tests fail**       |
| #76 | test(chat): cover ChatPanel confirm, stop, clear, keyboard and settings (#58)    | `MERGEABLE` / `CLEAN`   | all success                              | Clean; lint, typecheck, format, coverage pass (242 tests)       |
| #77 | docs: architecture overview; tests for tree edit form and root form edge cases   | `MERGEABLE` / `CLEAN`   | all success                              | Clean; lint, typecheck, format, coverage pass (239 tests)       |

GitHub reports a PR as mergeable when its files do not conflict. It does not re-run
checks when `master` moves, which is why #75 shows green.

### Why some PRs no longer work on `master`

- **#72** adds `.catch(notifyError("Could not load the elements"))` to the
  `getAllElements(templateId)` call inside a `useEffect` in `AddElementForm.tsx`.
  #78 replaced that `useEffect` with `useElements(templateId)` from
  `src/queries/elements.ts`, so the patched code no longer exists. `AddElementForm.tsx`
  on `master` does not report a failed elements query, so issue #59 still applies, but
  the fix has to use the current pattern: `useErrorNotification(elementsQuery.error, …)`
  from `src/editor/Main/notifyError.ts`, as `Elements.tsx`, `Main.tsx`,
  `TemplatesPage.tsx`, `SentEmailsPage.tsx` and `WorkspacePage.tsx` do.
- **#73** raises the thresholds from 91/89/87/78 to 92/90/90/79. `master` has since
  raised them to 93/91/91/81, hence the conflict. Its new file
  `src/ai/providers.createModel.test.ts` does not conflict. Resolved locally by keeping
  `master`'s thresholds, the result passes lint, typecheck, format and coverage
  (235 tests; statements 93.18%, branches 83.62%, functions 92.85%, lines 94.39%).
- **#75** renders `<TemplateTree templateId treeData refresh>` with plain `render`.
  On `master`, `TemplateTreeProps` only has `templateId`, and `TemplateTree` reads its
  data through React Query, so typecheck fails and the tests fail with
  "No QueryClient set". The existing `TemplateTree.test.tsx` on `master` uses
  `renderWithQueryClient(<TemplateTree templateId="t1" />)`.

### File overlap between open PRs

| PR  | Files                                                                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #72 | `src/editor/Main/TemplateTree/AddElementForm/AddElementForm.tsx`, `…/AddElementForm.test.tsx`                                                                                |
| #73 | `src/ai/providers.createModel.test.ts`, `vitest.config.mts`                                                                                                                  |
| #74 | `src/ai/tools.edge-cases.test.ts`                                                                                                                                            |
| #75 | `src/editor/Main/TemplateTree/TemplateTree.edge-cases.test.tsx`, `…/TemplateTree.missing-element.test.tsx`                                                                   |
| #76 | `src/editor/Main/Chat/ChatPanel.edge-cases.test.tsx`                                                                                                                         |
| #77 | `docs/architecture.md`, `src/editor/Main/AddRootElementForm/AddRootElementForm.edge-cases.test.tsx`, `src/editor/Main/TemplateTree/EditElementForm/EditElementForm.test.tsx` |

No two open PRs change the same file. This plan adds only
`docs/plans/next-cycle-execution-plan.md`, which no open PR touches.

### Recommended merge order

1. **#74**, then **#76**, then **#77**: merge `master` in (no force-push), confirm CI,
   then merge. They are independent of each other.
2. **#73**: merge `master` in, keep `master`'s thresholds in `vitest.config.mts`, keep
   the new test file.
3. **#75**: update its two test files to the current `TemplateTree` API
   (`renderWithQueryClient`, `templateId` only) before merging.
4. **#72**: replace with a rewrite of the #59 fix on top of `useElements` and
   `useErrorNotification`, with a test for the failed query.

## 3. Next-cycle execution milestones

Each item is one small PR. Items in the same milestone that touch different files can
run in parallel.

### Milestone 1: clear the current PR queue

1. Update #74, #76 and #77 with `master` (merge commit, no force-push) and confirm all
   four checks pass.
2. Update #73 with `master`, resolving `vitest.config.mts` in favour of `master`'s
   thresholds.
3. Fix #75's tests for the React Query `TemplateTree`.
4. Open a replacement for #72 that fixes #59 with `useErrorNotification`, and note in
   its description that it replaces #72.

### Milestone 2: pipeline integration with `email-template-editor-nodejs`

1. Add a check that compares `src/api/openapi.json` with the backend's `main`
   `openapi.json` (for example a scheduled workflow that runs the comparison and opens
   an issue or fails visibly when they differ). Keep pull request CI offline.
2. Record in `AGENTS.md` or `docs/` how the frontend, the backend and the rendering
   pipeline relate, including that `template-runtime-display` is not a dependency of
   either repository today. Only document what is verified at that time.

### Milestone 3: CI, auto-rebase and `AGENTS.md` hardening

1. Add `.github/workflows/auto-rebase-prs.yml` calling
   `LLazyEmail/pr-rebase/.github/workflows/reusable-auto-rebase.yml`, pinned by commit
   SHA, triggered on pushes to `master`, on a schedule and on `workflow_dispatch`,
   following the `template-runtime-display` caller. Start with `report-conflicts: true`
   and no force-push.
2. Update the Dev Container: `.devcontainer/devcontainer.json` uses
   `mcr.microsoft.com/devcontainers/javascript-node:20`, while `docs/devcontainer.md`
   and `AGENTS.md` say Node 24. Issue #41 lists this as a leftover.
3. Correct the `AGENTS.md` CI note that says Node 24 is "same as Dockerfile and
   devcontainer" if the Dev Container is not updated, and add a short note on how open
   PRs are kept current once auto-rebase exists.

### Milestone 4: test coverage gaps

1. After #73, #74 and #76 merge, raise `coverage.thresholds` in `vitest.config.mts` to
   the measured values, rounded down. #74, #76 and #77 merged together locally give
   statements 96.84%, branches 90.74%, functions 96.24%, lines 97.27% (288 tests).
   Issue #58 asks for at least functions 85 and branches 80, which `master` already
   meets.
2. Cover the files still below 90% after the queue lands. Measured locally with #74,
   #76 and #77 merged: `src/ai/providers.ts` (75% statements, covered by #73),
   `src/editor/Main/TemplateTree/TemplateTree.tsx` (88.57% statements, 68.75% branches,
   covered by #75 once fixed), `src/editor/Main/Main.tsx` (88.67% statements, 70%
   branches), `src/ai/keyStore.ts` (89.13% statements).
3. `src/editor/Main/TemplateTree/treeDataElements.ts` is not imported anywhere and has
   0% coverage (#77 notes this). If it is removed, the PR must say what it held and how
   to recover it, or archive it.

## 4. Open decisions for Arthur

1. **Merge #74, #76 and #77** (after updating them with `master` and green CI), in that
   order? Yes / no.
2. **Resolve #73** by keeping `master`'s coverage thresholds and its new test file?
   Yes / no.
3. **Replace #72** with a new PR that fixes #59 using `useErrorNotification`, since the
   code #72 patches was removed by #78? Yes / no.
4. **Add the auto-rebase workflow** from `LLazyEmail/pr-rebase`, pinned by SHA, with
   conflict reporting only and no force-push? Yes / no.
5. **Add a scheduled contract-drift check** against the backend's `openapi.json`,
   separate from pull request CI? Yes / no.
