---
name: run-app
description: "Run the email template editor locally (frontend + backend) and check a change in the real app. Use when asked to start, run, open or screenshot the editor, or to confirm a UI change works beyond unit tests."
---

# Run the app

The editor needs two processes: this Next.js app on **:3000** and the backend API on **:9000** (separate repo [email-template-editor-nodejs](https://github.com/LLazyEmail/email-template-editor-nodejs), usually checked out next to this one as `../email-template-editor-nodejs`).

## 1. Reuse what is already running

- Frontend: `next dev` writes its PID, port and URL to `.next/dev/lock`. If it exists and the process is alive, use that server. Starting a second `next dev` only prints the running one's URL.
- Backend: `curl -s localhost:9000/health` answers `{"status":"ok"}` when it is up.

## 2. Start what is missing (in the background)

```bash
# backend: Postgres, then the API (it applies its migrations on startup)
cd ../email-template-editor-nodejs && npm install
docker compose up -d postgres                                       # :5432
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/email_editor
npm run db:import-json -- ./db.json                                 # optional sample data, safe to repeat
npm run dev                                                         # :9000

# frontend
npm run dev                                                         # :3000
```

The app needs an account: open `http://localhost:3000/register` (not `127.0.0.1`: the session cookie belongs to `localhost`), then create a workspace. To see the imported sample template, give it to that workspace: `npm run db:assign-workspace` in the backend lists the workspaces, `npm run db:assign-workspace -- <workspaceId>` moves it.

No backend checkout? The UI still loads (the templates list and the editor show errors); for UI-only checks Playwright e2e specs mock the API with `page.route` instead.

## 3. Check the change

- **Framework errors** (Next DevTools MCP, `.mcp.json`): `nextjs_index` to find the server, then `nextjs_call` → `get_errors`, `get_logs`, `compile_route`. Faster than `npm run build` while editing.
- **The page itself** (Playwright MCP): open `http://localhost:3000` (redirects to `/login` or `/templates`; the editor is `/templates/<id>`), take a snapshot or screenshot, click through the flow you changed.
- The browser console is forwarded to the `next dev` terminal output.

## 4. Before finishing

- Stop only the processes you started.
- Still run `npm run lint`, `npm run typecheck` and `npm test`; the running app does not replace tests.
