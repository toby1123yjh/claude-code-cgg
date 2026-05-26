import { describe, expect, test } from 'bun:test'
import { buildGeminiSystemPrompt } from '../promptStrategy.js'

describe('buildGeminiSystemPrompt', () => {
  test('adds main-session planning guidance for gemini-pro-3.1-preview', () => {
    const result = buildGeminiSystemPrompt({
      model: 'gemini-pro-3.1-preview',
      querySource: 'repl_main_thread',
      agentId: undefined,
      systemPrompt: ['base prompt'] as any,
    })

    expect(result[0]).toBe('base prompt')
    expect(result.join('\n\n')).toContain('Plan before acting')
    expect(result.join('\n\n')).toContain(
      'Keep advancing until the task is actually done',
    )
  })

  test('non-target models keep the original system prompt', () => {
    const result = buildGeminiSystemPrompt({
      model: 'gemini-2.5-flash',
      querySource: 'repl_main_thread',
      agentId: undefined,
      systemPrompt: ['base prompt'] as any,
    })

    expect(result).toEqual(['base prompt'])
  })
})
