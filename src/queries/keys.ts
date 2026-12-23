/**
 * Query keys, one place for all of them so that a mutation invalidates exactly what it changed.
 * Keys that start with the same items are invalidated together (React Query matches prefixes):
 * `templates.all` covers the list and every `templates.detail(id)`. Use `exact: true` for the
 * list alone.
 */
export const queryKeys = {
  /** The signed-in user, or null. */
  me: ["me"] as const,
  /** The user's workspaces. */
  workspaces: ["workspaces"] as const,
  members: (workspaceId: string) => ["members", workspaceId] as const,
  templates: {
    /** The templates list; also the prefix of every template's detail. */
    all: ["templates"] as const,
    detail: (templateId: string) => ["templates", templateId] as const,
  },
  tree: (templateId: string) => ["tree", templateId] as const,
  elements: (templateId: string) => ["elements", templateId] as const,
  sentEmails: {
    /** The sent-emails log; also the prefix of every entry's detail. */
    all: ["sent-emails"] as const,
    detail: (id: string) => ["sent-emails", id] as const,
  },
};
