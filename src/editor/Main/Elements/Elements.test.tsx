import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { addElement, deleteElement, getAllElements, updateElement } from "@/api/main";
import { invalidateElements } from "@/queries/invalidate";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import Elements from "./Elements";

vi.mock("@/api/main", () => ({
  getAllElements: vi.fn(),
  addElement: vi.fn(() => Promise.resolve({})),
  updateElement: vi.fn(() => Promise.resolve({})),
  deleteElement: vi.fn(() => Promise.resolve({})),
}));

const header = { key: "e1", title: "Header", value: "<h1>{{title}}</h1>" };

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(notification.error).mockClear();
  vi.mocked(getAllElements).mockResolvedValue([header]);
});

describe("Elements", () => {
  it("lists the elements from the backend", async () => {
    renderWithQueryClient(<Elements templateId="t1" />);

    expect(await screen.findByText("Header")).toBeInTheDocument();
    expect(getAllElements).toHaveBeenCalledTimes(1);
    expect(getAllElements).toHaveBeenCalledWith("t1");
  });

  it("reloads the list when the elements were changed elsewhere (e.g. by the AI assistant)", async () => {
    const { queryClient } = renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");
    vi.mocked(getAllElements).mockResolvedValue([{ ...header, title: "Changed header" }]);

    await act(() => invalidateElements(queryClient, "t1"));

    expect(await screen.findByText("Changed header")).toBeInTheDocument();
    expect(getAllElements).toHaveBeenCalledTimes(2);
  });

  it("shares the library with other components without loading it twice", async () => {
    renderWithQueryClient(
      <>
        <Elements templateId="t1" />
        <Elements templateId="t1" />
      </>,
    );

    expect(await screen.findAllByText("Header")).toHaveLength(2);
    expect(getAllElements).toHaveBeenCalledTimes(1);
  });

  it("loads the library of another template when templateId changes", async () => {
    const { rerender } = renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");

    rerender(<Elements templateId="t2" />);

    await waitFor(() => expect(getAllElements).toHaveBeenLastCalledWith("t2"));
  });

  it("adds an element from the modal and reloads the list", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");

    await user.click(screen.getByRole("button", { name: "Add element" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Title"), "Footer");
    await user.type(within(dialog).getByLabelText("Value"), "<p>bye</p>");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(addElement).toHaveBeenCalledWith(
        "t1",
        expect.objectContaining({ title: "Footer", value: "<p>bye</p>" }),
      ),
    );
    await waitFor(() => expect(getAllElements).toHaveBeenCalledTimes(2));
  });

  it("edits an element with its key", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");

    await user.click(screen.getByRole("button", { name: "edit" }));
    const dialog = await screen.findByRole("dialog");
    const title = within(dialog).getByLabelText("Title");
    expect(title).toHaveValue("Header");
    await user.clear(title);
    await user.type(title, "Big header");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(updateElement).toHaveBeenCalledWith("t1", {
        key: "e1",
        title: "Big header",
        value: header.value,
      }),
    );
  });

  it("deletes an element and reloads the list", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleteElement).toHaveBeenCalledWith("t1", { key: "e1" });
    await waitFor(() => expect(getAllElements).toHaveBeenCalledTimes(2));
  });

  it("shows why the list could not be loaded and keeps the screen usable", async () => {
    vi.mocked(getAllElements).mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<Elements templateId="t1" />);

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not load the elements",
        description: "Network Error",
      }),
    );
    expect(screen.getByRole("button", { name: "Add element" })).toBeInTheDocument();
  });

  it("keeps the add modal open with the backend's message when adding fails", async () => {
    vi.mocked(addElement).mockRejectedValueOnce({
      response: { data: { error: { code: "VALIDATION", message: "title is required" } } },
    });
    const user = userEvent.setup();
    renderWithQueryClient(<Elements templateId="t1" />);
    await screen.findByText("Header");

    await user.click(screen.getByRole("button", { name: "Add element" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Title"), "Footer");
    await user.type(within(dialog).getByLabelText("Value"), "<p>bye</p>");
    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not add the element",
        description: "title is required",
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(getAllElements).toHaveBeenCalledTimes(1);
  });
});
