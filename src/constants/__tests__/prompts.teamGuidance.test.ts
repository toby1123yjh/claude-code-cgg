import { describe, expect, test } from "bun:test";

process.env.ANTHROPIC_API_KEY = "test-key";
(globalThis as any).MACRO = {
  ISSUES_EXPLAINER: "",
  VERSION: "test",
};

const { setIsInteractive } = await import("../../bootstrap/state");
const { getSystemPrompt } = await import("../prompts");

describe("system prompt team guidance", () => {
  test("keeps ordinary exploration on direct tools or Explore before teams", async () => {
    setIsInteractive(true);
    const prompt = await getSystemPrompt(
      [{ name: "Agent" }, { name: "Glob" }, { name: "Grep" }] as any,
      "claude-sonnet-4-6",
    );
    const text = prompt.join("\n\n");

    expect(text).toContain("Do not jump to team workflows for ordinary exploration");
  });
});
