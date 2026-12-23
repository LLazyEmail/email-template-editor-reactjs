import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import React from "react";
import { vi } from "vitest";
import type { Workspace } from "@/api/main.types";
import { WorkspaceContext } from "@/workspaces/WorkspaceContext";

export const TEST_WORKSPACE: Workspace = {
  id: "w1",
  name: "Kitchen",
  role: "admin",
  createdAt: "2026-11-01T09:00:00.000Z",
};

interface Options extends RenderOptions {
  /** The current workspace; the test's user is its admin by default. */
  workspace?: Workspace;
}

/**
 * `render` inside a fresh QueryClient, so no cached data leaks between tests, and inside a
 * workspace. Failed queries are not retried: a mocked rejection shows up at once. Returns the
 * client too, e.g. to check what a mutation invalidated, and the workspace context's `select`.
 * A `wrapper` (such as StrictMode) goes inside the providers.
 */
export function renderWithQueryClient(ui: React.ReactElement, options: Options = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { wrapper: Inner = React.Fragment, workspace = TEST_WORKSPACE, ...rest } = options;
  const selectWorkspace = vi.fn();
  const context = { current: workspace, workspaces: [workspace], select: selectWorkspace };
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <WorkspaceContext value={context}>
        <Inner>{children}</Inner>
      </WorkspaceContext>
    </QueryClientProvider>
  );
  return { queryClient, selectWorkspace, ...render(ui, { wrapper: Wrapper, ...rest }) };
}
