"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import React, { useState } from "react";
import { createQueryClient } from "../queries/queryClient";

/** One QueryClient per browser tab (and per server request), kept across re-renders. */
const QueryProvider = ({ children }: { children: React.ReactNode }) => {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* Dev only (the package is also empty in production builds). Its built-in spots are
          taken: bottom-left by the sidebar trigger, bottom-right by Next's dev indicator. */}
      {process.env.NODE_ENV === "development" ? (
        <div className="query-devtools-button">
          <ReactQueryDevtools initialIsOpen={false} buttonPosition="relative" />
        </div>
      ) : null}
    </QueryClientProvider>
  );
};

export default QueryProvider;
