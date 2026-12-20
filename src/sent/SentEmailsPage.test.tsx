import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { notification } from "antd";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSentEmail, listSentEmails } from "@/api/main";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import SentEmailsPage from "./SentEmailsPage";

vi.mock("@/api/main", () => ({
  listSentEmails: vi.fn(),
  getSentEmail: vi.fn(),
}));

const digest = {
  id: "s1",
  templateId: "t1",
  templateName: "Weekly digest",
  to: ["ann@example.com", "bob@example.com", "cy@example.com", "dee@example.com"],
  subject: "This week's recipes",
  status: "logged" as const,
  createdAt: "2026-11-30T10:00:00.000Z",
};
const promo = {
  ...digest,
  id: "s2",
  templateId: "t2",
  templateName: "Promo",
  to: ["zoe@example.com"],
  subject: "Sale",
};

beforeEach(() => {
  vi.clearAllMocks();
  // Rendering real notifications leaves antd timers running after jsdom is torn down.
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.mocked(listSentEmails).mockResolvedValue([digest, promo]);
  vi.mocked(getSentEmail).mockResolvedValue({ ...digest, html: "<h1>Recipes</h1>" });
});

describe("SentEmailsPage", () => {
  it("lists the sent emails with recipients and status", async () => {
    renderWithQueryClient(<SentEmailsPage />);

    const row = (await screen.findByText("This week's recipes")).closest("tr")!;
    expect(within(row).getByText("Weekly digest")).toBeInTheDocument();
    expect(within(row).getByText("ann@example.com")).toBeInTheDocument();
    // Long recipient lists collapse after three addresses.
    expect(within(row).queryByText("dee@example.com")).not.toBeInTheDocument();
    expect(within(row).getByText("+1")).toBeInTheDocument();
    expect(within(row).getByText("Logged")).toBeInTheDocument();
    expect(screen.getByText("Sale")).toBeInTheDocument();
  });

  it("says when nothing was sent yet", async () => {
    vi.mocked(listSentEmails).mockResolvedValue([]);
    renderWithQueryClient(<SentEmailsPage />);

    expect(await screen.findByText("No emails sent yet")).toBeInTheDocument();
  });

  it("opens an email in a drawer with its HTML in a sandboxed frame", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<SentEmailsPage />);

    await user.click(await screen.findByRole("button", { name: "This week's recipes" }));

    const drawer = await screen.findByRole("dialog");
    const frame = await within(drawer).findByTitle("Sent email");
    expect(frame).toHaveAttribute("srcdoc", "<h1>Recipes</h1>");
    expect(frame).toHaveAttribute("sandbox", "");
    // The drawer lists every recipient, not just the first few.
    for (const address of digest.to) {
      expect(within(drawer).getByText(address)).toBeInTheDocument();
    }
    expect(getSentEmail).toHaveBeenCalledTimes(1);
    expect(getSentEmail).toHaveBeenCalledWith("s1");
  });

  it("opens an email by clicking its row", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<SentEmailsPage />);

    await user.click(await screen.findByText("zoe@example.com"));

    await waitFor(() => expect(getSentEmail).toHaveBeenCalledWith("s2"));
  });

  it("filters the log by template", async () => {
    const user = userEvent.setup();
    const { container } = renderWithQueryClient(<SentEmailsPage />);
    await screen.findByText("Sale");

    await user.click(container.querySelector(".ant-table-filter-trigger")!);
    await user.click(await screen.findByRole("menuitem", { name: /Promo/ }));
    await user.click(screen.getByRole("button", { name: "OK" }));

    await waitFor(() => expect(screen.queryByText("This week's recipes")).not.toBeInTheDocument());
    expect(screen.getByText("Sale")).toBeInTheDocument();
  });

  it("shows why the log could not be loaded", async () => {
    vi.mocked(listSentEmails).mockRejectedValue(new Error("Network Error"));
    renderWithQueryClient(<SentEmailsPage />);

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not load the sent emails",
        description: "Network Error",
      }),
    );
  });

  it("closes the drawer and says why when an email cannot be opened", async () => {
    vi.mocked(getSentEmail).mockRejectedValue({
      response: { data: { error: { code: "NOT_FOUND", message: "Sent email s1 not found" } } },
    });
    const user = userEvent.setup();
    renderWithQueryClient(<SentEmailsPage />);

    await user.click(await screen.findByRole("button", { name: "This week's recipes" }));

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not open the email",
        description: "Sent email s1 not found",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("asks again when an email that failed to open is clicked again", async () => {
    vi.mocked(getSentEmail).mockRejectedValueOnce(new Error("Network Error"));
    const user = userEvent.setup();
    renderWithQueryClient(<SentEmailsPage />);
    const subject = await screen.findByRole("button", { name: "This week's recipes" });

    await user.click(subject);
    await waitFor(() => expect(notification.error).toHaveBeenCalledTimes(1));
    await user.click(subject);

    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByTitle("Sent email")).toHaveAttribute(
      "srcdoc",
      "<h1>Recipes</h1>",
    );
    expect(getSentEmail).toHaveBeenCalledTimes(2);
  });

  it("does not load an email again when it is reopened", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<SentEmailsPage />);
    const subject = await screen.findByRole("button", { name: "This week's recipes" });

    await user.click(subject);
    await within(await screen.findByRole("dialog")).findByTitle("Sent email");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(subject);
    await within(await screen.findByRole("dialog")).findByTitle("Sent email");

    // A sent email never changes, so the cached one is shown.
    expect(getSentEmail).toHaveBeenCalledTimes(1);
  });
});
