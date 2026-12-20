"use client";

import { SendOutlined, TableOutlined } from "@ant-design/icons";
import { ConfigProvider, Layout, Menu, theme } from "antd";
import type { MenuProps, ThemeConfig } from "antd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import QueryProvider from "./QueryProvider";
import ThemeToggle from "./ThemeToggle";
import { type ThemeMode, type ThemePreference, resolveThemeMode, themeCookie } from "./themeMode";
import "./AppShell.css";

interface AppShellProps {
  /** The saved choice (cookie); "system" follows the OS. */
  initialPreference: ThemePreference;
  /** The OS scheme as the server saw it (client hint), light when unknown. */
  initialSystemMode: ThemeMode;
  children: React.ReactNode;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

const themeConfig = (mode: ThemeMode): ThemeConfig => ({
  algorithm: mode === "dark" ? theme.darkAlgorithm : theme.defaultAlgorithm,
});

const menuItems: MenuProps["items"] = [
  {
    key: "templates",
    icon: <TableOutlined />,
    label: <Link href="/templates">Templates</Link>,
  },
  {
    key: "sent",
    icon: <SendOutlined />,
    label: <Link href="/sent">Sent emails</Link>,
  },
];

const isUnder = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

/** The menu item of the section the page belongs to: the editor (/templates/[id]) is under Templates. */
export function navKey(pathname: string | null): string | undefined {
  if (!pathname) return undefined;
  if (isUnder(pathname, "/templates")) return "templates";
  if (isUnder(pathname, "/sent")) return "sent";
  return undefined;
}

/**
 * App frame: sidebar navigation, a header with the theme menu, and the theme and the data cache
 * (React Query) for everything inside.
 */
const AppShell = ({ initialPreference, initialSystemMode, children }: AppShellProps) => {
  const [preference, setPreference] = useState<ThemePreference>(initialPreference);
  const [systemMode, setSystemMode] = useState<ThemeMode>(initialSystemMode);
  const mode = resolveThemeMode(preference, systemMode);
  const selectedKey = navKey(usePathname());

  // Browsers without the client hint render "system" as light first; this corrects it after
  // hydration and follows later OS changes.
  useEffect(() => {
    const query = window.matchMedia(DARK_QUERY);
    const sync = () => setSystemMode(query.matches ? "dark" : "light");
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    document.documentElement.style.colorScheme = mode;
    // Static notification.* calls render outside this tree; give them the same theme.
    ConfigProvider.config({
      holderRender: (node) => <ConfigProvider theme={themeConfig(mode)}>{node}</ConfigProvider>,
    });
  }, [mode]);

  const onPreferenceChange = (next: ThemePreference) => {
    setPreference(next);
    document.cookie = themeCookie(next);
  };

  return (
    <QueryProvider>
      <ConfigProvider theme={themeConfig(mode)}>
        <Layout className="app-shell">
          {/* "light" sider and menu use the container colors, which the dark algorithm darkens. */}
          <Layout.Sider className="app-sider" theme="light" width={240} breakpoint="lg" collapsible>
            {/* Collapses to icons below the lg breakpoint; the trigger at the bottom toggles it. */}
            <nav className="app-nav" aria-label="Main navigation">
              <Menu
                mode="inline"
                selectedKeys={selectedKey ? [selectedKey] : []}
                items={menuItems}
              />
            </nav>
          </Layout.Sider>
          <Layout className="app-body">
            <Layout.Header className="app-header">
              <ThemeToggle preference={preference} onChange={onPreferenceChange} />
            </Layout.Header>
            {/* A div, not Layout.Content: that renders <main>, and the page has its own landmarks. */}
            <div className="app-content">{children}</div>
          </Layout>
        </Layout>
      </ConfigProvider>
    </QueryProvider>
  );
};

export default AppShell;
