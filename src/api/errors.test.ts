import { describe, expect, it } from "vitest";
import { errorMessage, isNotFound } from "./errors";

describe("errorMessage", () => {
  it("prefers the backend's error message", () => {
    const error = Object.assign(new Error("Request failed with status code 404"), {
      response: { data: { error: { code: "NOT_FOUND", message: "Element e1 not found" } } },
    });

    expect(errorMessage(error)).toBe("Element e1 not found");
  });

  it("falls back to the error's own message", () => {
    expect(errorMessage(new Error("Network Error"))).toBe("Network Error");
  });

  it("stringifies anything that is not an Error", () => {
    expect(errorMessage("boom")).toBe("boom");
  });
});

describe("isNotFound", () => {
  it("is true only for a 404 response", () => {
    expect(isNotFound({ response: { status: 404 } })).toBe(true);
    expect(isNotFound({ response: { status: 500 } })).toBe(false);
    expect(isNotFound(new Error("Network Error"))).toBe(false);
    expect(isNotFound(undefined)).toBe(false);
  });
});
