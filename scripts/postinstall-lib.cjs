const { existsSync, mkdirSync, readFileSync, rmSync, statSync } = require("fs")
const { spawnSync } = require("child_process")
const os = require("os")
const path = require("path")

const DEFAULT_DOWNLOAD_TIMEOUT_MS = 15000

function getDownloadTimeoutMs(env = process.env) {
  const raw = env.RIPGREP_DOWNLOAD_TIMEOUT_MS
  const parsed = Number.parseInt(raw ?? "", 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_DOWNLOAD_TIMEOUT_MS
}

function proxyEnvSet(env = process.env) {
  const v = (s) => (s ?? "").trim()
  return !!(
    v(env.HTTPS_PROXY) ||
    v(env.HTTP_PROXY) ||
    v(env.ALL_PROXY) ||
    v(env.https_proxy) ||
    v(env.http_proxy)
  )
}

function tryPowerShellDownload(url, dest, options = {}) {
  const timeoutMs = options.timeoutMs ?? getDownloadTimeoutMs(options.env)
  const timeoutSeconds = Math.max(1, Math.ceil(timeoutMs / 1000))
  const u = url.replace(/'/g, "''")
  const d = dest.replace(/'/g, "''")
  const cmd = `Invoke-WebRequest -Uri '${u}' -OutFile '${d}' -UseBasicParsing -TimeoutSec ${timeoutSeconds}`
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", cmd],
    { stdio: "pipe", windowsHide: true, timeout: timeoutMs },
  )
  return result.status === 0 && existsSync(dest) && statSync(dest).size > 0
}

function tryCurlDownload(url, dest, options = {}) {
  const timeoutMs = options.timeoutMs ?? getDownloadTimeoutMs(options.env)
  const timeoutSeconds = Math.max(1, Math.ceil(timeoutMs / 1000))
  const curl = process.platform === "win32" ? "curl.exe" : "curl"
  const result = spawnSync(
    curl,
    ["-fsSL", "-L", "--fail", "--max-time", String(timeoutSeconds), "-o", dest, url],
    {
      stdio: "pipe",
      windowsHide: true,
      timeout: timeoutMs,
    },
  )
  return result.status === 0 && existsSync(dest) && statSync(dest).size > 0
}

function createFetchSignal(timeoutMs) {
  if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") {
    return undefined
  }
  return AbortSignal.timeout(timeoutMs)
}

async function fetchRelease(url, options = {}) {
  const env = options.env ?? process.env
  const timeoutMs = options.timeoutMs ?? getDownloadTimeoutMs(env)
  const signal = createFetchSignal(timeoutMs)
  const fetchImpl = options.fetchImpl ?? globalThis.fetch

  if (typeof fetchImpl !== "function") {
    throw new Error("global fetch is unavailable")
  }

  if (proxyEnvSet(env)) {
    const loadUndici = options.loadUndici ?? (() => require("undici"))
    const undici = loadUndici()
    return await undici.fetch(url, {
      redirect: "follow",
      dispatcher: new undici.EnvHttpProxyAgent(),
      signal,
    })
  }

  return await fetchImpl(url, { redirect: "follow", signal })
}

async function downloadUrlToBuffer(url, options = {}) {
  const response = await fetchRelease(url, options)
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`)
  }
  return Buffer.from(await response.arrayBuffer())
}

function runShellDownloader(url, downloader, options = {}) {
  const tmpdir = options.tmpdir ?? os.tmpdir
  const tmpRoot = path.join(
    typeof tmpdir === "function" ? tmpdir() : tmpdir,
    `ripgrep-dl-${process.pid}-${Date.now()}`,
  )
  const tmpFile = path.join(tmpRoot, "archive")

  mkdirSync(tmpRoot, { recursive: true })
  try {
    if (downloader(url, tmpFile, options)) {
      return readFileSync(tmpFile)
    }
    return null
  } finally {
    rmSync(tmpRoot, { recursive: true, force: true })
  }
}

function createDefaultFallbackDownloaders(options = {}) {
  const downloaders = []

  if ((options.platform ?? process.platform) === "win32") {
    downloaders.push((url) => runShellDownloader(url, tryPowerShellDownload, options))
  }

  downloaders.push((url) => runShellDownloader(url, tryCurlDownload, options))
  return downloaders
}

async function downloadUrlToBufferWithFallback(url, options = {}) {
  const primaryDownload =
    options.primaryDownload ?? ((innerUrl) => downloadUrlToBuffer(innerUrl, options))
  const fallbackDownloaders =
    options.fallbackDownloaders ?? createDefaultFallbackDownloaders(options)

  let firstError
  try {
    return await primaryDownload(url, options)
  } catch (error) {
    firstError = error
  }

  for (const fallbackDownload of fallbackDownloaders) {
    try {
      const buffer = await fallbackDownload(url, options)
      if (buffer && buffer.length > 0) {
        return buffer
      }
    } catch {
      // Try the next fallback.
    }
  }

  throw firstError
}

module.exports = {
  DEFAULT_DOWNLOAD_TIMEOUT_MS,
  createDefaultFallbackDownloaders,
  downloadUrlToBuffer,
  downloadUrlToBufferWithFallback,
  fetchRelease,
  getDownloadTimeoutMs,
  proxyEnvSet,
  tryCurlDownload,
  tryPowerShellDownload,
}
