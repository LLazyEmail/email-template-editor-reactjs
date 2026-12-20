import { notification } from "antd";
import { useEffect, useRef } from "react";
import { errorMessage } from "../../api/errors";

/** Returns a `.catch` handler that shows a failed backend call to the user instead of dropping it. */
export const notifyError = (title: string) => (error: unknown) => {
  notification.error({ title, description: errorMessage(error) });
};

/**
 * Shows a failed query (its `error`) once. A later failure is a new error object and shows again.
 * Pass `null` for errors the page explains itself (e.g. a 404 "not found" state).
 */
export function useErrorNotification(error: unknown, title: string): void {
  const shown = useRef<unknown>(null);
  useEffect(() => {
    // The ref also keeps StrictMode's second effect run from showing the same error twice.
    if (!error || shown.current === error) return;
    shown.current = error;
    notifyError(title)(error);
  }, [error, title]);
}
