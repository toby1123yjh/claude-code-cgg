import type { OpenAIResponsesProviderOptions } from '@ai-sdk/openai'
import {
  getOpenAIModelPolicy,
  type OpenAIReasoningEffort,
  type OpenAIReasoningSummary,
  type OpenAITextVerbosity,
} from './modelPolicy.js'

export interface OpenAIRequestPolicy {
  include?: OpenAIResponsesProviderOptions['include']
  reasoningEffort?: OpenAIReasoningEffort
  reasoningSummary?: OpenAIReasoningSummary
  store?: boolean
  textVerbosity?: OpenAITextVerbosity
  truncation?: 'auto' | 'disabled'
}

export function buildOpenAIRequestPolicy(
  model: string,
  overrides: OpenAIRequestPolicy = {},
): OpenAIRequestPolicy {
  const { defaultRequestOptions, isReasoningModel } = getOpenAIModelPolicy(
    model,
  )
  const tunedDefaults = { ...defaultRequestOptions }

  if (
    isReasoningModel &&
    tunedDefaults.textVerbosity === 'low' &&
    overrides.textVerbosity === undefined
  ) {
    tunedDefaults.textVerbosity = 'medium'
  }

  return {
    ...tunedDefaults,
    ...overrides,
  }
}
