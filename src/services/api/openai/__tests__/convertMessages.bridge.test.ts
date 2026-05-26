import { describe, expect, test } from 'bun:test'

describe('convertMessages bridge', () => {
  test('legacy convertMessages file is a thin re-export bridge', async () => {
    const source = await Bun.file(
      new URL('../convertMessages.ts', import.meta.url),
    ).text()

    expect(source).toContain(
      'buildOpenAIChatMessages as anthropicMessagesToOpenAI',
    )
    expect(source).toContain(
      'buildOpenAIResponsesMessages as anthropicMessagesToOpenAIResponses',
    )
    expect(source).toContain(
      "from '../../provider-adapters/openai/messageTranslator.js'",
    )
  })
})
