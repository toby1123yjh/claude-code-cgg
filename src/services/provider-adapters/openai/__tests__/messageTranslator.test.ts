import { describe, expect, test } from 'bun:test'
import {
  buildOpenAIChatMessages,
  buildOpenAIResponsesMessages,
} from '../messageTranslator'

describe('openai message translator', () => {
  test('preserves supported reasoning and tool-call continuity', () => {
    const messages = buildOpenAIResponsesMessages(
      [
        {
          message: {
            content:
              'Update src/foo.ts and src/bar.ts to use the shared helper. Directly edit the code and do not spend time on a long analysis.',
          },
          type: 'user',
        },
        {
          message: {
            content: [
              {
                thinking: [
                  'reasoning',
                  'Confirmed implementation point: src/foo.ts',
                  'Next step: Inspect call sites.',
                  'Phase: explore',
                ].join('\n'),
                type: 'thinking',
              },
              {
                id: 'tool-1',
                input: { query: 'foo' },
                name: 'code_search',
                type: 'tool_use',
              },
            ],
          },
          type: 'assistant',
        },
        {
          message: {
            content: [
              {
                content: 'src/bar.ts:8 search result',
                tool_use_id: 'tool-1',
                type: 'tool_result',
              },
            ],
          },
          type: 'user',
        },
      ] as any,
      ['system prompt'] as any,
    )

    expect(messages[0]).toEqual({
      content: 'system prompt',
      role: 'system',
    })
    expect(messages[1]).toEqual({
      content: [
        '# Internal working state',
        '- Current objective: Update src/foo.ts and src/bar.ts to use the shared helper.',
        '- Recent tool outcome: code_search returned matches in src/bar.ts.',
        '- Confirmed implementation points: src/foo.ts, src/bar.ts',
        '- Active constraints: Direct action requested; keep planning minimal.',
        '- Current phase: explore',
        '- Next step hint: Inspect call sites.',
      ].join('\n'),
      role: 'system',
    })
    expect(messages[2]).toEqual({
      content:
        'Update src/foo.ts and src/bar.ts to use the shared helper. Directly edit the code and do not spend time on a long analysis.',
      role: 'user',
    })
    expect(messages[3]).toEqual({
      content: [
        {
          text: [
            'reasoning',
            'Confirmed implementation point: src/foo.ts',
            'Next step: Inspect call sites.',
            'Phase: explore',
          ].join('\n'),
          type: 'reasoning',
        },
        {
          input: { query: 'foo' },
          toolCallId: 'tool-1',
          toolName: 'code_search',
          type: 'tool-call',
        },
      ],
      role: 'assistant',
    })
    expect(messages[4]).toEqual({
      content: [
        {
          output: { type: 'text', value: 'match: src/bar.ts:8 search result' },
          toolCallId: 'tool-1',
          toolName: 'code_search',
          type: 'tool-result',
        },
      ],
      role: 'tool',
    })
  })

  test('tool results are normalized before user text messages', () => {
    const messages = buildOpenAIChatMessages(
      [
        {
          message: {
            content: [
              {
                content: 'tool output',
                tool_use_id: 'tool-1',
                type: 'tool_result',
              },
              { text: 'continue', type: 'text' },
            ],
          },
          type: 'user',
        },
      ] as any,
      ['system prompt'] as any,
    )

    expect(messages[0]).toEqual({
      content: 'system prompt',
      role: 'system',
    })
    expect(messages[1]).toEqual({
      content: 'tool output',
      role: 'tool',
      tool_call_id: 'tool-1',
    })
    expect(messages[2]).toEqual({
      content: 'continue',
      role: 'user',
    })
  })

  test('formats verify targets in the execution brief after edits', () => {
    const messages = buildOpenAIResponsesMessages(
      [
        {
          message: {
            content: 'Update src/foo.ts to use the new helper.',
          },
          type: 'user',
        },
        {
          message: {
            content: [
              {
                id: 'tool-1',
                input: { file_path: 'src/foo.ts' },
                name: 'Edit',
                type: 'tool_use',
              },
            ],
          },
          type: 'assistant',
        },
        {
          message: {
            content: [
              {
                content: 'The file src/foo.ts has been updated successfully.',
                tool_use_id: 'tool-1',
                type: 'tool_result',
              },
            ],
          },
          type: 'user',
        },
      ] as any,
      ['system prompt'] as any,
    )

    expect(messages[1]).toEqual({
      content: [
        '# Internal working state',
        '- Current objective: Update src/foo.ts to use the new helper.',
        '- Recent tool outcome: Edit updated src/foo.ts.',
        '- Confirmed implementation points: src/foo.ts',
        '- Current phase: verify',
        '- Verification target: src/foo.ts',
        '- Next step hint: Run a focused verification for src/foo.ts before moving on.',
      ].join('\n'),
      role: 'system',
    })
  })
})
