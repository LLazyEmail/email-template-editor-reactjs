import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isNotFound, isUnauthorized } from "../api/errors";
import { queryKeys } from "./keys";

/** The backend answered 4xx: asking again gives the same answer. */
const isClientError = (error: unknown) => {
  const status = (error as { response?: { status?: unknown } })?.response?.status;
  return typeof status === "number" && status >= 400 && status < 500;
};

/** Network errors and 5xx get one more try; 4xx (e.g. 404 for a deleted template) none. */
export const shouldRetry = (failureCount: number, error: unknown) =>
  !isClientError(error) && failureCount < 1;

/** The parts of a workspace that are loaded by its id; a 404 means the user is no longer in it. */
const isWorkspaceQuery = ([first, second]: readonly unknown[]) =>
  first === "members" || second === "list";

export function createQueryClient(): QueryClient {
  /** The session ended (expired, or signed out elsewhere): the app then shows the sign-in page. */
  const onUnauthorized = (error: unknown) => {
    if (isUnauthorized(error)) queryClient.setQueryData(queryKeys.me, null);
  };

  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        onUnauthorized(error);
        if (isNotFound(error) && isWorkspaceQuery(query.queryKey)) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.workspaces });
        }
      },
    }),
    mutationCache: new MutationCache({ onError: onUnauthorized }),
    defaultOptions: {
      queries: {
        retry: shouldRetry,
        // The editor must not reload data under the user when they come back to the tab.
        refetchOnWindowFocus: false,
      },
    },
  });
  return queryClient;
}
