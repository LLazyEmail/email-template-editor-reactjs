import { describe, expect, it } from "vitest";
import { queryKeys } from "./keys";
import { createQueryClient, shouldRetry } from "./queryClient";

const httpError = (status: number) => ({ response: { status } });

describe("shouldRetry", () => {
  it("tries a network error or a 5xx once more", () => {
    expect(shouldRetry(0, new Error("Network Error"))).toBe(true);
    expect(shouldRetry(0, httpError(503))).toBe(true);
    expect(shouldRetry(1, httpError(503))).toBe(false);
  });

  it("does not retry a 4xx: the answer would be the same", () => {
    expect(shouldRetry(0, httpError(404))).toBe(false);
    expect(shouldRetry(0, httpError(422))).toBe(false);
  });
});

describe("createQueryClient", () => {
  it("does not reload data when the window gets focus again", () => {
    const { queries } = createQueryClient().getDefaultOptions();
    expect(queries?.refetchOnWindowFocus).toBe(false);
    expect(queries?.retry).toBe(shouldRetry);
  });

  it("signs the user out when any query or mutation is answered with 401", async () => {
    const queryClient = createQueryClient();
    const signedOut = () => queryClient.getQueryData(queryKeys.me) === null;
    const fail = () => Promise.reject(httpError(401));

    queryClient.setQueryData(queryKeys.me, { id: "u1" });
    await queryClient.fetchQuery({ queryKey: queryKeys.tree("t1"), queryFn: fail }).catch(() => {});
    expect(signedOut()).toBe(true);

    queryClient.setQueryData(queryKeys.me, { id: "u1" });
    await queryClient
      .getMutationCache()
      .build(queryClient, { mutationFn: fail })
      .execute(undefined)
      .catch(() => {});
    expect(signedOut()).toBe(true);
  });

  it("reloads the workspaces when one of them is gone, but not for a missing template", async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(queryKeys.workspaces, []);
    const load = (queryKey: readonly unknown[]) =>
      queryClient
        .fetchQuery({ queryKey, queryFn: () => Promise.reject(httpError(404)) })
        .catch(() => {});
    const stale = () => queryClient.getQueryState(queryKeys.workspaces)?.isInvalidated;

    await load(queryKeys.templates.detail("t1"));
    expect(stale()).toBe(false);
    await load(queryKeys.templates.list("w1"));
    expect(stale()).toBe(true);
  });
});
