import { test, expect } from "@playwright/test";
import { API_URL, TEMPLATE, mockTemplate } from "./backend";

test("the home page lists the templates, and a new template opens in the editor", async ({
  page,
}) => {
  const created = { ...TEMPLATE, id: "t2", name: "Launch" };
  let createBody: unknown = null;
  await page.route(`${API_URL}/templates`, (route) => {
    if (route.request().method() === "POST") {
      createBody = route.request().postDataJSON();
      return route.fulfill({ status: 201, json: created });
    }
    return route.fulfill({ json: [TEMPLATE] });
  });
  await mockTemplate(page, created);
  await page.route("**/templates/t2/tree", (route) => route.fulfill({ json: [] }));
  await page.route("**/templates/t2/elements", (route) => route.fulfill({ json: [] }));

  await page.goto("/");

  await expect(page).toHaveURL(/\/templates$/);
  // The list is fetched on the client, so once it shows the page is hydrated.
  await expect(page.getByRole("link", { name: TEMPLATE.name })).toHaveAttribute(
    "href",
    "/templates/t1",
  );
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("menuitem", { name: /Templates/ })).toHaveClass(
    /ant-menu-item-selected/,
  );

  await page.getByRole("button", { name: "New template" }).click();
  const dialog = page.getByRole("dialog", { name: "New template" });
  await dialog.getByLabel("Name").fill("Launch");
  await dialog.getByRole("button", { name: "Create" }).click();

  await expect(page).toHaveURL(/\/templates\/t2$/);
  await expect(page.getByRole("heading", { name: "Launch" })).toBeVisible();
  expect(createBody).toEqual({ name: "Launch" });
});

test("a template that does not exist says so", async ({ page }) => {
  const notFound = { error: { code: "NOT_FOUND", message: "Template not found" } };
  await page.route(`${API_URL}/templates/missing`, (route) =>
    route.fulfill({ status: 404, json: notFound }),
  );
  await page.route(`${API_URL}/templates/missing/**`, (route) =>
    route.fulfill({ status: 404, json: notFound }),
  );

  await page.goto("/templates/missing");

  await expect(page.getByText("Template not found")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to templates" })).toHaveAttribute(
    "href",
    "/templates",
  );
});
