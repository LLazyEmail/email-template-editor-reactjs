import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addMember,
  deleteWorkspace,
  getCurrentUser,
  listMembers,
  removeMember,
  renameWorkspace,
} from "@/api/main";
import { queryKeys } from "@/queries/keys";
import { TEST_WORKSPACE, renderWithQueryClient } from "@/test/renderWithQueryClient";
import WorkspacePage from "./WorkspacePage";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

vi.mock("@/api/main", () => ({
  getCurrentUser: vi.fn(),
  listMembers: vi.fn(),
  addMember: vi.fn(() => Promise.resolve({})),
  removeMember: vi.fn(() => Promise.resolve()),
  renameWorkspace: vi.fn(() => Promise.resolve()),
  deleteWorkspace: vi.fn(() => Promise.resolve()),
}));

const joinedAt = "2026-11-01T09:00:00.000Z";
const ada = {
  userId: "u1",
  name: "Ada",
  email: "ada@example.com",
  role: "admin",
  joinedAt,
} as const;
const bob = {
  userId: "u2",
  name: "Bob",
  email: "bob@example.com",
  role: "member",
  joinedAt,
} as const;

const signInAs = ({ userId, name, email }: typeof ada | typeof bob) =>
  vi.mocked(getCurrentUser).mockResolvedValue({ id: userId, name, email });

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(listMembers).mockResolvedValue([ada, bob]);
  signInAs(ada);
});

const rowOf = async (name: string) => (await screen.findByText(name)).closest("tr")!;

describe("WorkspacePage for the admin", () => {
  it("lists the members and offers to remove everyone but the admin", async () => {
    renderWithQueryClient(<WorkspacePage />);
    expect(screen.getByRole("heading", { name: "Kitchen" })).toBeInTheDocument();
    const adaRow = await rowOf("ada@example.com");
    expect(within(adaRow).getByText("Admin")).toBeInTheDocument();
    expect(await within(adaRow).findByText("(you)")).toBeInTheDocument();
    expect(within(adaRow).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Bob" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Leave/ })).not.toBeInTheDocument();
    expect(listMembers).toHaveBeenCalledWith("w1");
  });

  it("adds a member by email and reloads the list", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<WorkspacePage />);
    await rowOf("bob@example.com");
    // Resetting the form replaces the input, so look it up again every time.
    const input = () => screen.getByLabelText("Add a member by email");

    await user.type(input(), "cy@example.com");
    await user.click(screen.getByRole("button", { name: /Add member/ }));

    await waitFor(() => expect(input()).toHaveValue(""));
    expect(addMember).toHaveBeenCalledWith("w1", { email: "cy@example.com" });
    expect(listMembers).toHaveBeenCalledTimes(2);
  });

  it("says why a member could not be added and keeps the address", async () => {
    const user = userEvent.setup();
    vi.mocked(addMember).mockRejectedValueOnce({
      response: { status: 404, data: { error: { message: "No account with this email" } } },
    });
    renderWithQueryClient(<WorkspacePage />);
    const input = screen.getByLabelText("Add a member by email");
    await user.type(input, "cy@example.com");
    await user.click(screen.getByRole("button", { name: /Add member/ }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not add the member",
        description: "No account with this email",
      }),
    );
    expect(input).toHaveValue("cy@example.com");
  });

  it("removes a member after a confirmation", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<WorkspacePage />);
    await user.click(await screen.findByRole("button", { name: "Remove Bob" }));
    expect(removeMember).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(removeMember).toHaveBeenCalledWith("w1", "u2"));
  });

  it("renames the workspace", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<WorkspacePage />);
    await user.click(screen.getByRole("button", { name: /Rename/ }));
    const dialog = await screen.findByRole("dialog", { name: "Rename workspace" });
    const input = within(dialog).getByLabelText("Name");
    expect(input).toHaveValue("Kitchen");
    await user.clear(input);
    await user.type(input, "Bakery");
    await user.click(within(dialog).getByRole("button", { name: "Rename" }));
    await waitFor(() => expect(renameWorkspace).toHaveBeenCalledWith("w1", { name: "Bakery" }));
  });

  it("deletes the workspace only after its name was typed", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderWithQueryClient(<WorkspacePage />);
    queryClient.setQueryData(queryKeys.workspaces, [TEST_WORKSPACE]);
    await user.click(screen.getByRole("button", { name: /Delete workspace/ }));
    const dialog = await screen.findByRole("dialog", { name: 'Delete "Kitchen"?' });
    const confirm = within(dialog).getByRole("button", { name: "Delete workspace" });
    const input = within(dialog).getByLabelText('Type "Kitchen" to confirm');

    await user.type(input, "Kitche{Enter}");
    expect(confirm).toBeDisabled();
    expect(deleteWorkspace).not.toHaveBeenCalled();

    await user.type(input, "n");
    await user.click(confirm);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/templates"));
    expect(deleteWorkspace).toHaveBeenCalledWith("w1");
    expect(queryClient.getQueryData(queryKeys.workspaces)).toEqual([]);
  });
});

describe("WorkspacePage for a member", () => {
  it("shows the members but nothing to manage, and lets them leave", async () => {
    const user = userEvent.setup();
    signInAs(bob);
    renderWithQueryClient(<WorkspacePage />, {
      workspace: { ...TEST_WORKSPACE, role: "member" },
    });
    expect(within(await rowOf("bob@example.com")).getByText("(you)")).toBeInTheDocument();
    for (const name of [/Rename/, /Delete/, /Add member/, /Remove/]) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /Leave workspace/ }));
    await user.click(await screen.findByRole("button", { name: "Leave" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/templates"));
    expect(removeMember).toHaveBeenCalledWith("w1", "u2");
  });
});
