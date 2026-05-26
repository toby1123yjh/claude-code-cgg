import { describe, expect, test } from 'bun:test'

describe('usage bridge', () => {
  test('legacy usage file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../usage.ts', import.meta.url),
    ).text()

    expect(source).toContain("from '../../provider-adapters/openai/usage.js'")
    expect(source).toContain('openAIUsageToAnthropicUsage')
  })
})
