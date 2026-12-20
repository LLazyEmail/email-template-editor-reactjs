import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addTreeNode, deleteTreeNode, getTree, saveTree, updateTreeNode } from "../api/main";
import type { AddTreeNode, DeleteTreeNode, SaveTree, UpdateTreeNode } from "../api/main.types";
import { invalidateTree } from "./invalidate";
import { queryKeys } from "./keys";

export const useTree = (templateId: string) =>
  useQuery({ queryKey: queryKeys.tree(templateId), queryFn: () => getTree(templateId) });

/** Every tree mutation reloads the tree (and marks the templates list stale) when it succeeds. */
function useTreeMutation<T>(templateId: string, mutationFn: (data: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => invalidateTree(queryClient, templateId),
  });
}

export const useSaveTree = (templateId: string) =>
  useTreeMutation(templateId, (data: SaveTree) => saveTree(templateId, data));

export const useAddTreeNode = (templateId: string) =>
  useTreeMutation(templateId, (data: AddTreeNode) => addTreeNode(templateId, data));

export const useUpdateTreeNode = (templateId: string) =>
  useTreeMutation(templateId, (data: UpdateTreeNode) => updateTreeNode(templateId, data));

export const useDeleteTreeNode = (templateId: string) =>
  useTreeMutation(templateId, (data: DeleteTreeNode) => deleteTreeNode(templateId, data));
