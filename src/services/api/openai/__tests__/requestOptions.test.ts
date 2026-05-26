import { describe, expect, test } from 'bun:test'
import { buildOpenAIRequestOptions } from '../requestOptions.js'

describe('buildOpenAIRequestOptions', () => {
  test('applies provider-native GPT-5 defaults', () => {
    expect(buildOpenAIRequestOptions('gpt-5')).toEqual({
      reasoningEffort: 'xhigh',
      reasoningSummary: 'auto',
      store: false,
      textVerbosity: 'medium',
    })
  })

  test('explicit overrides win over GPT-5 defaults', () => {
    expect(
      buildOpenAIRequestOptions('gpt-5', {
        reasoningEffort: 'high',
        reasoningSummary: 'detailed',
        store: true,
        textVerbosity: 'high',
      }),
    ).toEqual({
      reasoningEffort: 'high',
      reasoningSummary: 'detailed',
      store: true,
      textVerbosity: 'high',
    })
  })

  test('does not emit DeepSeek compatibility fields for official OpenAI requests', () => {
    const options = buildOpenAIRequestOptions('gpt-5') as Record<
      string,
      unknown
    >

    expect(options.thinking).toBeUndefined()
    expect(options.enable_thinking).toBeUndefined()
    expect(options.chat_template_kwargs).toBeUndefined()
  })

  test('non-GPT-5 models remain opt-in and keep explicit overrides only', () => {
    expect(
      buildOpenAIRequestOptions('gpt-4o', {
        store: true,
        textVerbosity: 'high',
      }),
    ).toEqual({
      store: true,
      textVerbosity: 'high',
    })
  })
})
