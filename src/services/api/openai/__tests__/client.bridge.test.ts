import { describe, expect, test } from 'bun:test'

describe('client bridge', () => {
  test('legacy client file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../client.ts', import.meta.url),
    ).text()

    expect(source).toContain("from '../../provider-adapters/openai/client.js'")
    expect(source).toContain('clearOpenAIProviderCache')
    expect(source).toContain('getOpenAIProvider')
  })
})
