import { describe, expect, test } from 'bun:test'
import { buildGeminiRuntimeContext } from '../runtimeContext.js'

describe('buildGeminiRuntimeContext', () => {
  test('treats repl_main_thread as main-session agentic work', () => {
    expect(
      buildGeminiRuntimeContext({
        querySource: 'repl_main_thread',
        agentId: undefined,
      }),
    ).toEqual({
      continuityNamespace: 'repl_main_thread',
      isAgenticQuery: true,
      isMainThread: true,
      shouldCaptureRequest: true,
    })
  })

  test('treats agent queries as agentic but not main-thread', () => {
    expect(
      buildGeminiRuntimeContext({
        querySource: 'agent:custom',
        agentId: 'agent_123',
      }),
    ).toMatchObject({
      continuityNamespace: 'agent_123',
      isAgenticQuery: true,
      isMainThread: false,
      shouldCaptureRequest: false,
    })
  })
})
