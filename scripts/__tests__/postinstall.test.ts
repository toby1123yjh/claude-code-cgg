import { describe, expect, test } from "bun:test";
import { once } from "events";
import { createServer } from "http";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  downloadUrlToBuffer,
  downloadUrlToBufferWithFallback,
  getDownloadTimeoutMs,
} = require("../postinstall-lib.cjs");

describe("postinstall ripgrep downloader", () => {
  test("uses the default timeout when the env override is missing or invalid", () => {
    expect(getDownloadTimeoutMs({})).toBe(DEFAULT_DOWNLOAD_TIMEOUT_MS);
    expect(getDownloadTimeoutMs({ RIPGREP_DOWNLOAD_TIMEOUT_MS: "0" })).toBe(
      DEFAULT_DOWNLOAD_TIMEOUT_MS,
    );
    expect(getDownloadTimeoutMs({ RIPGREP_DOWNLOAD_TIMEOUT_MS: "abc" })).toBe(
      DEFAULT_DOWNLOAD_TIMEOUT_MS,
    );
    expect(getDownloadTimeoutMs({ RIPGREP_DOWNLOAD_TIMEOUT_MS: "2500" })).toBe(2500);
  });

  test("aborts stalled response bodies after the configured timeout", async () => {
    const server = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      res.write("partial");
    });

    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("expected TCP server address");
    }

    const url = `http://127.0.0.1:${address.port}/ripgrep.zip`;

    try {
      await expect(downloadUrlToBuffer(url, { timeoutMs: 50 })).rejects.toThrow(
        /timeout|timed out|aborted/i,
      );
    } finally {
      server.close();
      await once(server, "close");
    }
  });

  test("falls back to alternate downloaders after the primary download fails", async () => {
    let fallbackCalled = false;

    const buffer = await downloadUrlToBufferWithFallback("https://example.com/ripgrep.zip", {
      primaryDownload: async () => {
        throw new Error("primary download timed out");
      },
      fallbackDownloaders: [
        async () => {
          fallbackCalled = true;
          return Buffer.from("fallback-ok");
        },
      ],
    });

    expect(fallbackCalled).toBe(true);
    expect(buffer.toString("utf8")).toBe("fallback-ok");
  });
});
