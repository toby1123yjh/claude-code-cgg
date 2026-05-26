import { describe, expect, test } from 'bun:test'
import { assembleOpenAIFinalAssistantOutputs } from '../index.js'

describe('assembleOpenAIFinalAssistantOutputs', () => {
  test('assembles one assistant message with propagated stop_reason and usage', () => {
    const outputs = assembleOpenAIFinalAssistantOutputs({
      agentId: undefined,
      contentBlocks: {
        0: {
          text: 'hello',
          type: 'text',
        },
      },
      maxTokens: 8192,
      partialMessage: {
        content: [],
        id: 'msg_test',
        model: 'gpt-5',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
      },
      stopReason: 'end_turn',
      tools: [],
      usage: {
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 25,
        input_tokens: 100,
        output_tokens: 40,
      },
    })

    expect(outputs).toHaveLength(1)
    expect(outputs[0]!.type).toBe('assistant')
    expect((outputs[0] as any).message.stop_reason).toBe('end_turn')
    expect((outputs[0] as any).message.usage).toEqual({
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 25,
      input_tokens: 100,
      output_tokens: 40,
    })
  })

  test('preserves tool_use stop_reason on assembled output', () => {
    const outputs = assembleOpenAIFinalAssistantOutputs({
      agentId: undefined,
      contentBlocks: {
        0: {
          id: 'toolu_test',
          input: '{"cmd":"ls"}',
          name: 'bash',
          type: 'tool_use',
        },
      },
      maxTokens: 8192,
      partialMessage: {
        content: [],
        id: 'msg_test',
        model: 'gpt-5',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
      },
      stopReason: 'tool_use',
      tools: [],
      usage: {
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
        input_tokens: 50,
        output_tokens: 20,
      },
    })

    expect(outputs).toHaveLength(1)
    expect((outputs[0] as any).message.stop_reason).toBe('tool_use')
  })

  test('emits max_output_tokens error alongside assembled content', () => {
    const outputs = assembleOpenAIFinalAssistantOutputs({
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
        model: 'gpt-5',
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

  test('returns no outputs when no content blocks were assembled', () => {
    const outputs = assembleOpenAIFinalAssistantOutputs({
      agentId: undefined,
      contentBlocks: {},
      maxTokens: 8192,
      partialMessage: {
        content: [],
        id: 'msg_test',
        model: 'gpt-5',
        role: 'assistant',
        stop_reason: null,
        stop_sequence: null,
        type: 'message',
      },
      stopReason: 'end_turn',
      tools: [],
      usage: {
        cache_creation_input_tokens: 0,
        cache_read_input_tokens: 0,
        input_tokens: 0,
        output_tokens: 0,
      },
    })

    expect(outputs).toHaveLength(0)
  })
})
