import type { ProviderAdapterStream } from '../types.js'

export async function* normalizeProviderStream(
  stream: ProviderAdapterStream,
): ProviderAdapterStream {
  yield* stream
}
