import {
  API_URL,
  WORKSPACE_URL,
  EDITOR_PATH,
  TEMPLATE,
  mockTemplate,
  expect,
  test,
} from "./backend";

const tree = [{ key: "1", title: "root", value: "<h1>Three quick dinners</h1>", children: [] }];

test("sending from the editor logs the email, and the log shows it", async ({ page }) => {
  // A tiny stateful backend: POST .../send adds to the log that /sent-emails returns.
  const log: Record<string, unknown>[] = [];
  let sendBody: { to: string[]; subject: string } | null = null;
  await mockTemplate(page);
  await page.route("**/templates/t1/tree", (route) => route.fulfill({ json: tree }));
  await page.route("**/templates/t1/elements", (route) => route.fulfill({ json: [] }));
  await page.route(`${API_URL}/templates/t1/send`, (route) => {
    sendBody = route.request().postDataJSON();
    const summary = {
      id: "s1",
      templateId: TEMPLATE.id,
      templateName: TEMPLATE.name,
      ...sendBody,
      status: "logged",
      createdAt: "2026-12-01T10:00:00.000Z",
    };
    log.unshift(summary);
    return route.fulfill({ status: 201, json: summary });
  });
  await page.route(`${WORKSPACE_URL}/sent-emails`, (route) => route.fulfill({ json: log }));
  await page.route(`${API_URL}/sent-emails/s1`, (route) =>
    route.fulfill({ json: { ...log[0], html: tree[0].value } }),
  );

  await page.goto(EDITOR_PATH);
  // A click before React hydrates is lost. The chat input renders on the client only.
  await expect(page.getByLabel("Message")).toBeVisible();

  await page.getByRole("button", { name: "Send email" }).click();
  const dialog = page.getByRole("dialog", { name: "Send email" });
  const subject = dialog.getByLabel("Subject");
  await expect(subject).toHaveValue(TEMPLATE.name);
  await subject.fill("Dinner ideas");
  await dialog.getByLabel("To").fill("ann@example.com");
  await dialog.getByLabel("To").press("Enter");
  await dialog.getByRole("button", { name: "Send" }).click();

  await expect(page.getByText("Logged in Sent emails")).toBeVisible();
  expect(sendBody).toEqual({ to: ["ann@example.com"], subject: "Dinner ideas" });

  await page.getByRole("button", { name: "Open Sent emails" }).click();
  await expect(page).toHaveURL(/\/sent$/);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("menuitem", { name: /Sent emails/ })).toHaveClass(
    /ant-menu-item-selected/,
  );

  const row = page.getByRole("row", { name: /Dinner ideas/ });
  await expect(row).toContainText(TEMPLATE.name);
  await expect(row).toContainText("ann@example.com");
  await expect(row).toContainText("Logged");

  await row.getByRole("button", { name: "Dinner ideas" }).click();
  const email = page.frameLocator('iframe[title="Sent email"]');
  await expect(email.getByRole("heading", { name: "Three quick dinners" })).toBeVisible();
});
