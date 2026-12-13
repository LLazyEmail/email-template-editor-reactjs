import { test, expect, type Request } from "@playwright/test";
import { EDITOR_PATH, mockTemplate } from "./backend";

const API_KEY = "test-gemini-key";

const tree = [{ key: "1", title: "root", value: "<table>{{content}}</table>", children: [] }];

const geminiResponse = (parts: unknown[]) => ({
  candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
});

test("assistant adds a node with the user's own Gemini key", async ({ page }) => {
  const backendRequests: Request[] = [];
  const geminiKeys: (string | null)[] = [];
  const geminiBodies: string[] = [];
  let addedNode: unknown = null;
  // The whole flow (lazy chat chunk, provider and backend calls) must work under the CSP.
  const cspViolations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) cspViolations.push(message.text());
  });

  await page.route("**/templates/t1/tree", (route) => {
    backendRequests.push(route.request());
    return route.fulfill({ json: tree });
  });
  await page.route("**/templates/t1/elements", (route) => {
    backendRequests.push(route.request());
    return route.fulfill({ json: [] });
  });
  await page.route("**/templates/t1/tree/nodes", (route) => {
    backendRequests.push(route.request());
    addedNode = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: {} });
  });

  // First call: the model asks to add a node. Second call: it confirms in text.
  await page.route("https://generativelanguage.googleapis.com/**", (route) => {
    geminiKeys.push(route.request().headers()["x-goog-api-key"] ?? null);
    geminiBodies.push(route.request().postData() ?? "");
    const body =
      geminiKeys.length === 1
        ? geminiResponse([
            {
              functionCall: {
                name: "add_html_node",
                args: { parentKey: "1", title: "{{content}}", value: "<p>Welcome</p>" },
              },
              // Gemini 3 signs its function calls; the next request must send the signature back.
              thoughtSignature: "sig-add-node",
            },
          ])
        : geminiResponse([{ text: "Added a Welcome paragraph." }]);
    return route.fulfill({ json: body });
  });

  await mockTemplate(page);

  await page.goto(EDITOR_PATH);
  await page.getByRole("button", { name: "Add key" }).click();
  await page.getByLabel("API key").fill(API_KEY);
  await page.getByRole("button", { name: "Save" }).click();

  await page.getByLabel("Message").fill("Add a Welcome paragraph under the root");
  await page.getByLabel("Message").press("Enter");

  await expect(page.getByText("Added a Welcome paragraph.")).toBeVisible();
  await expect(page.getByText(/✓ Added "\{\{content\}\}"/)).toBeVisible();

  expect(addedNode).toMatchObject({
    parentKey: "1",
    item: { title: "{{content}}", value: "<p>Welcome</p>" },
  });
  expect(geminiKeys).toEqual([API_KEY, API_KEY]);
  expect(geminiBodies[1]).toContain('"thoughtSignature":"sig-add-node"');
  expect(cspViolations).toEqual([]);
  // The key goes to the provider only, never to the editor's backend.
  for (const request of backendRequests) {
    expect(JSON.stringify(request.headers())).not.toContain(API_KEY);
    expect(request.postData() ?? "").not.toContain(API_KEY);
  }
});
