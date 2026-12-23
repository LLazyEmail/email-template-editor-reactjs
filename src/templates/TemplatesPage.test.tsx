import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTemplate, deleteTemplate, listTemplates, renameTemplate } from "@/api/main";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import TemplatesPage from "./TemplatesPage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

vi.mock("@/api/main", () => ({
  listTemplates: vi.fn(),
  createTemplate: vi.fn(),
  renameTemplate: vi.fn(() => Promise.resolve()),
  deleteTemplate: vi.fn(() => Promise.resolve()),
}));

const weekly = {
  id: "t1",
  workspaceId: "w1",
  name: "Weekly digest",
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};
const promo = { ...weekly, id: "t2", name: "Promo" };

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(listTemplates).mockResolvedValue([weekly, promo]);
});

const rowOf = async (name: string) => (await screen.findByText(name)).closest("tr")!;

describe("TemplatesPage", () => {
  it("lists the templates with links to the editor", async () => {
    renderWithQueryClient(<TemplatesPage />);

    expect(await screen.findByRole("link", { name: "Weekly digest" })).toHaveAttribute(
      "href",
      "/templates/t1",
    );
    expect(screen.getByRole("link", { name: "Promo" })).toHaveAttribute("href", "/templates/t2");
    expect(
      within(await rowOf("Weekly digest")).getByText(new Date(weekly.updatedAt).toLocaleString()),
    ).toBeInTheDocument();
  });

  it("offers to create the first template when there are none", async () => {
    vi.mocked(listTemplates).mockResolvedValue([]);
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);

    expect(await screen.findByText("No templates yet")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create a template" }));
    expect(await screen.findByRole("dialog", { name: "New template" })).toBeInTheDocument();
  });

  it("creates a template and opens it in the editor", async () => {
    vi.mocked(createTemplate).mockResolvedValue({ ...weekly, id: "new-1", name: "Launch" });
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: /New template/ }));
    const dialog = await screen.findByRole("dialog", { name: "New template" });
    await user.type(within(dialog).getByLabelText("Name"), "  Launch ");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/templates/new-1"));
    expect(createTemplate).toHaveBeenCalledWith("w1", { name: "Launch" });
  });

  it("requires a name", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: /New template/ }));
    const dialog = await screen.findByRole("dialog", { name: "New template" });
    await user.type(within(dialog).getByLabelText("Name"), "   ");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    expect(await within(dialog).findByText("Enter a name")).toBeInTheDocument();
    expect(createTemplate).not.toHaveBeenCalled();
  });

  it("keeps the dialog open with the backend's message when creating fails", async () => {
    vi.mocked(createTemplate).mockRejectedValue({
      response: { data: { error: { code: "VALIDATION_ERROR", message: "name is too long" } } },
    });
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);
    await screen.findByText("Weekly digest");

    await user.click(screen.getByRole("button", { name: /New template/ }));
    const dialog = await screen.findByRole("dialog", { name: "New template" });
    await user.type(within(dialog).getByLabelText("Name"), "Launch");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not create the template",
        description: "name is too long",
      }),
    );
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "New template" })).toBeInTheDocument();
  });

  it("renames a template and reloads the list", async () => {
    const user = userEvent.setup();
    // StrictMode, as in next dev: the prefilled name must survive the double mount.
    renderWithQueryClient(<TemplatesPage />, { wrapper: StrictMode });
    await screen.findByText("Weekly digest");
    const loads = vi.mocked(listTemplates).mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Rename Weekly digest" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename template" });
    const name = within(dialog).getByLabelText("Name");
    expect(name).toHaveValue("Weekly digest");
    await user.clear(name);
    await user.type(name, "Monthly digest");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(renameTemplate).toHaveBeenCalledWith("t1", { name: "Monthly digest" }),
    );
    await waitFor(() => expect(listTemplates).toHaveBeenCalledTimes(loads + 1));
  });

  it("deletes a template after confirmation", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);
    await screen.findByText("Promo");

    await user.click(screen.getByRole("button", { name: "Delete Promo" }));
    expect(await screen.findByText(/Sent emails stay in the log/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(deleteTemplate).toHaveBeenCalledWith("t2"));
    await waitFor(() => expect(listTemplates).toHaveBeenCalledTimes(2));
  });

  it("shows why the list could not be loaded", async () => {
    vi.mocked(listTemplates).mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<TemplatesPage />);

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not load the templates",
        description: "Network Error",
      }),
    );
    expect(screen.getByRole("button", { name: /New template/ })).toBeInTheDocument();
  });

  it("shows the new template in the list after creating it", async () => {
    const launch = { ...weekly, id: "new-1", name: "Launch" };
    vi.mocked(createTemplate).mockResolvedValue(launch);
    const user = userEvent.setup();
    renderWithQueryClient(<TemplatesPage />);
    await screen.findByText("Weekly digest");
    vi.mocked(listTemplates).mockResolvedValue([launch, weekly, promo]);

    await user.click(screen.getByRole("button", { name: /New template/ }));
    const dialog = await screen.findByRole("dialog", { name: "New template" });
    await user.type(within(dialog).getByLabelText("Name"), "Launch");
    await user.click(within(dialog).getByRole("button", { name: "Create" }));

    expect(await screen.findByRole("link", { name: "Launch" })).toHaveAttribute(
      "href",
      "/templates/new-1",
    );
    expect(listTemplates).toHaveBeenCalledTimes(2);
  });
});
