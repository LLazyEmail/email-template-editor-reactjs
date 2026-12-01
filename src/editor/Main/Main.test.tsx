import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, expect, test, vi } from "vitest";
import { generate, getAllElements, getTree, saveTree } from "@/api/main";
import Main from "./Main";

vi.mock("@/api/main", () => ({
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
  render(<Main templateId="t1" />);
  expect(await screen.findByText(/Add root element/i)).toBeInTheDocument();
  expect(screen.getByText(/Generate/i)).toBeInTheDocument();
  expect(getTree).toHaveBeenCalledWith("t1");
});

test("shows an error when the template tree cannot be loaded", async () => {
  vi.mocked(getTree).mockRejectedValueOnce(new Error("Network Error"));
  render(<Main templateId="t1" />);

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
  render(<Main templateId="t1" />);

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
  render(<Main templateId="t1" />);

  await user.click(screen.getByRole("button", { name: "Generate" }));

  expect(await screen.findByText("http://localhost:9000/generated/t1.html")).toBeInTheDocument();
  expect(generate).toHaveBeenCalledWith("t1");
});

test("shows an error when generating fails", async () => {
  vi.mocked(generate).mockRejectedValueOnce({
    response: { data: { error: { code: "EMPTY_TREE", message: "The tree is empty" } } },
  });
  const user = userEvent.setup();
  render(<Main templateId="t1" />);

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
  render(<Main templateId="t1" />);

  await user.click(screen.getByRole("button", { name: "Elements" }));

  await waitFor(() => expect(getAllElements).toHaveBeenCalledWith("t1"));
});
