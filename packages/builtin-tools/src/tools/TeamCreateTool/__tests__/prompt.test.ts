import { describe, expect, test } from "bun:test";
import { getPrompt } from "../prompt";

describe("TeamCreateTool prompt", () => {
  test("does not tell the model to prefer teams when in doubt", () => {
    const prompt = getPrompt();

    expect(prompt).not.toContain("prefer spawning a team");
    expect(prompt).toContain("Do not use this tool for ordinary exploration");
    expect(prompt).toContain("explicitly asks to use a team, swarm, or group of agents");
  });
});
