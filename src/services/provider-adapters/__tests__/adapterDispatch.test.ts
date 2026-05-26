import { describe, expect, mock, test } from 'bun:test'

const queryModelOpenAI = mock(async function* () {
  yield { type: 'mock-stream', provider: 'openai' }
})

const queryModelGemini = mock(async function* () {
  yield { type: 'mock-stream', provider: 'gemini' }
})

const queryModelGrok = mock(async function* () {
  yield { type: 'mock-stream', provider: 'grok' }
})

mock.module('../openai/index.js', () => ({
  openaiProviderAdapter: {
    provider: 'openai',
    query: queryModelOpenAI,
  },
}))

mock.module('../../api/gemini/index.js', () => ({
  queryModelGemini,
}))

mock.module('../../api/grok/index.js', () => ({
  queryModelGrok,
}))

const { queryWithProviderAdapter } = await import(
  '../runtime/queryWithProviderAdapter'
)

function createQueryArgs(
  provider: 'openai' | 'gemini' | 'grok' | 'firstParty',
) {
  return {
    messages: [],
    options: {
      model: 'test-model',
    },
    provider,
    signal: new AbortController().signal,
    systemPrompt: [],
    thinkingConfig: { type: 'disabled' },
    tools: [],
  } as any
}

describe('queryWithProviderAdapter', () => {
  test('openai provider dispatches into the openai adapter', async () => {
    const events = []

    for await (const event of queryWithProviderAdapter(
      createQueryArgs('openai'),
    )) {
      events.push(event)
    }

    expect(queryModelOpenAI).toHaveBeenCalledTimes(1)
    expect(queryModelGemini).not.toHaveBeenCalled()
    expect(queryModelGrok).not.toHaveBeenCalled()
    expect(events).toEqual([{ type: 'mock-stream', provider: 'openai' }])
  })

  test('firstParty provider is rejected', async () => {
    expect(() =>
      queryWithProviderAdapter(createQueryArgs('firstParty')),
    ).toThrow('firstParty provider must stay on the Anthropic runtime path')
  })
})
