import { describe, expect, test } from "bun:test";

describe("provider AI SDK dependency contract", () => {
  test("package.json declares runtime AI SDK dependencies for openai and gemini providers", async () => {
    const packageJson = await Bun.file(
      new URL("../../package.json", import.meta.url),
    ).json() as {
      dependencies?: Record<string, string>;
    };

    expect(packageJson.dependencies?.ai).toBeTruthy();
    expect(packageJson.dependencies?.["@ai-sdk/openai"]).toBeTruthy();
    expect(packageJson.dependencies?.["@ai-sdk/google"]).toBeTruthy();
  });
});
