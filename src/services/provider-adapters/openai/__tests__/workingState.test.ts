import { describe, expect, test } from 'bun:test'
import { deriveOpenAIWorkingState } from '../workingState'

describe('deriveOpenAIWorkingState', () => {
  test('derives confirmed paths, unresolved questions, and next-step hints', () => {
    const state = deriveOpenAIWorkingState([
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
                'Confirmed implementation point: src/foo.ts',
                'Need the write path?',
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
              content: 'src/bar.ts:8 foo()',
              tool_use_id: 'tool-1',
              type: 'tool_result',
            },
          ],
        },
        type: 'user',
      },
    ] as any)

    expect(state).toEqual({
      activeConstraints: ['Direct action requested; keep planning minimal.'],
      confirmedPaths: ['src/foo.ts', 'src/bar.ts'],
      currentObjective: 'Update src/foo.ts and src/bar.ts to use the shared helper.',
      nextStepHint: 'Inspect call sites.',
      phase: 'explore',
      recentToolName: 'code_search',
      recentToolOutcome: 'code_search returned matches in src/bar.ts.',
      unresolvedQuestions: ['Need the write path?'],
      verificationTarget: null,
    })
  })

  test('derives exec-failure continuation hints from recent tool exchange', () => {
    const state = deriveOpenAIWorkingState([
      {
        message: {
          content: 'Run npm test and fix the failure.',
        },
        type: 'user',
      },
      {
        message: {
          content: [
            {
              id: 'tool-1',
              input: { command: 'npm test' },
              name: 'Bash',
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
              content: 'Command failed with exit code 1\npermission denied',
              tool_use_id: 'tool-1',
              type: 'tool_result',
            },
          ],
        },
        type: 'user',
      },
    ] as any)

    expect(state).toEqual({
      activeConstraints: [],
      confirmedPaths: [],
      currentObjective: 'Run npm test and fix the failure.',
      nextStepHint: 'Inspect the command output, fix the failure, then rerun the command.',
      phase: null,
      recentToolName: 'Bash',
      recentToolOutcome: 'Bash failed with exit code 1.',
      unresolvedQuestions: [],
      verificationTarget: null,
    })
  })

  test('sets verify target after an edit is applied', () => {
    const state = deriveOpenAIWorkingState([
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
    ] as any)

    expect(state).toEqual({
      activeConstraints: [],
      confirmedPaths: ['src/foo.ts'],
      currentObjective: 'Update src/foo.ts to use the new helper.',
      nextStepHint: 'Run a focused verification for src/foo.ts before moving on.',
      phase: 'verify',
      recentToolName: 'Edit',
      recentToolOutcome: 'Edit updated src/foo.ts.',
      unresolvedQuestions: [],
      verificationTarget: 'src/foo.ts',
    })
  })

  test('keeps search misses in explore mode instead of implying completion', () => {
    const state = deriveOpenAIWorkingState([
      {
        message: {
          content: 'Find where missing_symbol is implemented across the repo.',
        },
        type: 'user',
      },
      {
        message: {
          content: [
            {
              id: 'tool-1',
              input: { query: 'missing_symbol' },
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
              content: 'No matches found',
              tool_use_id: 'tool-1',
              type: 'tool_result',
            },
          ],
        },
        type: 'user',
      },
    ] as any)

    expect(state).toEqual({
      activeConstraints: [],
      confirmedPaths: [],
      currentObjective: 'Find where missing_symbol is implemented across the repo.',
      nextStepHint: 'Broaden or adjust the search before editing.',
      phase: 'explore',
      recentToolName: 'code_search',
      recentToolOutcome: 'code_search found no matches.',
      unresolvedQuestions: [],
      verificationTarget: null,
    })
  })

  test('returns null when no working-state signals are available', () => {
    expect(
      deriveOpenAIWorkingState([
        {
          message: {
            content: [{ text: 'hello', type: 'text' }],
          },
          type: 'user',
        },
      ] as any),
    ).toBeNull()
  })

  test('ignores plain user questions without assistant or tool-result signals', () => {
    expect(
      deriveOpenAIWorkingState([
        {
          message: {
            content: [
              { text: 'what is this?', type: 'text' },
              {
                source: {
                  data: 'iVBORw0KGgo=',
                  media_type: 'image/png',
                  type: 'base64',
                },
                type: 'image',
              },
            ],
          },
          type: 'user',
        },
      ] as any),
    ).toBeNull()
  })
})
