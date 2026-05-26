export function canUseBunGc(
  bunRuntime: { gc?: unknown } | undefined,
): boolean {
  return typeof bunRuntime?.gc === 'function'
}
