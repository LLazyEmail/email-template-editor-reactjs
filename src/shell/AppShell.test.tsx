import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePathname } from "next/navigation";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createWorkspace, getCurrentUser, listWorkspaces, logout } from "@/api/main";
import { loadApiKey, saveApiKey } from "@/ai/keyStore";
import { TEST_WORKSPACE } from "@/test/renderWithQueryClient";
import { useCurrentWorkspace } from "@/workspaces/WorkspaceContext";
import AppShell, { navKey } from "./AppShell";
import {
  parseColorSchemeHint,
  parseThemePreference,
  resolveThemeMode,
  themeCookie,
} from "./themeMode";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({
  usePathname: vi.fn(() => "/templates"),
  useRouter: () => router,
}));

vi.mock("@/api/main", () => ({
  getCurrentUser: vi.fn(),
  listWorkspaces: vi.fn(),
  createWorkspace: vi.fn(),
  logout: vi.fn(),
}));

const ada = { id: "u1", email: "ada@example.com", name: "Ada" };
const kitchen = { ...TEST_WORKSPACE, id: "w1", name: "Kitchen" };
const studio = { ...TEST_WORKSPACE, id: "w2", name: "Studio", role: "member" as const };
const unauthorized = { response: { status: 401 } };

/** Stands in for the OS: `setDark` flips prefers-color-scheme and notifies listeners. */
const mockSystemScheme = (initiallyDark: boolean) => {
  let dark = initiallyDark;
  // antd's breakpoint observer (Layout.Sider) also listens; it reads `matches` from the event.
  const listeners = new Set<{ query: string; listener: (event: { matches: boolean }) => void }>();
  const matches = (query: string) => query.includes("prefers-color-scheme: dark") && dark;
  window.matchMedia = (query: string) =>
    ({
      get matches() {
        return matches(query);
      },
      media: query,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
        listeners.add({ query, listener }),
      removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) =>
        listeners.forEach((entry) => entry.listener === listener && listeners.delete(entry)),
    }) as unknown as MediaQueryList;
  return {
    setDark: (value: boolean) => {
      dark = value;
      act(() => listeners.forEach(({ query, listener }) => listener({ matches: matches(query) })));
    },
  };
};

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(usePathname).mockReturnValue("/templates");
  vi.mocked(getCurrentUser).mockResolvedValue(ada);
  vi.mocked(listWorkspaces).mockResolvedValue([kitchen, studio]);
  vi.mocked(logout).mockResolvedValue(undefined);
  mockSystemScheme(false);
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  document.cookie = "theme=; path=/; max-age=0";
  document.documentElement.style.colorScheme = "";
});

const CurrentWorkspace = () => <>page of {useCurrentWorkspace().current.name}</>;

const shell = (preference: "system" | "light" | "dark", systemMode: "light" | "dark") => (
  <AppShell initialPreference={preference} initialSystemMode={systemMode}>
    <CurrentWorkspace />
  </AppShell>
);

/** Renders the shell and waits until the user and the workspaces are loaded. */
const renderShell = async (...args: Parameters<typeof shell>) => {
  const view = render(shell(...args));
  await screen.findByText(/^page of/);
  return view;
};

const colorScheme = () => document.documentElement.style.colorScheme;

test("links the templates list and the sent emails", async () => {
  await renderShell("system", "light");

  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  expect(within(nav).getByRole("link", { name: "Templates" })).toHaveAttribute(
    "href",
    "/templates",
  );
  expect(within(nav).getByRole("link", { name: "Sent emails" })).toHaveAttribute("href", "/sent");
  expect(screen.getByText("page of Kitchen")).toBeInTheDocument();
});

test("highlights the section of the current page", async () => {
  vi.mocked(usePathname).mockReturnValue("/templates/t1");
  const { unmount } = await renderShell("system", "light");
  expect(screen.getByRole("menuitem", { name: /Templates/ })).toHaveClass("ant-menu-item-selected");
  expect(screen.getByRole("menuitem", { name: /Sent emails/ })).not.toHaveClass(
    "ant-menu-item-selected",
  );
  unmount();

  vi.mocked(usePathname).mockReturnValue("/sent");
  await renderShell("system", "light");
  expect(screen.getByRole("menuitem", { name: /Sent emails/ })).toHaveClass(
    "ant-menu-item-selected",
  );
});

test("navKey maps a path to its menu item", () => {
  expect(navKey("/templates")).toBe("templates");
  expect(navKey("/templates/abc")).toBe("templates");
  expect(navKey("/sent")).toBe("sent");
  expect(navKey("/workspace")).toBe("workspace");
  expect(navKey("/sentinel")).toBeUndefined();
  expect(navKey("/")).toBeUndefined();
  expect(navKey(null)).toBeUndefined();
});

test("a saved choice wins over the OS", async () => {
  mockSystemScheme(true);
  await renderShell("light", "dark");
  expect(screen.getByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
  expect(colorScheme()).toBe("light");
});

test("system follows the OS, including later changes", async () => {
  const os = mockSystemScheme(true);
  // The server saw no hint (light); the browser corrects it after hydration.
  await renderShell("system", "light");
  expect(screen.getByRole("button", { name: "Theme: System" })).toBeInTheDocument();
  expect(colorScheme()).toBe("dark");

  os.setDark(false);
  expect(colorScheme()).toBe("light");
});

test("picking a theme in the header menu applies it and remembers it in a cookie", async () => {
  const user = userEvent.setup();
  await renderShell("system", "light");

  await user.click(screen.getByRole("button", { name: "Theme: System" }));
  await user.click(await screen.findByRole("menuitem", { name: /Dark/ }));
  expect(screen.getByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();
  expect(document.cookie).toContain("theme=dark");
  expect(colorScheme()).toBe("dark");

  await user.click(screen.getByRole("button", { name: "Theme: Dark" }));
  await user.click(await screen.findByRole("menuitem", { name: /System/ }));
  expect(document.cookie).toContain("theme=system");
  expect(colorScheme()).toBe("light");
});

test("the app header holds the workspace, theme and account menus", async () => {
  await renderShell("system", "light");
  const buttons = within(screen.getByRole("banner")).getAllByRole("button");
  expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
    "Workspace: Kitchen",
    "Theme: System",
    "Account: Ada",
  ]);
});

test("sends a visitor to the sign-in page and remembers where they wanted to go", async () => {
  vi.mocked(getCurrentUser).mockRejectedValue(unauthorized);
  vi.mocked(usePathname).mockReturnValue("/templates/t1");
  render(shell("system", "light"));

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login?next=%2Ftemplates%2Ft1"));
  expect(screen.queryByText(/^page of/)).not.toBeInTheDocument();
  expect(listWorkspaces).not.toHaveBeenCalled();
});

test("shows the auth pages without a user, sidebar or workspace", () => {
  vi.mocked(usePathname).mockReturnValue("/login");
  render(
    <AppShell initialPreference="system" initialSystemMode="light">
      form
    </AppShell>,
  );
  expect(screen.getByText("form")).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Theme: System" })).toBeInTheDocument();
});

test("offers to try again when the server cannot be reached", async () => {
  const user = userEvent.setup();
  // A 4xx is not retried by the query client, which keeps the test fast.
  const down = Object.assign(new Error("Server is down"), { response: { status: 418 } });
  vi.mocked(getCurrentUser).mockRejectedValueOnce(down);
  render(shell("system", "light"));

  expect(await screen.findByText("Server is down")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("page of Kitchen")).toBeInTheDocument();
});

test("signing out leaves the app and removes the saved AI keys", async () => {
  const user = userEvent.setup();
  saveApiKey("openai", "secret", "local");
  await renderShell("system", "light");

  await user.click(screen.getByRole("button", { name: "Account: Ada" }));
  expect(await screen.findByText("ada@example.com")).toBeInTheDocument();
  await user.click(screen.getByRole("menuitem", { name: /Sign out/ }));

  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login"));
  expect(logout).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/^page of/)).not.toBeInTheDocument();
  await waitFor(() => expect(loadApiKey("openai")).toBeNull());
});

test("switches the workspace and remembers it", async () => {
  const user = userEvent.setup();
  const { unmount } = await renderShell("system", "light");

  await user.click(screen.getByRole("button", { name: "Workspace: Kitchen" }));
  await user.click(await screen.findByRole("menuitem", { name: "Studio" }));
  expect(screen.getByText("page of Studio")).toBeInTheDocument();
  expect(router.push).not.toHaveBeenCalled();
  unmount();

  await renderShell("system", "light");
  expect(screen.getByText("page of Studio")).toBeInTheDocument();
});

test("switching the workspace closes the open template", async () => {
  const user = userEvent.setup();
  vi.mocked(usePathname).mockReturnValue("/templates/t1");
  await renderShell("system", "light");
  await user.click(screen.getByRole("button", { name: "Workspace: Kitchen" }));
  await user.click(await screen.findByRole("menuitem", { name: "Studio" }));
  expect(router.push).toHaveBeenCalledWith("/templates");
});

test("falls back to the first workspace when the remembered one is gone", async () => {
  window.localStorage.setItem("llazyemail.workspace", "deleted");
  await renderShell("system", "light");
  expect(screen.getByText("page of Kitchen")).toBeInTheDocument();
});

test("creates another workspace and switches to it", async () => {
  const user = userEvent.setup();
  vi.mocked(createWorkspace).mockResolvedValue({ ...kitchen, id: "w3", name: "Bakery" });
  await renderShell("system", "light");

  await user.click(screen.getByRole("button", { name: "Workspace: Kitchen" }));
  await user.click(await screen.findByRole("menuitem", { name: /New workspace/ }));
  const dialog = await screen.findByRole("dialog", { name: "New workspace" });
  await user.type(within(dialog).getByLabelText("Name"), "Bakery");
  await user.click(within(dialog).getByRole("button", { name: "Create" }));

  expect(await screen.findByText("page of Bakery")).toBeInTheDocument();
  expect(createWorkspace).toHaveBeenCalledWith({ name: "Bakery" });
});

test("a user without a workspace creates one first", async () => {
  const user = userEvent.setup();
  vi.mocked(listWorkspaces).mockResolvedValue([]);
  vi.mocked(createWorkspace).mockResolvedValue(kitchen);
  render(shell("system", "light"));

  await user.type(await screen.findByLabelText("Workspace name"), " Kitchen ");
  await user.click(screen.getByRole("button", { name: "Create workspace" }));

  expect(await screen.findByText("page of Kitchen")).toBeInTheDocument();
  expect(createWorkspace).toHaveBeenCalledWith({ name: "Kitchen" });
});

test("theme helpers parse the cookie and the client hint", () => {
  expect(parseThemePreference("dark")).toBe("dark");
  expect(parseThemePreference("light")).toBe("light");
  expect(parseThemePreference(undefined)).toBe("system");
  expect(parseThemePreference("purple")).toBe("system");

  expect(parseColorSchemeHint('"dark"')).toBe("dark");
  expect(parseColorSchemeHint('"light"')).toBe("light");
  expect(parseColorSchemeHint(null)).toBe("light");

  expect(resolveThemeMode("system", "dark")).toBe("dark");
  expect(resolveThemeMode("light", "dark")).toBe("light");
  expect(themeCookie("system")).toMatch(/^theme=system; path=\/; max-age=\d+; SameSite=Lax$/);
});
