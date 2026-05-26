import { describe, expect, test } from 'bun:test'
import { geminiUsageToAnthropicUsage } from '../usage.js'

describe('geminiUsageToAnthropicUsage', () => {
  test('maps AI SDK Gemini usage into the current runtime usage shape', () => {
    const usage = geminiUsageToAnthropicUsage({
      inputTokenDetails: {
        cacheReadTokens: 12,
        cacheWriteTokens: 0,
        noCacheTokens: 88,
      },
      inputTokens: 100,
      outputTokenDetails: {
        reasoningTokens: 15,
        textTokens: 25,
      },
      outputTokens: 40,
      totalTokens: 140,
    } as any)

    expect(usage).toEqual({
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 12,
      input_tokens: 100,
      output_tokens: 40,
      reasoning_tokens: 15,
    })
  })

  test('returns zeroed usage when the provider omits usage', () => {
    expect(geminiUsageToAnthropicUsage(undefined)).toEqual({
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      input_tokens: 0,
      output_tokens: 0,
    })
  })
})
