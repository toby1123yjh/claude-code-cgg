import { describe, expect, test } from "bun:test";
import {
  CHROME_MCP_INSTALL_HINT,
  createChromeMcpSetupRunner,
  resolveChromeBridgeCliPath,
} from "../setup-chrome-mcp.mjs";

describe("setup-chrome-mcp", () => {
  test("returns a missing-bridge result when the optional dependency is absent", () => {
    const result = resolveChromeBridgeCliPath(() => {
      throw new Error("Cannot find module");
    });

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected missing bridge result");
    }
    expect(result.message).toContain(CHROME_MCP_INSTALL_HINT);
  });

  test("returns the resolved bridge CLI path when the package is installed", () => {
    const result = resolveChromeBridgeCliPath(
      () => "C:/fake/node_modules/mcp-chrome-bridge/dist/cli.js",
    );

    expect(result).toEqual({
      ok: true,
      cliPath: "C:/fake/node_modules/mcp-chrome-bridge/dist/cli.js",
    });
  });

  test("explicit setup invocation surfaces a useful missing dependency error", () => {
    const run = createChromeMcpSetupRunner({
      resolveCliPath: () => ({
        ok: false,
        message: `missing bridge\n${CHROME_MCP_INSTALL_HINT}`,
      }),
    });

    expect(() => run(["doctor"])).toThrow(CHROME_MCP_INSTALL_HINT);
  });
});
