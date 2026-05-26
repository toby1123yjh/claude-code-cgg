import { describe, expect, test } from 'bun:test'
import { getGeminiModelPolicy } from '../modelPolicy.js'
import { buildGeminiRequestOptions } from '../requestOptions.js'

describe('Gemini model policy', () => {
  test('Gemini 2.5 models default to includeThoughts', () => {
    expect(getGeminiModelPolicy('gemini-2.5-pro').defaultRequestOptions).toEqual(
      {
        thinkingConfig: {
          includeThoughts: true,
        },
      },
    )
  })

  test('non-2.5 Gemini models do not get thinking defaults', () => {
    expect(getGeminiModelPolicy('gemini-1.5-pro').defaultRequestOptions).toEqual(
      {},
    )
  })

  test('target model gets a stronger runtime policy profile', () => {
    expect(getGeminiModelPolicy('gemini-pro-3.1-preview')).toMatchObject({
      isMainSessionTargetModel: true,
      promptProfile: 'mainSessionStrong',
      supportsThinking: true,
    })
  })
})

describe('buildGeminiRequestOptions', () => {
  test('main-session target model gets stronger default thinking policy', () => {
    expect(
      buildGeminiRequestOptions({
        model: 'gemini-pro-3.1-preview',
        runtimeContext: {
          continuityNamespace: 'repl_main_thread',
          isAgenticQuery: true,
          isMainThread: true,
          shouldCaptureRequest: true,
        },
      }),
    ).toMatchObject({
      thinkingConfig: {
        includeThoughts: true,
        thinkingLevel: 'high',
      },
    })
  })

  test('maps current thinkingConfig and effortValue into Gemini-native request options', () => {
    expect(
      buildGeminiRequestOptions({
        effortValue: 'high',
        model: 'gemini-2.5-pro',
        thinkingConfig: {
          budgetTokens: 2048,
          type: 'enabled',
        },
      }),
    ).toEqual({
      thinkingConfig: {
        includeThoughts: true,
        thinkingBudget: 2048,
        thinkingLevel: 'high',
      },
    })
  })

  test('explicit Gemini thinkingConfig overrides defaults cleanly', () => {
    expect(
      buildGeminiRequestOptions({
        configuredOptions: {
          thinkingConfig: {
            includeThoughts: false,
            thinkingBudget: 512,
            thinkingLevel: 'low',
          },
        },
        model: 'gemini-pro-3.1-preview',
        runtimeContext: {
          continuityNamespace: 'repl_main_thread',
          isAgenticQuery: true,
          isMainThread: true,
          shouldCaptureRequest: true,
        },
      }),
    ).toEqual({
      thinkingConfig: {
        includeThoughts: false,
        thinkingBudget: 512,
        thinkingLevel: 'low',
      },
    })
  })

  test('disabling thinking removes Gemini thinkingConfig entirely', () => {
    expect(
      buildGeminiRequestOptions({
        model: 'gemini-2.5-pro',
        thinkingConfig: {
          type: 'disabled',
        },
      }),
    ).toEqual({})
  })
})
