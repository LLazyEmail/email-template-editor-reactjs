import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfigProvider, notification } from "antd";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { generate, getTemplate, getTree, saveTree } from "@/api/main";
import type { SaveTree, TemplateSummary, TreeNodeData } from "@/api/main.types";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";

import Main from "./Main";

// CSS animations do not finish in jsdom; close dialogs immediately.
function WithoutMotion({ children }: { children: ReactNode }) {
  return <ConfigProvider theme={{ token: { motion: false } }}>{children}</ConfigProvider>;
}

const renderEditor = (templateId: string) =>
  renderWithQueryClient(<Main templateId={templateId} />, { wrapper: WithoutMotion });

const mocks = vi.hoisted(() => ({ push: vi.fn(), unmountedChats: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));

vi.mock("./Chat/ChatPanel", () => ({
  default: function ChatPanelMock({ templateId }: { templateId: string }) {
    useEffect(() => () => mocks.unmountedChats(templateId), [templateId]);
    return <div>Conversation for {templateId}</div>;
  },
}));

vi.mock("@/api/main", () => ({
  getTemplate: vi.fn(),
  getTree: vi.fn(),
  saveTree: vi.fn(),
  generate: vi.fn(),
  sendEmail: vi.fn(),
  getAllElements: vi.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const summary = (id: string, name: string, workspaceId: string): TemplateSummary => ({
  id,
  name,
  workspaceId,
  createdAt: "2026-11-01T09:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
});

const missing = {
  response: { status: 404, data: { error: { code: "NOT_FOUND", message: "Deleted" } } },
};

let trees: Record<string, TreeNodeData[]>;

async function openRootDialog(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("heading", { name: "Weekly digest" });
  await user.click(screen.getByRole("button", { name: "Add root element" }));
  return screen.findByRole("dialog", { name: "Add root element" });
}

async function fillAndSubmit(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  html: string,
) {
  const input = within(dialog).getByLabelText("Value");
  await user.clear(input);
  await user.click(input);
  await user.paste(html);
  await user.click(within(dialog).getByRole("button", { name: "Submit" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  trees = { t1: [], t2: [{ key: "2", title: "root", value: "<p>Second template</p>" }] };
  vi.mocked(getTemplate).mockImplementation(async (id) =>
    id === "t2" ? summary("t2", "Monthly digest", "w3") : summary(id, "Weekly digest", "w2"),
  );
  vi.mocked(getTree).mockImplementation(async (id) => structuredClone(trees[id] ?? []));
  vi.mocked(saveTree).mockImplementation(async (id, data: SaveTree) => {
    trees[id] = structuredClone(data.treeData);
    return {};
  });
  vi.mocked(generate).mockResolvedValue("https://example.com/generated.html");
  vi.spyOn(notification, "error").mockImplementation(() => {});
  vi.spyOn(notification, "success").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("editor persistence state", () => {
  test("keeps the root dialog open until the saved HTML has been reloaded", async () => {
    const user = userEvent.setup();
    const html = "<!doctype html>\n<table><tr><td>Привіт &amp; welcome $&</td></tr></table>";
    const saved = deferred<void>();
    const reloaded = deferred<TreeNodeData[]>();
    vi.mocked(saveTree).mockImplementationOnce(async (_id, data: SaveTree) => {
      await saved.promise;
      trees.t1 = structuredClone(data.treeData);
      return {};
    });

    renderEditor("t1");
    const dialog = await openRootDialog(user);
    await fillAndSubmit(user, dialog, html);

    const expected: TreeNodeData[] = [{ title: "root", key: "1", value: html, children: [] }];
    await waitFor(() => expect(saveTree).toHaveBeenCalledWith("t1", { treeData: expected }));
    expect(screen.queryByTitle("Email preview")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Send email/, hidden: true })).toBeDisabled();

    vi.mocked(getTree).mockImplementationOnce(() => reloaded.promise);
    await act(async () => saved.resolve());
    await waitFor(() => expect(getTree).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("dialog", { name: "Add root element" })).toBeVisible();

    await act(async () => reloaded.resolve(expected));
    expect(await screen.findByTitle("Email preview")).toHaveAttribute("srcdoc", html);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add root element" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: "Add root element" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Send email/ })).toBeEnabled();
  });

  test("retains unsaved HTML after a failed save and allows the same content to be retried", async () => {
    const user = userEvent.setup();
    const html = "<section><h1>Ласкаво просимо</h1>{{content}}</section>";
    vi.mocked(saveTree).mockRejectedValueOnce(new Error("Storage unavailable"));
    renderEditor("t1");

    const dialog = await openRootDialog(user);
    await fillAndSubmit(user, dialog, html);

    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not save the root element",
        description: "Storage unavailable",
      }),
    );
    expect(within(dialog).getByLabelText("Value")).toHaveValue(html);
    expect(trees.t1).toEqual([]);
    expect(screen.queryByTitle("Email preview")).not.toBeInTheDocument();
    expect(getTree).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole("button", { name: "Submit" }));

    expect(await screen.findByTitle("Email preview")).toHaveAttribute("srcdoc", html);
    expect(saveTree).toHaveBeenCalledTimes(2);
    expect(vi.mocked(saveTree).mock.calls[1]).toEqual(vi.mocked(saveTree).mock.calls[0]);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add root element" })).not.toBeInTheDocument(),
    );
  });

  test.each(["Cancel", "Close"])("discards an unsaved root when closed with %s", async (action) => {
    const user = userEvent.setup();
    renderEditor("t1");
    const dialog = await openRootDialog(user);

    await user.click(within(dialog).getByLabelText("Value"));
    await user.paste("<p>Discard me</p>");
    await user.click(within(dialog).getByRole("button", { name: action }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Add root element" })).not.toBeInTheDocument(),
    );

    await waitFor(() => expect(screen.getByRole("button", { name: /Send email/ })).toBeDisabled());
    const reopened = await openRootDialog(user);
    expect(within(reopened).getByLabelText("Value")).toHaveValue("");
    expect(saveTree).not.toHaveBeenCalled();
  });

  test("loads the other template and starts a fresh conversation when the template changes", async () => {
    trees.t1 = [
      {
        key: "1",
        title: "root",
        value: "<main>{{content}}</main>",
        children: [{ key: "c1", title: "{{content}}", value: "<p>First template</p>" }],
      },
    ];
    const view = renderEditor("t1");
    expect(await screen.findByTitle("Email preview")).toHaveAttribute(
      "srcdoc",
      "<main><p>First template</p></main>",
    );
    await screen.findByText("Conversation for t1");

    view.rerender(<Main templateId="t2" />);

    expect(await screen.findByRole("heading", { name: "Monthly digest" })).toBeInTheDocument();
    expect(await screen.findByTitle("Email preview")).toHaveAttribute(
      "srcdoc",
      "<p>Second template</p>",
    );
    expect(await screen.findByText("Conversation for t2")).toBeInTheDocument();
    expect(mocks.unmountedChats).toHaveBeenCalledWith("t1");
    await waitFor(() => expect(view.selectWorkspace).toHaveBeenLastCalledWith("w3"));

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(await screen.findByText("https://example.com/generated.html")).toBeInTheDocument();
    expect(generate).toHaveBeenCalledWith("t2");
    expect(trees.t1[0].children?.[0].value).toBe("<p>First template</p>");
  });

  test("does not switch workspaces before the template has loaded", async () => {
    const loading = deferred<TemplateSummary>();
    vi.mocked(getTemplate).mockImplementationOnce(() => loading.promise);
    const view = renderEditor("t1");

    await screen.findByText(/No email yet/);
    expect(view.selectWorkspace).not.toHaveBeenCalled();

    await act(async () => loading.resolve(summary("t1", "Weekly digest", "w2")));
    await screen.findByRole("heading", { name: "Weekly digest" });
    await waitFor(() => expect(view.selectWorkspace).toHaveBeenCalledExactlyOnceWith("w2"));
  });
});

describe("generated HTML export state", () => {
  test("opens the latest generated export and keeps it when regeneration fails", async () => {
    const user = userEvent.setup();
    const focus = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue({ focus } as unknown as Window);
    const first = "https://example.com/exports/first.html";
    const second = "https://example.com/exports/second.html";
    vi.mocked(generate)
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second)
      .mockRejectedValueOnce(new Error("Export failed"));
    renderEditor("t1");

    await user.click(screen.getByRole("button", { name: "Generate" }));
    await user.click(await screen.findByText(first));
    expect(open).toHaveBeenLastCalledWith(first, "_blank");
    expect(focus).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Generate" }));
    await user.click(await screen.findByText(second));
    expect(screen.queryByText(first)).not.toBeInTheDocument();
    expect(open).toHaveBeenLastCalledWith(second, "_blank");

    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not generate the template",
        description: "Export failed",
      }),
    );
    expect(screen.getByText(second)).toBeInTheDocument();
    expect(saveTree).not.toHaveBeenCalled();

    open.mockReturnValue(null);
    await user.click(screen.getByText(second));
    expect(open).toHaveBeenCalledTimes(3);
    expect(focus).toHaveBeenCalledTimes(2);
  });
});

describe("deleted template navigation", () => {
  test.each(["template", "tree"] as const)(
    "shows the missing-template page when only the %s is gone and navigates back",
    async (resource) => {
      const user = userEvent.setup();
      if (resource === "template") vi.mocked(getTemplate).mockRejectedValueOnce(missing);
      else vi.mocked(getTree).mockRejectedValueOnce(missing);

      renderEditor("t1");
      const back = await screen.findByRole("link", { name: "Back to templates" });
      expect(screen.getByText("Template not found")).toBeInTheDocument();
      expect(notification.error).not.toHaveBeenCalled();

      await user.click(back);
      expect(mocks.push).toHaveBeenCalledExactlyOnceWith("/templates");
    },
  );

  test.each(["metaKey", "ctrlKey", "shiftKey", "altKey"] as const)(
    "leaves %s clicks on the back link to the browser",
    async (modifier) => {
      vi.mocked(getTemplate).mockRejectedValueOnce(missing);
      renderEditor("t1");
      const back = await screen.findByRole("link", { name: "Back to templates" });

      let prevented: boolean | undefined;
      const record = (event: MouseEvent) => {
        prevented = event.defaultPrevented;
        event.preventDefault();
      };
      document.addEventListener("click", record);
      try {
        fireEvent.click(back, { [modifier]: true });
      } finally {
        document.removeEventListener("click", record);
      }

      expect(prevented).toBe(false);
      expect(mocks.push).not.toHaveBeenCalled();
      expect(back).toHaveAttribute("href", "/templates");
    },
  );

  test("still reports a network error from one request when the other reports a deletion", async () => {
    vi.mocked(getTemplate).mockRejectedValueOnce(missing);
    vi.mocked(getTree).mockRejectedValueOnce(new Error("Network Error"));

    renderEditor("t1");

    expect(await screen.findByText("Template not found")).toBeInTheDocument();
    await waitFor(() =>
      expect(notification.error).toHaveBeenCalledWith({
        title: "Could not load the template tree",
        description: "Network Error",
      }),
    );
    expect(notification.error).toHaveBeenCalledTimes(1);
  });
});
