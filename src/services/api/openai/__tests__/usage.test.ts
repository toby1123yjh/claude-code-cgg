import { describe, expect, test } from 'bun:test'
import { openAIUsageToAnthropicUsage } from '../usage.js'

describe('openAIUsageToAnthropicUsage', () => {
  test('maps AI SDK usage fields into the current runtime usage shape', () => {
    const usage = openAIUsageToAnthropicUsage({
      inputTokenDetails: {
        cacheReadTokens: 25,
        cacheWriteTokens: 5,
        noCacheTokens: 75,
      },
      inputTokens: 100,
      outputTokenDetails: {
        reasoningTokens: 10,
        textTokens: 30,
      },
      outputTokens: 40,
      totalTokens: 140,
    } as any)

    expect(usage).toEqual({
      cache_creation_input_tokens: 5,
      cache_read_input_tokens: 25,
      input_tokens: 100,
      output_tokens: 40,
      reasoning_tokens: 10,
    })
  })

  test('returns zeroed usage when the provider does not return usage data', () => {
    expect(openAIUsageToAnthropicUsage(undefined)).toEqual({
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      input_tokens: 0,
      output_tokens: 0,
    })
  })
})
