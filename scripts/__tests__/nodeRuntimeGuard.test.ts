import { describe, expect, test } from "bun:test";
import {
  MIN_SUPPORTED_NODE_VERSION,
  buildNodeVersionGuardScript,
  isNodeVersionSupported,
} from "../nodeRuntimeGuard.ts";

describe("nodeRuntimeGuard", () => {
  test("rejects Node.js versions older than the supported minimum", () => {
    expect(isNodeVersionSupported("20.0.0")).toBe(false);
    expect(isNodeVersionSupported("v20.4.9")).toBe(false);
  });

  test("accepts the supported minimum and newer Node.js versions", () => {
    expect(isNodeVersionSupported("20.5.0")).toBe(true);
    expect(isNodeVersionSupported("v22.17.1")).toBe(true);
  });

  test("builds a runtime guard script with the supported minimum", () => {
    const script = buildNodeVersionGuardScript();

    expect(script).toContain(MIN_SUPPORTED_NODE_VERSION);
    expect(script).toContain("process.versions.node");
    expect(script).toContain("requires Node.js >=");
    expect(script).toContain("function bunSemverSatisfies");
    expect(script).toContain("function bunSemverOrder");
    expect(script).toContain("compareLooseVersions");
  });

  test("builds a Bun.hash shim for the Node.js runtime wrapper", () => {
    const script = buildNodeVersionGuardScript();
    const getHashes = new Function(
      `${script}
return {
  hasBunHash: typeof bunHash === "function",
  plain: bunHash("abc"),
  seeded: bunHash("def", bunHash("abc")),
};`,
    ) as () => {
      hasBunHash: boolean;
      plain: bigint;
      seeded: bigint;
    };

    const result = getHashes();

    expect(result.hasBunHash).toBe(true);
    expect(typeof result.plain).toBe("bigint");
    expect(typeof result.seeded).toBe("bigint");
    expect(result.seeded).not.toBe(result.plain);
  });
});
