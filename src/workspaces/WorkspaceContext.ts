"use client";

import { createContext, useContext } from "react";
import type { Workspace } from "../api/main.types";

export interface WorkspaceContextValue {
  /** The workspace whose templates and sent emails the pages show. */
  current: Workspace;
  workspaces: Workspace[];
  /** Makes another of the user's workspaces the current one. Never changes, so it is safe in effects. */
  select: (workspaceId: string) => void;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useCurrentWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useCurrentWorkspace() needs a <WorkspaceProvider> above");
  return value;
}
