import {
  API_URL,
  TEMPLATE,
  USER,
  WORKSPACE,
  WORKSPACE_URL,
  expect,
  mockTemplate,
  test,
} from "./backend";

const unauthorized = { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } };

test("a visitor signs in and returns to the template they opened, then signs out", async ({
  page,
}) => {
  let signedIn = false;
  await page.route(`${API_URL}/auth/me`, (route) =>
    signedIn ? route.fulfill({ json: USER }) : route.fulfill({ status: 401, json: unauthorized }),
  );
  await page.route(`${API_URL}/auth/login`, (route) => {
    const { password } = route.request().postDataJSON() as { password: string };
    if (password !== "correct horse") {
      const error = { code: "INVALID_CREDENTIALS", message: "Wrong email or password" };
      return route.fulfill({ status: 401, json: { error } });
    }
    signedIn = true;
    return route.fulfill({ json: USER });
  });
  await page.route(`${API_URL}/auth/logout`, (route) => {
    signedIn = false;
    return route.fulfill({ status: 204 });
  });
  await mockTemplate(page);
  await page.route("**/templates/t1/tree", (route) => route.fulfill({ json: [] }));
  await page.route("**/templates/t1/elements", (route) => route.fulfill({ json: [] }));

  await page.goto("/templates/t1");
  await expect(page).toHaveURL(/\/login\?next=%2Ftemplates%2Ft1$/);

  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Wrong email or password")).toBeVisible();

  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/templates\/t1$/);
  await expect(page.getByRole("heading", { name: TEMPLATE.name })).toBeVisible();

  await page.getByRole("button", { name: `Account: ${USER.name}` }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("a new user creates an account and their first workspace", async ({ page }) => {
  let signedIn = false;
  let registerBody: unknown = null;
  await page.route(`${API_URL}/auth/me`, (route) =>
    signedIn ? route.fulfill({ json: USER }) : route.fulfill({ status: 401, json: unauthorized }),
  );
  await page.route(`${API_URL}/auth/register`, (route) => {
    registerBody = route.request().postDataJSON();
    signedIn = true;
    return route.fulfill({ status: 201, json: USER });
  });
  await page.route(`${API_URL}/workspaces`, (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 201, json: WORKSPACE })
      : route.fulfill({ json: [] }),
  );
  await page.route(`${WORKSPACE_URL}/templates`, (route) => route.fulfill({ json: [] }));

  await page.goto("/");
  await page.getByRole("link", { name: "Create one" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.getByLabel("Name").fill(USER.name);
  await page.getByLabel("Email").fill(USER.email);
  await page.getByLabel("Password").fill("correct horse");
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByLabel("Workspace name").fill(WORKSPACE.name);
  await page.getByRole("button", { name: "Create workspace" }).click();

  await expect(page.getByText("No templates yet")).toBeVisible();
  await expect(page.getByRole("button", { name: `Workspace: ${WORKSPACE.name}` })).toBeVisible();
  expect(registerBody).toEqual({
    name: USER.name,
    email: USER.email,
    password: "correct horse",
  });
});

test("the admin adds and removes a member", async ({ page }) => {
  const member = (user: typeof USER, role: string) => ({
    userId: user.id,
    name: user.name,
    email: user.email,
    role,
    joinedAt: WORKSPACE.createdAt,
  });
  const bob = member({ id: "u2", email: "bob@example.com", name: "Bob" }, "member");
  let members = [member(USER, "admin")];
  await page.route(`${WORKSPACE_URL}/members`, (route) => {
    if (route.request().method() === "POST") {
      members = [...members, bob];
      return route.fulfill({ status: 201, json: bob });
    }
    return route.fulfill({ json: members });
  });
  await page.route(`${WORKSPACE_URL}/members/u2`, (route) => {
    members = members.filter(({ userId }) => userId !== "u2");
    return route.fulfill({ status: 204 });
  });

  await page.goto("/workspace");
  await page.getByLabel("Add a member by email").fill(bob.email);
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("cell", { name: bob.email })).toBeVisible();

  await page.getByRole("button", { name: "Remove Bob" }).click();
  await page.getByRole("tooltip").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByRole("cell", { name: bob.email })).toBeHidden();
});
