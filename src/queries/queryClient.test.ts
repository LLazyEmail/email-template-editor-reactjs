import { describe, expect, it } from "vitest";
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
});
