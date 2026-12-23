"use client";

import { SendOutlined, TableOutlined, TeamOutlined } from "@ant-design/icons";
import { ConfigProvider, Layout, Menu, theme } from "antd";
import type { MenuProps, ThemeConfig } from "antd";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import AuthGate from "../auth/AuthGate";
import { isAuthPath } from "../auth/nextPath";
import WorkspaceProvider from "../workspaces/WorkspaceProvider";
import WorkspaceSwitcher from "../workspaces/WorkspaceSwitcher";
import QueryProvider from "./QueryProvider";
import ThemeToggle from "./ThemeToggle";
import UserMenu from "./UserMenu";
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
  {
    key: "workspace",
    icon: <TeamOutlined />,
    label: <Link href="/workspace">Workspace</Link>,
  },
];

const isUnder = (pathname: string, section: string) =>
  pathname === section || pathname.startsWith(`${section}/`);

/** The menu item of the section the page belongs to: the editor (/templates/[id]) is under Templates. */
export function navKey(pathname: string | null): string | undefined {
  if (!pathname) return undefined;
  if (isUnder(pathname, "/templates")) return "templates";
  if (isUnder(pathname, "/sent")) return "sent";
  if (isUnder(pathname, "/workspace")) return "workspace";
  return undefined;
}

/**
 * App frame: sidebar navigation, a header with the workspace, theme and user menus, and the theme
 * and the data cache (React Query) for everything inside. Pages render only for a signed-in user
 * with a workspace; the sign-in and sign-up pages get a plain frame.
 */
const AppShell = ({ initialPreference, initialSystemMode, children }: AppShellProps) => {
  const [preference, setPreference] = useState<ThemePreference>(initialPreference);
  const [systemMode, setSystemMode] = useState<ThemeMode>(initialSystemMode);
  const mode = resolveThemeMode(preference, systemMode);
  const pathname = usePathname();
  const selectedKey = navKey(pathname);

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

  const themeToggle = <ThemeToggle preference={preference} onChange={onPreferenceChange} />;

  return (
    <QueryProvider>
      <ConfigProvider theme={themeConfig(mode)}>
        {isAuthPath(pathname) ? (
          <Layout className="app-shell">
            <Layout.Header className="app-header">{themeToggle}</Layout.Header>
            <div className="app-content">{children}</div>
          </Layout>
        ) : (
          <AuthGate>
            {(user) => (
              // `key`: another user starts from scratch, with their own workspaces.
              <WorkspaceProvider key={user.id}>
                <Layout className="app-shell">
                  {/* "light" sider and menu use the container colors, which the dark algorithm darkens. */}
                  <Layout.Sider
                    className="app-sider"
                    theme="light"
                    width={240}
                    breakpoint="lg"
                    collapsible
                  >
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
                      <WorkspaceSwitcher />
                      {themeToggle}
                      <UserMenu user={user} />
                    </Layout.Header>
                    {/* A div, not Layout.Content: that renders <main>, and the page has its own landmarks. */}
                    <div className="app-content">{children}</div>
                  </Layout>
                </Layout>
              </WorkspaceProvider>
            )}
          </AuthGate>
        )}
      </ConfigProvider>
    </QueryProvider>
  );
};

export default AppShell;
