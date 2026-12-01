import type { Page } from "@playwright/test";

/**
 * The backend the dev server's pages call (src/api/apiUrl.ts). Mock it by full URL: a pattern
 * like "**\/templates/t1" would also catch the page /templates/t1 itself.
 */
export const API_URL = "http://localhost:9000";

export const TEMPLATE = {
  id: "t1",
  name: "Weekly digest",
  createdAt: "2026-11-30T09:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

/** The editor's page for TEMPLATE. */
export const EDITOR_PATH = `/templates/${TEMPLATE.id}`;

/** Answers GET /templates/t1 (the editor's title). Tree and elements are mocked per spec. */
export const mockTemplate = (page: Page, template = TEMPLATE) =>
  page.route(`${API_URL}/templates/${template.id}`, (route) => route.fulfill({ json: template }));
