import { describe, expect, test } from 'bun:test'

describe('modelPolicy bridge', () => {
  test('legacy modelPolicy file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../modelPolicy.ts', import.meta.url),
    ).text()

    expect(source).toContain(
      "from '../../provider-adapters/openai/modelPolicy.js'",
    )
    expect(source).toContain('getOpenAIModelPolicy')
    expect(source).toContain('isOfficialOpenAIReasoningModel')
  })
})
