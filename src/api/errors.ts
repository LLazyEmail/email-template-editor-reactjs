/** Pulls the backend's `{ error: { message } }` out of an axios error, else the plain message. */
export function errorMessage(error: unknown): string {
  const apiMessage = (error as { response?: { data?: { error?: { message?: unknown } } } })
    ?.response?.data?.error?.message;
  if (typeof apiMessage === "string") return apiMessage;
  return error instanceof Error ? error.message : String(error);
}

/** True when the backend answered 404, e.g. for a template that does not exist (any more). */
export function isNotFound(error: unknown): boolean {
  return (error as { response?: { status?: unknown } })?.response?.status === 404;
}
