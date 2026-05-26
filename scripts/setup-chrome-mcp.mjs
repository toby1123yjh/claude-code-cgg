#!/usr/bin/env node

/**
 * Unified Chrome MCP setup script.
 *
 * Usage:
 *   node scripts/setup-chrome-mcp.mjs           # Run full setup (fix-permissions -> register -> doctor)
 *   node scripts/setup-chrome-mcp.mjs doctor    # Run a single sub-command
 */

import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

export const CHROME_MCP_INSTALL_HINT =
  "Install the optional Chrome bridge first: npm install -g mcp-chrome-bridge";

export function resolveChromeBridgeCliPath(
  resolveSpecifier = (specifier) => require.resolve(specifier),
) {
  try {
    return {
      ok: true,
      cliPath: resolveSpecifier("mcp-chrome-bridge/dist/cli.js"),
    };
  } catch (error) {
    const details =
      error instanceof Error && error.message ? `\n${error.message}` : "";
    return {
      ok: false,
      message:
        `Chrome MCP setup is unavailable because the optional dependency ` +
        `"mcp-chrome-bridge" is not installed.${details}\n${CHROME_MCP_INSTALL_HINT}`,
    };
  }
}

export function createChromeMcpSetupRunner({
  resolveCliPath = () => resolveChromeBridgeCliPath(),
  exec = execFileSync,
  log = console.log,
} = {}) {
  return function runChromeMcpSetup(userArgs = process.argv.slice(2)) {
    const resolved = resolveCliPath();
    if (!resolved.ok) {
      throw new Error(resolved.message);
    }

    if (userArgs.length > 0) {
      exec("node", [resolved.cliPath, ...userArgs], { stdio: "inherit" });
      return;
    }

    const steps = [
      ["fix-permissions"],
      ["register", "--browser", "chrome"],
      ["doctor"],
    ];

    for (let i = 0; i < steps.length; i++) {
      const args = steps[i];
      const isLast = i === steps.length - 1;
      if (isLast) log(`\n[${i + 1}/${steps.length}] ${args.join(" ")}`);
      exec("node", [resolved.cliPath, ...args], {
        stdio: isLast ? "inherit" : "pipe",
      });
    }

    log("\nChrome MCP setup complete!");
  };
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const runChromeMcpSetup = createChromeMcpSetupRunner();

  try {
    runChromeMcpSetup(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }
}
