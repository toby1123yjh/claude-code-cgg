import { describe, expect, test } from 'bun:test'
import { assembleGeminiFinalAssistantOutputs } from '../index.js'
import { buildGeminiSystemPrompt } from '../promptStrategy.js'
import { shouldCaptureGeminiRequest } from '../recovery.js'
import { buildGeminiRuntimeContext } from '../runtimeContext.js'
import { asSystemPrompt } from '../../../../utils/systemPromptType.js'

describe('assembleGeminiFinalAssistantOutputs', () => {
  test('assembles one assistant message with stop_reason and usage', () => {
    const outputs = assembleGeminiFinalAssistantOutputs({
      agentId: undefined,
      contentBlocks: {
        0: {
          text: 'hello',
          type: 'text',
        },
      },
      maxTokens: 4096,
      partialMessage: {
        content: [],
        id: 'msg_test',
        model: 'gemini-2.5-pro',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
      },
      stopReason: 'end_turn',
      tools: [],
      usage: {
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 5,
        input_tokens: 20,
        output_tokens: 7,
      },
    })

    expect(outputs).toHaveLength(1)
    expect(outputs[0]!.type).toBe('assistant')
    expect((outputs[0] as any).message.stop_reason).toBe('end_turn')
    expect((outputs[0] as any).message.usage).toEqual({
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 5,
      input_tokens: 20,
      output_tokens: 7,
    })
  })

  test('emits max_output_tokens error alongside assembled content', () => {
    const outputs = assembleGeminiFinalAssistantOutputs({
      agentId: undefined,
      contentBlocks: {
        0: {
          text: 'truncated',
          type: 'text',
        },
      },
      maxTokens: 1024,
      partialMessage: {
        content: [],
        id: 'msg_test',
        model: 'gemini-2.5-pro',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
      },
      stopReason: 'max_tokens',
      tools: [],
      usage: {
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
        input_tokens: 10,
        output_tokens: 1024,
      },
    })

    expect(outputs).toHaveLength(2)
    expect((outputs[0] as any).message.stop_reason).toBe('max_tokens')
    expect((outputs[1] as any).apiError).toBe('max_output_tokens')
  })
})

describe('Gemini system prompt strategy integration', () => {
  test('keeps the existing prompt block first for the main-session target model', () => {
    const systemPrompt = buildGeminiSystemPrompt({
      model: 'gemini-pro-3.1-preview',
      querySource: 'repl_main_thread',
      agentId: undefined,
      systemPrompt: asSystemPrompt(['base prompt']),
    })

    expect(systemPrompt[0]).toBe('base prompt')
  })
})

describe('Gemini runtime context integration', () => {
  test('uses the main thread source as continuity namespace when agentId is absent', () => {
    const runtimeContext = buildGeminiRuntimeContext({
      querySource: 'repl_main_thread',
      agentId: undefined,
    })

    expect(runtimeContext.continuityNamespace).toBe('repl_main_thread')
  })

  test('captures requests only for main-thread runtime contexts', () => {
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
