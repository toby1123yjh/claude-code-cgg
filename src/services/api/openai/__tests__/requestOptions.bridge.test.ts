import { describe, expect, test } from 'bun:test'

describe('requestOptions bridge', () => {
  test('legacy requestOptions file stays a thin bridge into provider-adapters', async () => {
    const source = await Bun.file(
      new URL('../requestOptions.ts', import.meta.url),
    ).text()

    expect(source).toContain('buildOpenAIRequestPolicy')
    expect(source).toContain(
      "from '../../provider-adapters/openai/requestPolicy.js'",
    )
    expect(source).toContain('export type OpenAIRequestOptions')
  })
})
