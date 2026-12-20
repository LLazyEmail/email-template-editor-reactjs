import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addTreeNode, deleteTreeNode, getAllElements, getTree, updateTreeNode } from "@/api/main";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import TemplateTree from "./TemplateTree";

vi.mock("@/api/main", () => ({
  getTree: vi.fn(),
  getAllElements: vi.fn(() => Promise.resolve([])),
  addTreeNode: vi.fn(() => Promise.resolve({})),
  updateTreeNode: vi.fn(() => Promise.resolve({})),
  deleteTreeNode: vi.fn(() => Promise.resolve({})),
}));

const treeData = [
  {
    key: "1",
    title: "root",
    value: "<table>{{intro}}</table>",
    children: [{ key: "2", title: "{{intro}}", value: "<p>Hello</p>", children: [] }],
  },
];

const openMenuOn = async (title: string, action: "Add" | "Edit" | "Delete") => {
  fireEvent.contextMenu(await screen.findByText(title));
  fireEvent.click(await screen.findByText(action));
};

/** After a change the tree is loaded again: once on mount, once after the change. */
const expectTreeReloaded = () => waitFor(() => expect(getTree).toHaveBeenCalledTimes(2));

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(notification.error).mockClear();
  vi.mocked(getTree).mockResolvedValue(treeData);
});

describe("TemplateTree", () => {
  it("loads this template's tree and renders every node expanded", async () => {
    renderWithQueryClient(<TemplateTree templateId="t1" />);

    expect(await screen.findByText("root")).toBeInTheDocument();
    expect(screen.getByText("{{intro}}")).toBeInTheDocument();
    expect(getTree).toHaveBeenCalledWith("t1");
  });

  it("deletes a node from its context menu and reloads the tree", async () => {
    renderWithQueryClient(<TemplateTree templateId="t1" />);

    await openMenuOn("{{intro}}", "Delete");

    expect(deleteTreeNode).toHaveBeenCalledWith("t1", { key: "2" });
    await expectTreeReloaded();
  });

  it("edits a node's title and value", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<TemplateTree templateId="t1" />);

    await openMenuOn("{{intro}}", "Edit");
    const dialog = await screen.findByRole("dialog");
    const value = within(dialog).getByLabelText("Value");
    expect(value).toHaveValue("<p>Hello</p>");
    await user.clear(value);
    await user.type(value, "<p>Hi</p>");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(updateTreeNode).toHaveBeenCalledWith("t1", {
        key: "2",
        title: "{{intro}}",
        value: "<p>Hi</p>",
      }),
    );
    await expectTreeReloaded();
  });

  it("adds an HTML child node under the clicked node", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<TemplateTree templateId="t1" />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    // The element picker lists this template's library.
    await waitFor(() => expect(getAllElements).toHaveBeenCalledWith("t1"));
    await user.type(within(dialog).getByLabelText("Title"), "Footer");
    await user.click(within(dialog).getAllByRole("combobox")[0]);
    await user.click(await screen.findByTitle("HTML"));
    await user.type(await within(dialog).findByLabelText("Value"), "<p>Bye</p>");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(addTreeNode).toHaveBeenCalledWith("t1", {
        parentKey: "1",
        item: expect.objectContaining({ title: "Footer", value: "<p>Bye</p>", children: [] }),
      }),
    );
    await expectTreeReloaded();
  });

  it("shows an error and does not reload the tree when deleting fails", async () => {
    vi.mocked(deleteTreeNode).mockRejectedValueOnce(new Error("Network Error"));
    renderWithQueryClient(<TemplateTree templateId="t1" />);

    await openMenuOn("{{intro}}", "Delete");

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not delete the node",
        description: "Network Error",
      }),
    );
    expect(getTree).toHaveBeenCalledTimes(1);
  });
});
