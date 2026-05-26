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

const { resolveTeammateModel } = await import("../spawnMultiAgent.js");

describe("resolveTeammateModel", () => {
  test("keeps inheriting the leader model when provider stays the same", () => {
    const model = resolveTeammateModel("inherit", "claude-sonnet-4-6", {
      effectiveProvider: "firstParty",
      parentProvider: "firstParty",
    });

    expect(model).toBe("claude-sonnet-4-6");
  });

  test("does not inherit the parent model string when provider changes", () => {
    const model = resolveTeammateModel(undefined, "claude-sonnet-4-6", {
      effectiveProvider: "openai",
      parentProvider: "firstParty",
    });

    expect(model).toBeUndefined();
  });
});
