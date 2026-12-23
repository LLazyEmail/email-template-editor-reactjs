import {
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";
import { isUnauthorized } from "../api/errors";
import { getCurrentUser, login, logout, register } from "../api/main";
import type { Login, Register, User } from "../api/main.types";
import { queryKeys } from "./keys";

/** The signed-in user, or null when nobody is signed in. Any 401 sets it to null (queryClient.ts). */
export const useCurrentUser = () =>
  useQuery({
    queryKey: queryKeys.me,
    queryFn: () =>
      getCurrentUser().catch((error: unknown) => {
        if (isUnauthorized(error)) return null;
        throw error;
      }),
    staleTime: Infinity,
  });

/** Changes who is signed in. Cached data belongs to the previous user, so none of it is kept. */
function setCurrentUser(queryClient: QueryClient, user: User | null) {
  queryClient.setQueryData(queryKeys.me, user);
  queryClient.removeQueries({
    predicate: (query: Query) => query.queryKey[0] !== queryKeys.me[0],
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Login) => login(data),
    onSuccess: (user) => setCurrentUser(queryClient, user),
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: Register) => register(data),
    onSuccess: (user) => setCurrentUser(queryClient, user),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => logout(),
    onSuccess: () => setCurrentUser(queryClient, null),
  });
}
