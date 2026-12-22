import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addTreeNode } from "@/api/main";
import type { AddElementFormProps } from "./AddElementForm/AddElementForm.types";
import TemplateTree from "./TemplateTree";

vi.mock("@/api/main", () => ({
  getAllElements: vi.fn(() => Promise.resolve([])),
  addTreeNode: vi.fn(() => Promise.resolve({})),
  updateTreeNode: vi.fn(() => Promise.resolve({})),
  deleteTreeNode: vi.fn(() => Promise.resolve({})),
}));

// The real form only submits `type: "element"` with an element it found in the loaded
// library, so the "element not found" guard is reached by having the form report a
// picked element that no longer exists (e.g. deleted from the library meanwhile).
vi.mock("./AddElementForm/AddElementForm", () => ({
  default: ({ data, onSubmit }: AddElementFormProps) => (
    <button
      type="button"
      onClick={() =>
        onSubmit({
          currentItemKey: data.key as string,
          values: { title: "Gone", type: "element", elementId: "deleted", children: {} },
          element: undefined,
        })
      }
    >
      Submit missing element
    </button>
  ),
}));

const treeData = [{ key: "1", title: "root", value: "<table></table>", children: [] }];

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(notification.error).mockClear();
});

describe("TemplateTree add with a missing library element (#58)", () => {
  it("shows an error and does not add a node when the picked element no longer exists", async () => {
    const refresh = vi.fn();
    render(<TemplateTree templateId="t1" treeData={treeData} refresh={refresh} />);

    fireEvent.contextMenu(screen.getByText("root"));
    fireEvent.click(await screen.findByText("Add"));
    fireEvent.click(await screen.findByRole("button", { name: "Submit missing element" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({ title: "Error: element not found" }),
    );
    expect(addTreeNode).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
