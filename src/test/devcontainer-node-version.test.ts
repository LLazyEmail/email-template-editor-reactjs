import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");

function read(file: string): string {
  return readFileSync(resolve(root, file), "utf8");
}

describe("Dev Container Node version", () => {
  const devcontainer = JSON.parse(read(".devcontainer/devcontainer.json")) as { image: string };
  const pkg = JSON.parse(read("package.json")) as { engines: { node: string } };
  const devcontainerMajor = devcontainer.image.match(/:(\d+)(?:[.-]|$)/)?.[1];

  it("matches .nvmrc", () => {
    const nvmMajor = read(".nvmrc").trim().replace(/^v/, "").split(".")[0];
    expect(devcontainerMajor).toBeDefined();
    expect(devcontainerMajor).toBe(nvmMajor);
  });

  it("matches the minimum version in package.json engines.node", () => {
    const enginesMajor = pkg.engines.node.match(/^>=\s*v?(\d+)/)?.[1];
    expect(enginesMajor).toBeDefined();
    expect(devcontainerMajor).toBe(enginesMajor);
  });
});
