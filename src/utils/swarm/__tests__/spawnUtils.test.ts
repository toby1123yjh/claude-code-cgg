import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { buildInheritedEnvVars } from "../spawnUtils.js";

describe("buildInheritedEnvVars", () => {
  const envKeys = [
    "CLAUDE_CODE_PROVIDER_OVERRIDE",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
  ] as const;
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of envKeys) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of envKeys) {
      if (originalEnv[key] !== undefined) {
        process.env[key] = originalEnv[key];
      } else {
        delete process.env[key];
      }
    }
  });

  test("includes explicit provider override in the spawned env", () => {
    const envStr = buildInheritedEnvVars({ providerOverride: "openai" });

    expect(envStr).toContain("CLAUDE_CODE_PROVIDER_OVERRIDE=openai");
  });

  test("forwards provider credential env vars", () => {
    process.env.OPENAI_API_KEY = "openai-key";
    process.env.GEMINI_API_KEY = "gemini-key";

    const envStr = buildInheritedEnvVars();

    expect(envStr).toContain("OPENAI_API_KEY=");
    expect(envStr).toContain("GEMINI_API_KEY=");
  });
});
