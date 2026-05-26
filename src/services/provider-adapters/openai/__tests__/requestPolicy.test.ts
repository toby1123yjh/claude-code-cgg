import { describe, expect, test } from 'bun:test'
import { buildOpenAIRequestPolicy } from '../requestPolicy'

describe('buildOpenAIRequestPolicy', () => {
  test('gpt-5.4 receives model-aware reasoning defaults', () => {
    expect(buildOpenAIRequestPolicy('gpt-5.4')).toEqual({
      reasoningEffort: 'xhigh',
      reasoningSummary: 'auto',
      store: false,
      textVerbosity: 'medium',
    })
  })

  test('explicit overrides still win over gpt-5 defaults', () => {
    expect(
      buildOpenAIRequestPolicy('gpt-5.4', {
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

  test('non-reasoning OpenAI models do not inherit gpt-5 defaults', () => {
    expect(
      buildOpenAIRequestPolicy('gpt-4o', {
        store: true,
        textVerbosity: 'high',
      }),
    ).toEqual({
      store: true,
      textVerbosity: 'high',
    })
  })
})
