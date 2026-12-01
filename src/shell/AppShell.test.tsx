import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePathname } from "next/navigation";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import AppShell, { navKey } from "./AppShell";
import {
  parseColorSchemeHint,
  parseThemePreference,
  resolveThemeMode,
  themeCookie,
} from "./themeMode";

vi.mock("next/navigation", () => ({ usePathname: vi.fn(() => "/templates") }));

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
  mockSystemScheme(false);
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  document.cookie = "theme=; path=/; max-age=0";
  document.documentElement.style.colorScheme = "";
});

const renderShell = (preference: "system" | "light" | "dark", systemMode: "light" | "dark") =>
  render(
    <AppShell initialPreference={preference} initialSystemMode={systemMode}>
      page
    </AppShell>,
  );

const colorScheme = () => document.documentElement.style.colorScheme;

test("links the templates list and the sent emails", () => {
  renderShell("system", "light");

  const nav = screen.getByRole("navigation", { name: "Main navigation" });
  expect(within(nav).getByRole("link", { name: "Templates" })).toHaveAttribute(
    "href",
    "/templates",
  );
  expect(within(nav).getByRole("link", { name: "Sent emails" })).toHaveAttribute("href", "/sent");
  expect(screen.getByText("page")).toBeInTheDocument();
});

test("highlights the section of the current page", () => {
  vi.mocked(usePathname).mockReturnValue("/templates/t1");
  const { unmount } = renderShell("system", "light");
  expect(screen.getByRole("menuitem", { name: /Templates/ })).toHaveClass("ant-menu-item-selected");
  expect(screen.getByRole("menuitem", { name: /Sent emails/ })).not.toHaveClass(
    "ant-menu-item-selected",
  );
  unmount();

  vi.mocked(usePathname).mockReturnValue("/sent");
  renderShell("system", "light");
  expect(screen.getByRole("menuitem", { name: /Sent emails/ })).toHaveClass(
    "ant-menu-item-selected",
  );
});

test("navKey maps a path to its menu item", () => {
  expect(navKey("/templates")).toBe("templates");
  expect(navKey("/templates/abc")).toBe("templates");
  expect(navKey("/sent")).toBe("sent");
  expect(navKey("/sentinel")).toBeUndefined();
  expect(navKey("/")).toBeUndefined();
  expect(navKey(null)).toBeUndefined();
});

test("a saved choice wins over the OS", () => {
  mockSystemScheme(true);
  renderShell("light", "dark");
  expect(screen.getByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
  expect(colorScheme()).toBe("light");
});

test("system follows the OS, including later changes", () => {
  const os = mockSystemScheme(true);
  // The server saw no hint (light); the browser corrects it after hydration.
  renderShell("system", "light");
  expect(screen.getByRole("button", { name: "Theme: System" })).toBeInTheDocument();
  expect(colorScheme()).toBe("dark");

  os.setDark(false);
  expect(colorScheme()).toBe("light");
});

test("picking a theme in the header menu applies it and remembers it in a cookie", async () => {
  const user = userEvent.setup();
  renderShell("system", "light");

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

test("the app header holds only the theme button", () => {
  renderShell("system", "light");
  const header = screen.getByRole("banner");
  expect(header).toContainElement(screen.getByRole("button", { name: "Theme: System" }));
  expect(within(header).getAllByRole("button")).toHaveLength(1);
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
