import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createTemplate,
  deleteTemplate,
  generate,
  getTemplate,
  listTemplates,
  renameTemplate,
} from "../api/main";
import { queryKeys } from "./keys";

export const useTemplates = (workspaceId: string) =>
  useQuery({
    queryKey: queryKeys.templates.list(workspaceId),
    queryFn: () => listTemplates(workspaceId),
  });

export const useTemplate = (templateId: string) =>
  useQuery({
    queryKey: queryKeys.templates.detail(templateId),
    queryFn: () => getTemplate(templateId),
  });

export function useCreateTemplate(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => createTemplate(workspaceId, { name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.templates.list(workspaceId) });
    },
  });
}

export function useRenameTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ templateId, name }: { templateId: string; name: string }) =>
      renameTemplate(templateId, { name }),
    // The list and the template's detail (the editor heading) both show the name.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.templates.all }),
  });
}

export function useDeleteTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (templateId: string) => deleteTemplate(templateId),
    onSuccess: (_, templateId) => {
      // Nothing of the deleted template is worth keeping in the cache.
      for (const queryKey of [
        queryKeys.templates.detail(templateId),
        queryKeys.tree(templateId),
        queryKeys.elements(templateId),
      ]) {
        queryClient.removeQueries({ queryKey });
      }
      return queryClient.invalidateQueries({ queryKey: queryKeys.templates.lists });
    },
  });
}

/** Resolves to the link of the generated HTML. Changes nothing that is cached. */
export const useGenerate = (templateId: string) =>
  useMutation({ mutationFn: () => generate(templateId) });
