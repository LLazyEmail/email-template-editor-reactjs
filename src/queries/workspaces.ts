import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addMember,
  createWorkspace,
  deleteWorkspace,
  listMembers,
  listWorkspaces,
  removeMember,
  renameWorkspace,
} from "../api/main";
import type { Workspace } from "../api/main.types";
import { queryKeys } from "./keys";

export const useWorkspaces = () =>
  useQuery({
    queryKey: queryKeys.workspaces,
    queryFn: listWorkspaces,
    // Someone else may have added or removed the user meanwhile. Unlike the editor's data,
    // reloading this list changes nothing the user is typing.
    refetchOnWindowFocus: true,
  });

export const useMembers = (workspaceId: string) =>
  useQuery({
    queryKey: queryKeys.members(workspaceId),
    queryFn: () => listMembers(workspaceId),
  });

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createWorkspace({ name }),
    onSuccess: (created) => {
      // In the cache at once, so that the caller can switch to it.
      queryClient.setQueryData<Workspace[]>(queryKeys.workspaces, (list = []) => [
        ...list,
        created,
      ]);
    },
  });
}

export function useRenameWorkspace(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => renameWorkspace(workspaceId, { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.workspaces }),
  });
}

/** The workspace disappears for this user: deleted, or left. */
function useWorkspaceGone(workspaceId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.setQueryData<Workspace[]>(queryKeys.workspaces, (list) =>
      list?.filter(({ id }) => id !== workspaceId),
    );
  };
}

export function useDeleteWorkspace(workspaceId: string) {
  const onSuccess = useWorkspaceGone(workspaceId);
  return useMutation({ mutationFn: () => deleteWorkspace(workspaceId), onSuccess });
}

export function useLeaveWorkspace(workspaceId: string) {
  const onSuccess = useWorkspaceGone(workspaceId);
  return useMutation({
    mutationFn: (ownUserId: string) => removeMember(workspaceId, ownUserId),
    onSuccess,
  });
}

export function useAddMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => addMember(workspaceId, { email }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.members(workspaceId) }),
  });
}

export function useRemoveMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => removeMember(workspaceId, userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.members(workspaceId) }),
  });
}
