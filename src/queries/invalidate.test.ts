import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidateElements, invalidateTree } from "./invalidate";
import { queryKeys } from "./keys";

const seeded = () => {
  const queryClient = new QueryClient();
  for (const key of [
    queryKeys.templates.list("w1"),
    queryKeys.templates.detail("t1"),
    queryKeys.tree("t1"),
    queryKeys.tree("t2"),
    queryKeys.elements("t1"),
  ]) {
    queryClient.setQueryData(key, []);
  }
  return queryClient;
};

const invalidated = (queryClient: QueryClient) =>
  queryClient
    .getQueryCache()
    .getAll()
    .filter((query) => query.state.isInvalidated)
    .map((query) => query.queryKey);

describe("invalidate", () => {
  it("a tree change reloads that template's tree and the templates list (updatedAt)", async () => {
    const queryClient = seeded();
    await invalidateTree(queryClient, "t1");
    expect(invalidated(queryClient)).toEqual([
      queryKeys.templates.list("w1"),
      queryKeys.tree("t1"),
    ]);
  });

  it("an elements change reloads that template's elements and the templates list", async () => {
    const queryClient = seeded();
    await invalidateElements(queryClient, "t1");
    expect(invalidated(queryClient)).toEqual([
      queryKeys.templates.list("w1"),
      queryKeys.elements("t1"),
    ]);
  });
});
