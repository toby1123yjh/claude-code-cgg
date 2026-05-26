import { describe, expect, test } from 'bun:test'

describe('streamAdapter bridge', () => {
  test('legacy streamAdapter file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../streamAdapter.ts', import.meta.url),
    ).text()

    expect(source).toContain(
      'normalizeOpenAIChatStream as adaptOpenAIStreamToAnthropic',
    )
    expect(source).toContain(
      'normalizeOpenAIResponsesStream as adaptOpenAIResponsesStreamToAnthropic',
    )
    expect(source).toContain(
      "from '../../provider-adapters/openai/streamNormalizer.js'",
    )
  })
})
