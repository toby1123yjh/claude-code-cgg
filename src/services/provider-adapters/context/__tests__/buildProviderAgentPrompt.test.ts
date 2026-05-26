import { describe, expect, test } from 'bun:test'
import { buildProviderAgentPrompt } from '../buildProviderAgentPrompt.js'

describe('buildProviderAgentPrompt', () => {
  test('builds structured task grading, directness override, and continuity blocks', () => {
    const blocks = buildProviderAgentPrompt({
      providerLabel: 'OpenAI',
      taskGradingGuidance: {
        nonSimpleTaskFlow: [
          'Make a short internal plan before the first state-changing tool call.',
          'Explore until implementation point and side effects are clearer.',
        ],
        simpleTaskCriteria: ['single-file', 'small change', 'explicit target'],
        simpleTaskDirective:
          'Simple tasks may proceed directly with minimal planning and exploration.',
      },
      directnessGuidance:
        'If the user explicitly asks for speed or direct action, lower planning and exploration intensity.',
      continuityGuidance:
        'Keep compact internal summaries between tool calls.',
    } as any)

    expect(blocks).toEqual([
      '# Provider runtime guidance\nYou are running through the OpenAI provider path.',
      [
        '## Task grading',
        '- Treat a task as simple only if it is: single-file, small change, explicit target.',
        '- Simple tasks may proceed directly with minimal planning and exploration.',
        '- For non-simple tasks:',
        '  - Make a short internal plan before the first state-changing tool call.',
        '  - Explore until implementation point and side effects are clearer.',
      ].join('\n'),
      [
        '## User directness override',
        '- If the user explicitly asks for speed or direct action, lower planning and exploration intensity.',
      ].join('\n'),
      [
        '## Internal continuity',
        '- Keep compact internal summaries between tool calls.',
      ].join('\n'),
    ])
  })

  test('returns null when no provider guidance sections are supplied', () => {
    expect(
      buildProviderAgentPrompt({
        providerLabel: 'OpenAI',
      } as any),
    ).toBeNull()
  })
})
