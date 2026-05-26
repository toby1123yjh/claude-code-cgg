import { describe, expect, test } from 'bun:test'
import {
  getOpenAIModelPolicy,
  isOfficialOpenAIReasoningModel,
} from '../modelPolicy.js'

describe('OpenAI model policy', () => {
  test('treats GPT-5 family models as official reasoning models', () => {
    expect(isOfficialOpenAIReasoningModel('gpt-5')).toBe(true)
    expect(isOfficialOpenAIReasoningModel('gpt-5.4')).toBe(true)
    expect(isOfficialOpenAIReasoningModel('gpt-5-mini')).toBe(true)
  })

  test('does not treat chat-latest or GPT-4o models as reasoning models', () => {
    expect(isOfficialOpenAIReasoningModel('gpt-5-chat-latest')).toBe(false)
    expect(isOfficialOpenAIReasoningModel('gpt-4o')).toBe(false)
  })

  test('provides official GPT-5 defaults for reasoning models', () => {
    expect(getOpenAIModelPolicy('gpt-5').defaultRequestOptions).toEqual({
      reasoningEffort: 'xhigh',
      reasoningSummary: 'auto',
      store: false,
      textVerbosity: 'low',
    })
  })

  test('uses medium verbosity for codex variants', () => {
    expect(
      getOpenAIModelPolicy('gpt-5-codex').defaultRequestOptions.textVerbosity,
    ).toBe('medium')
  })

  test('non-GPT-5 models get no official reasoning defaults', () => {
    expect(getOpenAIModelPolicy('gpt-4o').defaultRequestOptions).toEqual({})
  })
})
