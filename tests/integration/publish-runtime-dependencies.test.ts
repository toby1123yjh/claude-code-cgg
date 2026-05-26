import { describe, expect, test } from "bun:test";
import { readFileSync } from "fs";
import { join } from "path";

function readRootPackageJson(): {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
} {
  const packageJsonPath = join(import.meta.dir, "..", "..", "package.json");
  return JSON.parse(readFileSync(packageJsonPath, "utf8"));
}

describe("published package: runtime dependency manifest", () => {
  test("declares external Node runtime packages used by the CLI bundle", () => {
    const packageJson = readRootPackageJson();
    const dependencies = packageJson.dependencies ?? {};
    const optionalDependencies = packageJson.optionalDependencies ?? {};

    expect(dependencies.ws).toBeDefined();
    expect(dependencies.undici).toBeDefined();
    expect(dependencies["node-fetch"]).toBeDefined();
    expect(dependencies.ajv).toBeDefined();
    expect(dependencies["ajv-formats"]).toBeDefined();
    expect(dependencies["mcp-chrome-bridge"]).toBeUndefined();
    expect(optionalDependencies["mcp-chrome-bridge"]).toBeDefined();
  });

  test("declares the minimum supported Node.js version for the published CLI", () => {
    const packageJson = readRootPackageJson() as {
      engines?: Record<string, string>;
    };

    expect(packageJson.engines?.node).toBe(">=20.5.0");
  });

  test("does not run Chrome MCP setup during default postinstall", () => {
    const packageJson = readRootPackageJson();

    expect(packageJson.scripts?.postinstall).toBe("node scripts/postinstall.cjs");
  });
});
