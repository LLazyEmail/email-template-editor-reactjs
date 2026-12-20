import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addElement, deleteElement, getAllElements, updateElement } from "../api/main";
import type { AddElement, DeleteElement, UpdateElement } from "../api/main.types";
import { invalidateElements } from "./invalidate";
import { queryKeys } from "./keys";

/** The template's element library; the Elements panel and the tree's element picker share it. */
export const useElements = (templateId: string) =>
  useQuery({ queryKey: queryKeys.elements(templateId), queryFn: () => getAllElements(templateId) });

/** Every element mutation reloads the library (and marks the templates list stale) when it succeeds. */
function useElementMutation<T>(templateId: string, mutationFn: (data: T) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => invalidateElements(queryClient, templateId),
  });
}

export const useAddElement = (templateId: string) =>
  useElementMutation(templateId, (data: AddElement) => addElement(templateId, data));

export const useUpdateElement = (templateId: string) =>
  useElementMutation(templateId, (data: UpdateElement) => updateElement(templateId, data));

export const useDeleteElement = (templateId: string) =>
  useElementMutation(templateId, (data: DeleteElement) => deleteElement(templateId, data));
