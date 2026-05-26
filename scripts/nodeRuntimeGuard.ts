export const MIN_SUPPORTED_NODE_VERSION = "20.5.0";

function parseNodeVersion(version: string): [number, number, number] {
  const normalized = version.startsWith("v") ? version.slice(1) : version;
  const stable = normalized.split("-", 1)[0];
  const [major = "0", minor = "0", patch = "0"] = stable.split(".");
  return [
    Number.parseInt(major, 10) || 0,
    Number.parseInt(minor, 10) || 0,
    Number.parseInt(patch, 10) || 0,
  ];
}

export function isNodeVersionSupported(
  version: string,
  minimumVersion = MIN_SUPPORTED_NODE_VERSION,
): boolean {
  const current = parseNodeVersion(version);
  const minimum = parseNodeVersion(minimumVersion);

  for (let index = 0; index < minimum.length; index++) {
    if (current[index] > minimum[index]) {
      return true;
    }
    if (current[index] < minimum[index]) {
      return false;
    }
  }

  return true;
}

export function buildNodeVersionGuardScript(
  minimumVersion = MIN_SUPPORTED_NODE_VERSION,
): string {
  return `const MIN_SUPPORTED_NODE_VERSION = "${minimumVersion}";
function parseNodeVersion(version) {
  const normalized = version.startsWith("v") ? version.slice(1) : version;
  const stable = normalized.split("-", 1)[0];
  const [major = "0", minor = "0", patch = "0"] = stable.split(".");
  return [
    Number.parseInt(major, 10) || 0,
    Number.parseInt(minor, 10) || 0,
    Number.parseInt(patch, 10) || 0,
  ];
}
function isNodeVersionSupported(version, minimumVersion = MIN_SUPPORTED_NODE_VERSION) {
  const current = parseNodeVersion(version);
  const minimum = parseNodeVersion(minimumVersion);
  for (let index = 0; index < minimum.length; index++) {
    if (current[index] > minimum[index]) return true;
    if (current[index] < minimum[index]) return false;
  }
  return true;
}
if (!isNodeVersionSupported(process.versions.node)) {
  console.error(
    \`claude-code-cgg requires Node.js >= \${MIN_SUPPORTED_NODE_VERSION}. Current: \${process.versions.node}\`,
  );
  process.exit(1);
}
function compareLooseVersions(a, b) {
  const left = parseNodeVersion(a);
  const right = parseNodeVersion(b);
  for (let index = 0; index < right.length; index++) {
    if (left[index] > right[index]) return 1;
    if (left[index] < right[index]) return -1;
  }
  return 0;
}
function satisfiesComparator(version, comparator) {
  const trimmed = comparator.trim();
  if (trimmed.length === 0) return true;
  const match = trimmed.match(/^(>=|<=|>|<|=)?\\s*(.+)$/);
  if (!match) return false;
  const operator = match[1] || "=";
  const expected = match[2];
  const order = compareLooseVersions(version, expected);
  switch (operator) {
    case ">":
      return order > 0;
    case ">=":
      return order >= 0;
    case "<":
      return order < 0;
    case "<=":
      return order <= 0;
    case "=":
      return order === 0;
    default:
      return false;
  }
}
function bunSemverSatisfies(version, range) {
  return range
    .split("||")
    .some(part => part.trim().split(/\\s+/).every(token => satisfiesComparator(version, token)));
}
function bunSemverOrder(a, b) {
  return compareLooseVersions(a, b);
}
function normalizeBunHashSeed(seed) {
  if (typeof seed === "bigint") return seed;
  if (typeof seed === "number" && Number.isFinite(seed)) {
    return BigInt(Math.trunc(seed));
  }
  return 0n;
}
function bunHash(value, seed = 0n) {
  const FNV_OFFSET_BASIS = 14695981039346656037n;
  const FNV_PRIME = 1099511628211n;
  const UINT64_MASK = 18446744073709551615n;
  const input = typeof value === "string" ? value : String(value);
  let hash = (FNV_OFFSET_BASIS ^ normalizeBunHashSeed(seed)) & UINT64_MASK;
  for (let index = 0; index < input.length; index++) {
    hash ^= BigInt(input.charCodeAt(index));
    hash = (hash * FNV_PRIME) & UINT64_MASK;
  }
  return hash;
}`;
}
