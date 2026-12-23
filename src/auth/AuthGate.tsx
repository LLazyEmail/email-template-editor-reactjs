"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { useEffect } from "react";
import type { User } from "../api/main.types";
import { useCurrentUser } from "../queries/auth";
import { LoadFailed, Loading } from "../shell/LoadState";
import { loginPath, safeNextPath } from "./nextPath";

/**
 * Renders its children only for a signed-in user, everyone else goes to the sign-in page. This is
 * for convenience: what keeps the data private is the backend, which refuses every request.
 */
const AuthGate = ({ children }: { children: (user: User) => React.ReactNode }) => {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, error, refetch } = useCurrentUser();

  useEffect(() => {
    if (user === null) router.replace(loginPath(safeNextPath(pathname)));
  }, [user, pathname, router]);

  if (user) return children(user);
  if (error) return <LoadFailed error={error} onRetry={() => void refetch()} />;
  return <Loading />;
};

export default AuthGate;
