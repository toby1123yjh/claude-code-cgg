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

const actualSettingsModule = await import('../../../utils/settings/settings.ts')

mock.module('../../../utils/settings/settings.js', () => ({
  ...actualSettingsModule,
  getInitialSettings: () => ({}),
}))

const { buildTool, getEmptyToolPermissionContext } = await import(
  '../../../Tool'
)
const { resetStateForTests, setCwdState, setIsInteractive } = await import(
  '../../../bootstrap/state'
)
const { getSystemPrompt, getUnameSR } = await import(
  '../../../constants/prompts'
)
const { toolToAPISchema } = await import('../../../utils/api')

const testCwd = join(tmpdir(), 'claude-code-provider-adapter-anthropic-safety')
mkdirSync(testCwd, { recursive: true })

function normalizePrompt(prompt: string[]): string {
  return prompt
    .join('\n\n')
    .replaceAll(testCwd, '<cwd>')
    .replaceAll(getUnameSR(), '<os_version>')
}

function normalizeSnapshotValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeSnapshotValue)
  }
  if (typeof value === 'function') {
    return '<function>'
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        normalizeSnapshotValue(nestedValue),
      ]),
    )
  }
  return value
}

function createRepresentativeTool() {
  return buildTool({
    name: 'RepresentativeTool',
    description: async () =>
      'Representative tool for provider adapter safety tests',
    prompt: async () =>
      'Use RepresentativeTool when you need a stable tool schema',
    inputSchema: z.object({
      query: z.string().describe('Search query'),
      limit: z.number().int().min(1).max(20).optional(),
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

describe('Anthropic safety baseline', () => {
  beforeEach(() => {
    resetStateForTests()
    setIsInteractive(true)
    setCwdState(testCwd)
  })

  test('firstParty system prompt stays unchanged', async () => {
    const prompt = await getSystemPrompt(
      [createRepresentativeTool()],
      'claude-sonnet-4-6',
    )

    expect(normalizePrompt(prompt)).toMatchSnapshot()
  })

  test('firstParty tool schema stays unchanged', async () => {
    const tool = createRepresentativeTool()
    const schema = await toolToAPISchema(tool, {
      getToolPermissionContext: async () => getEmptyToolPermissionContext(),
      tools: [tool],
      agents: [],
      model: 'claude-sonnet-4-6',
    })

    expect(normalizeSnapshotValue(schema)).toMatchSnapshot()
  })
})
