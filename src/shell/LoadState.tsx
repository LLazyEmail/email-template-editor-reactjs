"use client";

import { Button, Flex, Result, Spin } from "antd";
import React from "react";
import { errorMessage } from "../api/errors";

/** What the app shows while it loads something it cannot do without. */
export const Loading = () => (
  <Flex justify="center" className="app-loading" role="status" aria-label="Loading">
    <Spin size="large" />
  </Flex>
);

interface LoadFailedProps {
  error: unknown;
  onRetry: () => void;
}

/** …and when that failed, e.g. because the backend is not running. */
export const LoadFailed = ({ error, onRetry }: LoadFailedProps) => (
  <Result
    status="warning"
    title="Could not reach the server"
    subTitle={errorMessage(error)}
    extra={<Button onClick={onRetry}>Try again</Button>}
  />
);
