import { describe, expect, mock, test } from "bun:test";

mock.module("@claude-code-best/mcp-client", () => ({
  createMcpClient: () => ({}),
  captureStderr: () => {},
  isMcpSessionExpiredError: () => false,
  installConnectionMonitor: () => {},
  createCleanup: () => async () => {},
  buildConnectedServer: () => ({}),
  DEFAULT_CONNECTION_TIMEOUT_MS: 1000,
  MAX_MCP_DESCRIPTION_LENGTH: 4096,
  recursivelySanitizeUnicode: (value: unknown) => value,
}));
mock.module("@langfuse/otel", () => ({
  LangfuseSpanProcessor: class LangfuseSpanProcessor {},
}));
mock.module("@langfuse/tracing", () => ({
  startObservation: () => ({
    id: "test-span-id",
    traceId: "test-trace-id",
    type: "span",
    otelSpan: {
      spanContext: () => ({ traceId: "trace", spanId: "span", traceFlags: 1 }),
      setAttribute: () => {},
    },
    update: () => {},
    end: () => {},
    startObservation: () => ({
      id: "child-span-id",
      update: () => {},
      end: () => {},
    }),
  }),
  LangfuseOtelSpanAttributes: {},
  propagateAttributes: (_params: unknown, fn?: () => void) => fn?.(),
  setLangfuseTracerProvider: () => {},
}));

const {
  parseAgentFromJson,
  parseAgentFromMarkdown,
} = await import("../loadAgentsDir.js");

describe("agent provider parsing", () => {
  test("parses provider from markdown frontmatter", () => {
    const agent = parseAgentFromMarkdown(
      "/tmp/openai-agent.md",
      "projectSettings",
      {
        name: "reviewer",
        description: "Review code",
        provider: "openai",
      },
      "You review code.",
      "projectSettings",
    );

    expect(agent?.provider).toBe("openai");
  });

  test("normalizes anthropic provider from markdown frontmatter", () => {
    const agent = parseAgentFromMarkdown(
      "/tmp/anthropic-agent.md",
      "projectSettings",
      {
        name: "planner",
        description: "Plan work",
        provider: "anthropic",
      },
      "You plan work.",
      "projectSettings",
    );

    expect(agent?.provider).toBe("firstParty");
  });

  test("parses provider from json agent definitions", () => {
    const agent = parseAgentFromJson("writer", {
      description: "Writes output",
      prompt: "Write output",
      provider: "gemini",
    });

    expect(agent?.provider).toBe("gemini");
  });

  test("ignores invalid provider values", () => {
    const agent = parseAgentFromMarkdown(
      "/tmp/invalid-provider-agent.md",
      "projectSettings",
      {
        name: "invalid-provider-agent",
        description: "Agent with invalid provider",
        provider: "bad-provider",
      },
      "Invalid provider test.",
      "projectSettings",
    );

    expect(agent?.provider).toBeUndefined();
  });
});
