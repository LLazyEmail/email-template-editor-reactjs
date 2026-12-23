/**
 * Query keys, one place for all of them so that a mutation invalidates exactly what it changed.
 * Keys that start with the same items are invalidated together (React Query matches prefixes):
 * `templates.lists` covers the list of every workspace, `templates.all` also every detail.
 */
export const queryKeys = {
  /** The signed-in user, or null. */
  me: ["me"] as const,
  /** The user's workspaces. */
  workspaces: ["workspaces"] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  templates: {
    all: ["templates"] as const,
    lists: ["templates", "list"] as const,
    list: (workspaceId: string) => ["templates", "list", workspaceId] as const,
    detail: (templateId: string) => ["templates", "detail", templateId] as const,
  },
  tree: (templateId: string) => ["tree", templateId] as const,
  elements: (templateId: string) => ["elements", templateId] as const,
  sentEmails: {
    lists: ["sent-emails", "list"] as const,
    list: (workspaceId: string) => ["sent-emails", "list", workspaceId] as const,
    detail: (id: string) => ["sent-emails", "detail", id] as const,
  },
};
