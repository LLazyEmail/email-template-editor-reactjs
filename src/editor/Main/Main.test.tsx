import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, expect, test, vi } from "vitest";
import { generate, getAllElements, getTemplate, getTree, saveTree, sendEmail } from "@/api/main";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import Main from "./Main";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

// The real panel needs an AI provider; this one reports changes the way its tools do.
vi.mock("./Chat/ChatPanel", () => ({
  default: ({ onChange }: { onChange: (resource: "tree" | "elements") => void }) => (
    <>
      <button onClick={() => onChange("tree")}>Assistant changed the tree</button>
      <button onClick={() => onChange("elements")}>Assistant changed the elements</button>
    </>
  ),
}));

const template = {
  id: "t1",
  workspaceId: "w2",
  name: "Weekly digest",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};
const notFound = {
  response: { status: 404, data: { error: { code: "NOT_FOUND", message: "Template not found" } } },
};

vi.mock("@/api/main", () => ({
  getTemplate: vi.fn(() => Promise.resolve(template)),
  sendEmail: vi.fn(() => Promise.resolve({})),
  getTree: vi.fn(() => Promise.resolve([])),
  generate: vi.fn(() => Promise.resolve("")),
  saveTree: vi.fn(() => Promise.resolve({})),
  getAllElements: vi.fn(() => Promise.resolve([])),
  addElement: vi.fn(() => Promise.resolve({})),
  updateElement: vi.fn(() => Promise.resolve({})),
  deleteElement: vi.fn(() => Promise.resolve({})),
  updateTreeNode: vi.fn(() => Promise.resolve({})),
  addTreeNode: vi.fn(() => Promise.resolve({})),
  deleteTreeNode: vi.fn(() => Promise.resolve({})),
}));

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.spyOn(notification, "success").mockImplementation(() => {});
});

test("renders the editor for the template it was opened with", async () => {
  renderWithQueryClient(<Main templateId="t1" />);
  expect(await screen.findByRole("heading", { name: "Weekly digest" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Templates/ })).toHaveAttribute("href", "/templates");
  expect(screen.getByText(/Add root element/i)).toBeInTheDocument();
  expect(screen.getByText(/Generate/i)).toBeInTheDocument();
  expect(getTemplate).toHaveBeenCalledWith("t1");
  expect(getTree).toHaveBeenCalledWith("t1");
});

test("switches to the template's workspace", async () => {
  const { selectWorkspace } = renderWithQueryClient(<Main templateId="t1" />);
  await waitFor(() => expect(selectWorkspace).toHaveBeenCalledWith("w2"));
});

test("says so when the template does not exist", async () => {
  vi.mocked(getTemplate).mockRejectedValueOnce(notFound);
  vi.mocked(getTree).mockRejectedValueOnce(notFound);
  renderWithQueryClient(<Main templateId="gone" />);

  expect(await screen.findByText("Template not found")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Back to templates" })).toHaveAttribute(
    "href",
    "/templates",
  );
  expect(screen.queryByRole("button", { name: "Generate" })).not.toBeInTheDocument();
  // The page explains it; no error toasts on top.
  expect(notification.error).not.toHaveBeenCalled();
});

test("shows an error when the template cannot be loaded", async () => {
  vi.mocked(getTemplate).mockRejectedValueOnce(new Error("Network Error"));
  renderWithQueryClient(<Main templateId="t1" />);

  await waitFor(() =>
    expect(notification.error).toHaveBeenCalledWith({
      title: "Could not load the template",
      description: "Network Error",
    }),
  );
  expect(screen.getByRole("button", { name: "Generate" })).toBeInTheDocument();
});

test("sends this template from the Send email dialog, once it has content", async () => {
  vi.mocked(getTree).mockResolvedValueOnce([
    { key: "1", title: "root", value: "<p>Hi</p>", children: [] },
  ]);
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);

  const send = screen.getByRole("button", { name: /Send email/ });
  expect(send).toBeDisabled();
  await waitFor(() => expect(send).toBeEnabled());
  await screen.findByRole("heading", { name: "Weekly digest" });

  await user.click(send);
  const dialog = await screen.findByRole("dialog", { name: "Send email" });
  expect(within(dialog).getByLabelText("Subject")).toHaveValue("Weekly digest");
  await user.type(within(dialog).getByLabelText("To"), "ann@example.com,");
  await user.click(within(dialog).getByRole("button", { name: "Send" }));

  await waitFor(() =>
    expect(sendEmail).toHaveBeenCalledWith("t1", {
      to: ["ann@example.com"],
      subject: "Weekly digest",
    }),
  );
});

test("shows an error when the template tree cannot be loaded", async () => {
  vi.mocked(getTree).mockRejectedValueOnce(new Error("Network Error"));
  renderWithQueryClient(<Main templateId="t1" />);

  await waitFor(() =>
    expect(notification.error).toHaveBeenCalledWith({
      title: "Could not load the template tree",
      description: "Network Error",
    }),
  );
  expect(screen.getByRole("button", { name: "Add root element" })).toBeEnabled();
});

test("creates the root node in this template", async () => {
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);

  await user.click(await screen.findByRole("button", { name: "Add root element" }));
  const dialog = await screen.findByRole("dialog");
  await user.type(within(dialog).getByLabelText("Value"), "<p>Hi</p>");
  await user.click(screen.getByRole("button", { name: "Submit" }));

  await waitFor(() =>
    expect(saveTree).toHaveBeenCalledWith("t1", {
      treeData: [{ title: "root", key: "1", value: "<p>Hi</p>", children: [] }],
    }),
  );
});

test("generates this template and shows the link", async () => {
  vi.mocked(generate).mockResolvedValueOnce("http://localhost:9000/generated/t1.html");
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);

  await user.click(screen.getByRole("button", { name: "Generate" }));

  expect(await screen.findByText("http://localhost:9000/generated/t1.html")).toBeInTheDocument();
  expect(generate).toHaveBeenCalledWith("t1");
});

test("shows an error when generating fails", async () => {
  vi.mocked(generate).mockRejectedValueOnce({
    response: { data: { error: { code: "EMPTY_TREE", message: "The tree is empty" } } },
  });
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);

  await user.click(screen.getByRole("button", { name: "Generate" }));

  await waitFor(() =>
    expect(notification.error).toHaveBeenCalledWith({
      title: "Could not generate the template",
      description: "The tree is empty",
    }),
  );
});

test("the elements panel shows this template's library", async () => {
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);

  await user.click(screen.getByRole("button", { name: "Elements" }));

  await waitFor(() => expect(getAllElements).toHaveBeenCalledWith("t1"));
});

test("shows the tree the AI assistant changed without reloading the page", async () => {
  vi.mocked(getTree).mockResolvedValueOnce([
    { key: "1", title: "root", value: "<p>Old</p>", children: [] },
  ]);
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);
  const send = screen.getByRole("button", { name: /Send email/ });
  await waitFor(() => expect(send).toBeEnabled());
  // The assistant deleted everything.
  vi.mocked(getTree).mockResolvedValueOnce([]);

  await user.click(await screen.findByRole("button", { name: "Assistant changed the tree" }));

  await waitFor(() => expect(send).toBeDisabled());
  expect(getTree).toHaveBeenCalledTimes(2);
  expect(getAllElements).not.toHaveBeenCalled();
});

test("reloads the elements panel after the AI assistant changed the elements", async () => {
  vi.mocked(getAllElements).mockResolvedValueOnce([]);
  const user = userEvent.setup();
  renderWithQueryClient(<Main templateId="t1" />);
  await user.click(screen.getByRole("button", { name: "Elements" }));
  await waitFor(() => expect(getAllElements).toHaveBeenCalledTimes(1));
  vi.mocked(getAllElements).mockResolvedValueOnce([
    { key: "e1", title: "Added by the assistant", value: "<p>Hi</p>" },
  ]);

  await user.click(await screen.findByRole("button", { name: "Assistant changed the elements" }));

  expect(await screen.findByText("Added by the assistant")).toBeInTheDocument();
  expect(getTree).toHaveBeenCalledTimes(1);
});
