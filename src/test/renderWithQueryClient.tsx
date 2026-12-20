import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderOptions } from "@testing-library/react";
import React from "react";

/**
 * `render` inside a fresh QueryClient, so no cached data leaks between tests. Failed queries are
 * not retried: a mocked rejection shows up at once. Returns the client too, e.g. to check what a
 * mutation invalidated. A `wrapper` (such as StrictMode) goes inside the provider.
 */
export function renderWithQueryClient(ui: React.ReactElement, options: RenderOptions = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { wrapper: Inner = React.Fragment, ...rest } = options;
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <Inner>{children}</Inner>
    </QueryClientProvider>
  );
  return { queryClient, ...render(ui, { wrapper: Wrapper, ...rest }) };
}
