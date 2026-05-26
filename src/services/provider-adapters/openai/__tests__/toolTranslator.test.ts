import { describe, expect, test } from 'bun:test'
import {
  buildOpenAIToolChoice,
  buildOpenAIToolSet,
  normalizeOpenAIToolResult,
} from '../toolTranslator'

describe('openai tool translator', () => {
  test('preserves supported schema shape', () => {
    const toolSet = buildOpenAIToolSet([
      {
        description: 'Search the codebase',
        input_schema: {
          properties: {
            mode: {
              const: 'search',
              type: 'string',
            },
            query: {
              type: 'string',
            },
          },
          required: ['mode', 'query'],
          type: 'object',
        },
        name: 'code_search',
      } as any,
    ])

    expect(toolSet.code_search).toBeDefined()
    expect(
      (toolSet.code_search as any).inputSchema.jsonSchema.properties.mode,
    ).toEqual({
      enum: ['search'],
      type: 'string',
    })
  })

  test('maps anthropic tool choice into the openai responses tool choice shape', () => {
    expect(
      buildOpenAIToolChoice({
        name: 'code_search',
        type: 'tool',
      }),
    ).toEqual({
      toolName: 'code_search',
      type: 'tool',
    })
  })

  test('tool result normalization keeps error and text distinctions', () => {
    expect(
      normalizeOpenAIToolResult({
        content: [{ text: 'permission denied', type: 'text' }],
        is_error: true,
        tool_use_id: 'tool-1',
        type: 'tool_result',
      } as any),
    ).toEqual({
      content: 'permission denied',
      isError: true,
      toolCallId: 'tool-1',
    })
  })

  test('search and read results retain retrieval handles', () => {
    expect(
      normalizeOpenAIToolResult(
        {
          content: [{ text: 'src/foo.ts:12 export function foo()', type: 'text' }],
          tool_use_id: 'tool-1',
          type: 'tool_result',
        } as any,
        'code_search',
      ),
    ).toEqual({
      content: 'match: src/foo.ts:12 export function foo()',
      isError: false,
      toolCallId: 'tool-1',
    })
  })

  test('exec results retain exit code and key stderr', () => {
    expect(
      normalizeOpenAIToolResult(
        {
          content: [
            {
              text: 'Command failed with exit code 1\npermission denied',
              type: 'text',
            },
          ],
          is_error: true,
          tool_use_id: 'tool-1',
          type: 'tool_result',
        } as any,
        'run_tests',
      ),
    ).toEqual({
      content: 'exit code: 1\nstderr:\npermission denied',
      isError: true,
      toolCallId: 'tool-1',
    })
  })
})
