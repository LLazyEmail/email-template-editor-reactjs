import { QueryClient } from "@tanstack/react-query";

/** The backend answered 4xx: asking again gives the same answer. */
const isClientError = (error: unknown) => {
  const status = (error as { response?: { status?: unknown } })?.response?.status;
  return typeof status === "number" && status >= 400 && status < 500;
};

/** Network errors and 5xx get one more try; 4xx (e.g. 404 for a deleted template) none. */
export const shouldRetry = (failureCount: number, error: unknown) =>
  !isClientError(error) && failureCount < 1;

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // The editor must not reload data under the user when they come back to the tab.
        refetchOnWindowFocus: false,
      },
    },
  });
}
