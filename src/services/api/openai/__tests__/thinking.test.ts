import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import {
  getOpenAIModelPolicy,
  isOfficialOpenAIReasoningModel,
} from '../modelPolicy.js'
import { resolveOpenAIModel } from '../modelMapping.js'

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

describe('resolveOpenAIModel', () => {
  const originalEnv = {
    OPENAI_MODEL: process.env.OPENAI_MODEL,
    OPENAI_DEFAULT_SONNET_MODEL: process.env.OPENAI_DEFAULT_SONNET_MODEL,
  }

  beforeEach(() => {
    delete process.env.OPENAI_MODEL
    delete process.env.OPENAI_DEFAULT_SONNET_MODEL
  })

  afterEach(() => {
    if (originalEnv.OPENAI_MODEL === undefined) {
      delete process.env.OPENAI_MODEL
    } else {
      process.env.OPENAI_MODEL = originalEnv.OPENAI_MODEL
    }

    if (originalEnv.OPENAI_DEFAULT_SONNET_MODEL === undefined) {
      delete process.env.OPENAI_DEFAULT_SONNET_MODEL
    } else {
      process.env.OPENAI_DEFAULT_SONNET_MODEL =
        originalEnv.OPENAI_DEFAULT_SONNET_MODEL
    }
  })

  test('keeps the existing sonnet alias mapping unless explicitly overridden', () => {
    expect(resolveOpenAIModel('claude-sonnet-4-6')).toBe('gpt-4o')

    process.env.OPENAI_DEFAULT_SONNET_MODEL = 'gpt-5.4'
    expect(resolveOpenAIModel('claude-sonnet-4-6')).toBe('gpt-5.4')
  })
})
