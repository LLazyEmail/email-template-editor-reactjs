import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendEmail } from "@/api/main";
import { queryKeys } from "@/queries/keys";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import SendEmailModal from "./SendEmailModal";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

vi.mock("@/api/main", () => ({ sendEmail: vi.fn() }));

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.spyOn(notification, "success").mockImplementation(() => {});
  vi.mocked(sendEmail).mockResolvedValue({
    id: "s1",
    templateId: "t1",
    templateName: "Weekly digest",
    to: ["ann@example.com"],
    subject: "Weekly digest",
    status: "logged",
    createdAt: "2026-12-01T10:00:00.000Z",
  });
});

const renderModal = (onClose = vi.fn()) => {
  renderWithQueryClient(
    <SendEmailModal open templateId="t1" defaultSubject="Weekly digest" onClose={onClose} />,
  );
  return { onClose, dialog: screen.getByRole("dialog", { name: "Send email" }) };
};

describe("SendEmailModal", () => {
  it("sends to the typed addresses with the template name as the default subject", async () => {
    const user = userEvent.setup();
    const { dialog, onClose } = renderModal();

    expect(within(dialog).getByLabelText("Subject")).toHaveValue("Weekly digest");
    await user.type(within(dialog).getByLabelText("To"), "ann@example.com{Enter}bob@example.com,");
    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(sendEmail).toHaveBeenCalledWith("t1", {
        to: ["ann@example.com", "bob@example.com"],
        subject: "Weekly digest",
      }),
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(notification.success).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Logged in Sent emails" }),
    );
  });

  it("keeps the prefilled subject under StrictMode (as in next dev)", () => {
    renderWithQueryClient(
      <SendEmailModal open templateId="t1" defaultSubject="Weekly digest" onClose={vi.fn()} />,
      { wrapper: StrictMode },
    );

    expect(screen.getByLabelText("Subject")).toHaveValue("Weekly digest");
  });

  it("links the success message to the sent emails", async () => {
    const user = userEvent.setup();
    const { dialog } = renderModal();

    await user.type(within(dialog).getByLabelText("To"), "ann@example.com,");
    await user.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() => expect(notification.success).toHaveBeenCalled());

    const { actions } = vi.mocked(notification.success).mock.calls[0][0];
    renderWithQueryClient(<>{actions}</>);
    await user.click(screen.getByRole("button", { name: "Open Sent emails" }));
    expect(push).toHaveBeenCalledWith("/sent");
  });

  it("asks for at least one recipient", async () => {
    const user = userEvent.setup();
    const { dialog } = renderModal();

    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    expect(await within(dialog).findByText("Add at least one recipient")).toBeInTheDocument();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("rejects something that is not an email address", async () => {
    const user = userEvent.setup();
    const { dialog } = renderModal();

    await user.type(within(dialog).getByLabelText("To"), "ann@example.com,not-an-email,");
    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    expect(
      await within(dialog).findByText("Not an email address: not-an-email"),
    ).toBeInTheDocument();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("asks for a subject", async () => {
    const user = userEvent.setup();
    const { dialog } = renderModal();

    await user.type(within(dialog).getByLabelText("To"), "ann@example.com,");
    await user.clear(within(dialog).getByLabelText("Subject"));
    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    expect(await within(dialog).findByText("Enter a subject")).toBeInTheDocument();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("stays open with the backend's message when sending fails", async () => {
    vi.mocked(sendEmail).mockRejectedValue({
      response: { data: { error: { code: "TREE_EMPTY", message: "The template is empty" } } },
    });
    const user = userEvent.setup();
    const { dialog, onClose } = renderModal();

    await user.type(within(dialog).getByLabelText("To"), "ann@example.com,");
    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not send the email",
        description: "The template is empty",
      }),
    );
    expect(onClose).not.toHaveBeenCalled();
  });

  it("marks the sent-emails log as stale, so the Sent emails page shows the new entry", async () => {
    const user = userEvent.setup();
    const { queryClient } = renderWithQueryClient(
      <SendEmailModal open templateId="t1" defaultSubject="Weekly digest" onClose={vi.fn()} />,
    );
    queryClient.setQueryData(queryKeys.sentEmails.list("w1"), []);
    const dialog = screen.getByRole("dialog", { name: "Send email" });

    await user.type(within(dialog).getByLabelText("To"), "ann@example.com,");
    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(queryClient.getQueryState(queryKeys.sentEmails.list("w1"))?.isInvalidated).toBe(true),
    );
  });
});
