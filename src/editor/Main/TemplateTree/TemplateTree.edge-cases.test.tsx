import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addTreeNode, getAllElements, updateTreeNode } from "@/api/main";
import TemplateTree from "./TemplateTree";

vi.mock("@/api/main", () => ({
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

const header = { key: "e1", title: "Header", value: "<h1>{{title}}</h1>" };

const openMenuOn = async (title: string, action: "Add" | "Edit" | "Delete") => {
  fireEvent.contextMenu(screen.getByText(title));
  fireEvent.click(await screen.findByText(action));
};

const pickType = async (
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  type: string,
) => {
  await user.click(within(dialog).getAllByRole("combobox")[0]);
  const option = (await screen.findAllByTitle(type)).find((el) =>
    el.classList.contains("ant-select-item-option"),
  );
  expect(option).toBeDefined();
  await user.click(option!);
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getAllElements).mockResolvedValue([header]);
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(notification.error).mockClear();
});

describe("TemplateTree edge cases (#58)", () => {
  it("adds a node built from a library element with its placeholder fills", async () => {
    const user = userEvent.setup();
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(getAllElements).toHaveBeenCalledWith("t1"));
    await user.type(within(dialog).getByLabelText("Title"), "Intro");
    await pickType(user, dialog, "Element");
    await user.click(within(dialog).getAllByRole("combobox")[1]);
    await user.click(await screen.findByTitle("Header"));
    await user.type(await within(dialog).findByLabelText("{{title}}"), "Welcome");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(addTreeNode).toHaveBeenCalledWith("t1", {
        parentKey: "1",
        item: expect.objectContaining({
          title: "Header",
          value: "<h1>{{title}}</h1>",
          children: [expect.objectContaining({ title: "{{title}}", value: "Welcome" })],
        }),
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("adds an HTML node with an empty value when the Value field is left blank", async () => {
    const user = userEvent.setup();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={vi.fn()} />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Title"), "Empty");
    await pickType(user, dialog, "HTML");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(addTreeNode).toHaveBeenCalledWith("t1", {
        parentKey: "1",
        item: expect.objectContaining({ title: "Empty", value: "", children: [] }),
      }),
    );
  });

  it("closes the add modal on Cancel without adding a node", async () => {
    const user = userEvent.setup();
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(dialog).toHaveClass("ant-zoom-leave"));
    expect(addTreeNode).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes the add modal from its close button without adding a node", async () => {
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

    await waitFor(() => expect(dialog).toHaveClass("ant-zoom-leave"));
    expect(addTreeNode).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes the edit modal on Cancel without updating the node", async () => {
    const user = userEvent.setup();
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("{{intro}}", "Edit");
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(dialog).toHaveClass("ant-zoom-leave"));
    expect(updateTreeNode).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("closes the edit modal from its close button without updating the node", async () => {
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("{{intro}}", "Edit");
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));

    await waitFor(() => expect(dialog).toHaveClass("ant-zoom-leave"));
    expect(updateTreeNode).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows an error and keeps the edit modal open when updating fails", async () => {
    vi.mocked(updateTreeNode).mockRejectedValueOnce(new Error("Network Error"));
    const user = userEvent.setup();
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("{{intro}}", "Edit");
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not update the node",
        description: "Network Error",
      }),
    );
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("shows an error and does not refresh when adding fails", async () => {
    vi.mocked(addTreeNode).mockRejectedValueOnce(new Error("Network Error"));
    const user = userEvent.setup();
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    await openMenuOn("root", "Add");
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Title"), "Footer");
    await pickType(user, dialog, "HTML");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not add the node",
        description: "Network Error",
      }),
    );
    expect(refresh).not.toHaveBeenCalled();
  });
});
