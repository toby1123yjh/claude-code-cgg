import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { mkdirSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { z } from 'zod/v4'

process.env.ANTHROPIC_API_KEY = 'test-key'
process.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY = '1'
process.env.CLAUDE_CODE_OVERRIDE_DATE = '2026-04-22'
process.env.SHELL = '/bin/bash'
;(globalThis as any).MACRO = {
  ISSUES_EXPLAINER: '',
  VERSION: 'test',
}

const actualSettingsModule = await import(
  '../../../../utils/settings/settings.ts'
)

mock.module('../../../../utils/settings/settings.js', () => ({
  ...actualSettingsModule,
  getInitialSettings: () => ({}),
}))

const { buildTool } = await import('../../../../Tool')
const { resetStateForTests, setCwdState, setIsInteractive } = await import(
  '../../../../bootstrap/state'
)
const { getSystemPrompt, getUnameSR } = await import(
  '../../../../constants/prompts'
)
const { buildOpenAIPromptStrategy } = await import('../promptStrategy')

const testCwd = join(tmpdir(), 'claude-code-provider-adapter-openai-prompt')
mkdirSync(testCwd, { recursive: true })

function normalizePrompt(prompt: string[]): string {
  return prompt
    .join('\n\n')
    .replaceAll(testCwd, '<cwd>')
    .replaceAll(getUnameSR(), '<os_version>')
}

function createRepresentativeTool() {
  return buildTool({
    name: 'RepresentativeTool',
    description: async () =>
      'Representative tool for provider adapter prompt tests',
    prompt: async () =>
      'Use RepresentativeTool when you need a stable tool schema',
    inputSchema: z.object({
      query: z.string().describe('Search query'),
    }),
    call: async () => ({ data: 'ok' }),
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    maxResultSizeChars: 10_000,
    mapToolResultToToolResultBlockParam: (
      content: string,
      toolUseID: string,
    ) => ({
      type: 'tool_result' as const,
      tool_use_id: toolUseID,
      content,
    }),
    renderToolUseMessage: () => null,
  })
}

describe('buildOpenAIPromptStrategy', () => {
  beforeEach(() => {
    resetStateForTests()
    setIsInteractive(true)
    setCwdState(testCwd)
  })

  test('omits Claude product-specific guidance and adds GPT-5 planning guidance', async () => {
    const basePrompt = await getSystemPrompt(
      [createRepresentativeTool()],
      'claude-sonnet-4-6',
    )

    const prompt = buildOpenAIPromptStrategy({
      model: 'gpt-5.4',
      systemPrompt: basePrompt,
    })
    const text = normalizePrompt(prompt)

    expect(text).not.toContain("Anthropic's official CLI for Claude")
    expect(text).not.toContain('Claude Code is available as a CLI')
    expect(text).not.toContain('/help: Get help with using Claude Code')
    expect(text).toContain(
      'For GPT-5 family models, make a short execution plan before the first tool call unless the task is trivial.',
    )
    expect(text).toContain(
      'Treat a task as simple only if it is: single-file, small change, explicit target.',
    )
    expect(text).toContain(
      'Simple tasks may proceed directly with minimal planning and exploration.',
    )
    expect(text).toContain(
      'For non-simple tasks:',
    )
    expect(text).toContain(
      'If the user explicitly asks for speed or direct action, lower planning and exploration intensity.',
    )
    expect(text).toContain(
      'Keep compact internal summaries between tool calls.',
    )
    expect(text).toMatchSnapshot()
  })
})
