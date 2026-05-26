import { describe, expect, test } from "bun:test";

process.env.ANTHROPIC_API_KEY = "test-key";

const { getPrompt } = await import("../prompt");

describe("AgentTool prompt guidance", () => {
  test("steers ordinary exploration away from team parameters", async () => {
    const prompt = await getPrompt([], false);

    expect(prompt).toContain("Do not default to name, team_name, or mode");
    expect(prompt).toContain("subagent_type=Explore");
    expect(prompt).toContain("direct tools");
  });
});
