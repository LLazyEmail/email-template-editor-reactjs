import { describe, expect, it } from "vitest";
import { loginPath, registerPath, safeNextPath } from "./nextPath";

describe("safeNextPath", () => {
  it("keeps paths of this app", () => {
    expect(safeNextPath("/templates/t1")).toBe("/templates/t1");
    expect(safeNextPath("/sent?page=2#top")).toBe("/sent?page=2#top");
  });

  it.each([
    undefined,
    null,
    ["/sent", "/workspace"],
    "",
    "sent",
    "/",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "javascript:alert(1)",
    "/login",
    "/register?next=/login",
  ])("replaces %j with the templates list", (next) => {
    expect(safeNextPath(next)).toBe("/templates");
  });
});

describe("loginPath and registerPath", () => {
  it("carry the next page, except for the default one", () => {
    expect(loginPath("/templates")).toBe("/login");
    expect(loginPath("/sent?a=1&b=2")).toBe("/login?next=%2Fsent%3Fa%3D1%26b%3D2");
    expect(registerPath("/sent")).toBe("/register?next=%2Fsent");
  });
});
