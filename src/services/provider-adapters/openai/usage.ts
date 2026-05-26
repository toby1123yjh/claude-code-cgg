import type { LanguageModelUsage } from 'ai'

export type OpenAIAnthropicUsage = {
  cache_creation_input_tokens: number
  cache_read_input_tokens: number
  input_tokens: number
  output_tokens: number
  reasoning_tokens?: number
}

export function openAIUsageToAnthropicUsage(
  usage: LanguageModelUsage | undefined,
): OpenAIAnthropicUsage {
  if (!usage) {
    return {
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      input_tokens: 0,
      output_tokens: 0,
    }
  }

  const reasoningTokens = usage.outputTokenDetails.reasoningTokens ?? undefined

  return {
    cache_creation_input_tokens: usage.inputTokenDetails.cacheWriteTokens ?? 0,
    cache_read_input_tokens: usage.inputTokenDetails.cacheReadTokens ?? 0,
    input_tokens: usage.inputTokens ?? 0,
    output_tokens: usage.outputTokens ?? 0,
    ...(reasoningTokens !== undefined
      ? { reasoning_tokens: reasoningTokens }
      : {}),
  }
}
