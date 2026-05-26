import { describe, expect, test } from 'bun:test'
import type {
  AssistantMessage,
  UserMessage,
} from '../../../../types/message.js'
import { stripStaleGeminiThoughts } from '../continuity.js'

function makeUserMsg(content: string | any[]): UserMessage {
  return {
    type: 'user',
    uuid: '00000000-0000-0000-0000-000000000000',
    message: { role: 'user', content },
  } as UserMessage
}

function makeAssistantMsg(content: string | any[]): AssistantMessage {
  return {
    type: 'assistant',
    uuid: '00000000-0000-0000-0000-000000000001',
    message: { role: 'assistant', content },
  } as AssistantMessage
}

describe('stripStaleGeminiThoughts', () => {
  test('removes stale thought blocks from completed earlier turns', () => {
    const result = stripStaleGeminiThoughts([
      makeUserMsg('turn 1'),
      makeAssistantMsg([
        {
          type: 'thinking',
          thinking: 'old reasoning',
          signature: 'sig-old',
        },
        {
          type: 'text',
          text: 'done',
        },
      ]),
      makeUserMsg('turn 2'),
      makeAssistantMsg([
        {
          type: 'thinking',
          thinking: 'current reasoning',
          signature: 'sig-new',
        },
        {
          type: 'text',
          text: 'working',
        },
      ]),
    ])

    expect(JSON.stringify(result[1])).not.toContain('old reasoning')
    expect(JSON.stringify(result[3])).toContain('current reasoning')
  })

  test('keeps same-turn tool-loop state intact', () => {
    const result = stripStaleGeminiThoughts([
      makeUserMsg('inspect repo'),
      makeAssistantMsg([
        {
          type: 'thinking',
          thinking: 'need file list first',
          signature: 'sig-a',
        },
        {
          type: 'tool_use',
          id: 'toolu_1',
          name: 'glob',
          input: {},
        },
      ]),
      makeUserMsg([
        {
          type: 'tool_result',
          tool_use_id: 'toolu_1',
          content: 'src/main.tsx',
        },
      ]),
    ])

    expect(JSON.stringify(result)).toContain('need file list first')
  })
})
