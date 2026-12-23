"use client";

import React, { useCallback, useMemo, useState } from "react";
import { useWorkspaces } from "../queries/workspaces";
import { LoadFailed, Loading } from "../shell/LoadState";
import FirstWorkspace from "./FirstWorkspace";
import { WorkspaceContext } from "./WorkspaceContext";

const STORAGE_KEY = "llazyemail.workspace";

function readSelected(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; the first workspace is then the current one after a reload.
    return null;
  }
}

function rememberSelected(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // See readSelected.
  }
}

/**
 * Loads the user's workspaces and keeps track of the current one, remembered in this browser.
 * The selection is only a wish: if the user is not (or no longer) in it, the first one counts.
 */
const WorkspaceProvider = ({ children }: { children: React.ReactNode }) => {
  const { data: workspaces, error, refetch } = useWorkspaces();
  const [selectedId, setSelectedId] = useState(readSelected);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    rememberSelected(id);
  }, []);

  const current = workspaces?.find(({ id }) => id === selectedId) ?? workspaces?.[0];
  const value = useMemo(
    () => (workspaces && current ? { workspaces, current, select } : null),
    [workspaces, current, select],
  );

  if (value) return <WorkspaceContext value={value}>{children}</WorkspaceContext>;
  if (workspaces) return <FirstWorkspace onCreated={select} />;
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />;
  return <Loading />;
};

export default WorkspaceProvider;
