export type ProviderAdapterUsage = {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens: number
  cache_read_input_tokens: number
  reasoning_tokens?: number
}

export function createProviderAdapterUsageAccumulator(
  seed: Partial<ProviderAdapterUsage> = {},
): ProviderAdapterUsage {
  return {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    ...seed,
  }
}

export function mergeProviderAdapterUsage(
  current: ProviderAdapterUsage,
  next: Partial<ProviderAdapterUsage>,
): ProviderAdapterUsage {
  return {
    ...current,
    ...next,
  }
}
