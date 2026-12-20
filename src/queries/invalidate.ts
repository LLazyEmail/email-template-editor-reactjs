import type { QueryClient } from "@tanstack/react-query";
import { queryKeys } from "./keys";

/**
 * A change to a template's tree or elements also moves its `updatedAt`, which the templates list
 * shows. The returned promise waits only for the tree or elements to reload (when they are shown).
 */
export function invalidateTree(queryClient: QueryClient, templateId: string): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: queryKeys.templates.all, exact: true });
  return queryClient.invalidateQueries({ queryKey: queryKeys.tree(templateId) });
}

export function invalidateElements(queryClient: QueryClient, templateId: string): Promise<void> {
  void queryClient.invalidateQueries({ queryKey: queryKeys.templates.all, exact: true });
  return queryClient.invalidateQueries({ queryKey: queryKeys.elements(templateId) });
}
