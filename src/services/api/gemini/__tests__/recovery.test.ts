import { describe, expect, test } from 'bun:test'
import {
  isTransientGeminiError,
  shouldCaptureGeminiRequest,
  withGeminiRecovery,
} from '../recovery.js'
import { buildGeminiRuntimeContext } from '../runtimeContext.js'

describe('withGeminiRecovery', () => {
  test('retries transient transport failures once', async () => {
    let attempts = 0

    await expect(
      withGeminiRecovery(
        async () => {
          attempts += 1
          if (attempts === 1) {
            throw new Error('fetch failed')
          }

          return 'ok'
        },
        { maxRetries: 1 },
      ),
    ).resolves.toBe('ok')

    expect(attempts).toBe(2)
  })

  test('does not retry non-transient errors', async () => {
    let attempts = 0

    await expect(
      withGeminiRecovery(
        async () => {
          attempts += 1
          throw new Error('invalid api key')
        },
        { maxRetries: 1 },
      ),
    ).rejects.toThrow('invalid api key')

    expect(attempts).toBe(1)
  })
})

describe('Gemini recovery helpers', () => {
  test('detects transient Gemini transport failures', () => {
    expect(isTransientGeminiError(new Error('fetch failed'))).toBe(true)
    expect(isTransientGeminiError(new Error('socket hang up'))).toBe(true)
    expect(isTransientGeminiError(new Error('invalid api key'))).toBe(false)
  })

  test('only main-thread context captures requests', () => {
    expect(
      shouldCaptureGeminiRequest(
        buildGeminiRuntimeContext({
          querySource: 'repl_main_thread',
          agentId: undefined,
        }),
      ),
    ).toBe(true)

    expect(
      shouldCaptureGeminiRequest(
        buildGeminiRuntimeContext({
          querySource: 'agent:custom',
          agentId: 'agent_123',
        }),
      ),
    ).toBe(false)
  })
})
