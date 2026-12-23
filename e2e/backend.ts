import { test as base, type Page } from "@playwright/test";

export { expect } from "@playwright/test";

/**
 * The backend the dev server's pages call (src/api/apiUrl.ts). Mock it by full URL: a pattern
 * like "**\/templates/t1" would also catch the page /templates/t1 itself.
 */
export const API_URL = "http://localhost:9000";

export const USER = { id: "u1", email: "ada@example.com", name: "Ada" };

export const WORKSPACE = {
  id: "w1",
  name: "Kitchen",
  role: "admin",
  createdAt: "2026-11-01T09:00:00.000Z",
};

export const WORKSPACE_URL = `${API_URL}/workspaces/${WORKSPACE.id}`;

export const TEMPLATE = {
  id: "t1",
  workspaceId: WORKSPACE.id,
  name: "Weekly digest",
  createdAt: "2026-11-30T09:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

/** The editor's page for TEMPLATE. */
export const EDITOR_PATH = `/templates/${TEMPLATE.id}`;

/** Answers GET /templates/t1 (the editor's title). Tree and elements are mocked per spec. */
export const mockTemplate = (page: Page, template = TEMPLATE) =>
  page.route(`${API_URL}/templates/${template.id}`, (route) => route.fulfill({ json: template }));

/**
 * Use this `test` instead of Playwright's: USER is signed in and WORKSPACE is their only workspace.
 * A spec can replace both answers with its own page.route(): the latest one wins.
 */
export const test = base.extend<{ session: void }>({
  session: [
    async ({ page }, use) => {
      await page.route(`${API_URL}/auth/me`, (route) => route.fulfill({ json: USER }));
      await page.route(`${API_URL}/workspaces`, (route) => route.fulfill({ json: [WORKSPACE] }));
      await use();
    },
    { auto: true },
  ],
});
