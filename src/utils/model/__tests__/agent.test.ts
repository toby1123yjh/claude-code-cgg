import { afterEach, beforeEach, describe, expect, mock, test } from "bun:test";
import { runWithAgentContext } from "../../agentContext.js";

mock.module("../../auth.js", () => ({
  getSubscriptionType: () => null,
  isClaudeAISubscriber: () => false,
  isMaxSubscriber: () => false,
  isProSubscriber: () => false,
  isTeamPremiumSubscriber: () => false,
}));

const { getAgentModel } = await import("../agent.js");

describe("getAgentModel with provider overrides", () => {
  const originalEnv: Record<string, string | undefined> = {};
  const envKeys = [
    "OPENAI_DEFAULT_SONNET_MODEL",
    "CLAUDE_CODE_PROVIDER_OVERRIDE",
  ] as const;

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

  test("keeps the parent model when the provider does not change", () => {
    const model = runWithAgentContext(
      {
        agentId: "agent-same-provider",
        agentType: "subagent",
        provider: "firstParty",
        parentProvider: "firstParty",
      },
      () =>
        getAgentModel(
          undefined,
          "claude-sonnet-4-6-20260210",
          undefined,
          "default",
        ),
    );

    expect(model).toBe("claude-sonnet-4-6-20260210");
  });

  test("falls back to the target provider default model when provider changes", () => {
    process.env.OPENAI_DEFAULT_SONNET_MODEL = "gpt-5-mini";

    const model = runWithAgentContext(
      {
        agentId: "agent-switch-provider",
        agentType: "subagent",
        provider: "openai",
        parentProvider: "firstParty",
      },
      () =>
        getAgentModel(
          undefined,
          "claude-sonnet-4-6-20260210",
          undefined,
          "default",
        ),
    );

    expect(model).toBe("gpt-5-mini");
  });
});
