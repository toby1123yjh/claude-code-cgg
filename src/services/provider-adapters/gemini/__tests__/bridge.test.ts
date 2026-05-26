import { describe, expect, mock, test } from 'bun:test'

const queryModelGemini = mock(async function* () {
  yield { type: 'mock-stream', provider: 'gemini-legacy' }
})

mock.module('../../../api/gemini/index.js', () => ({
  queryModelGemini,
}))

const { queryGeminiBridge } = await import('../bridge')

function createQueryArgs() {
  return {
    messages: [],
    options: {
      model: 'gemini-test-model',
    },
    provider: 'gemini',
    signal: new AbortController().signal,
    systemPrompt: [],
    thinkingConfig: { type: 'disabled' },
    tools: [],
  } as any
}

describe('queryGeminiBridge', () => {
  test('delegates to the legacy gemini implementation', async () => {
    const events = []

    for await (const event of queryGeminiBridge(createQueryArgs())) {
      events.push(event)
    }

    expect(queryModelGemini).toHaveBeenCalledTimes(1)
    expect(events).toEqual([{ type: 'mock-stream', provider: 'gemini-legacy' }])
  })
})
