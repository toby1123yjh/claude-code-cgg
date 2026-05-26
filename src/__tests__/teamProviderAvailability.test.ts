import { afterEach, describe, expect, test } from 'bun:test'
import { getEmptyToolPermissionContext } from '../Tool'
import { getTools } from '../tools'
import { isToolSearchEnabled } from '../utils/toolSearch'
import { isDeferredTool, TOOL_SEARCH_TOOL_NAME } from '@claude-code-best/builtin-tools/tools/ToolSearchTool/prompt.js'

const originalEnv = {
  CLAUDE_CODE_USE_OPENAI: process.env.CLAUDE_CODE_USE_OPENAI,
  CLAUDE_CODE_USE_GEMINI: process.env.CLAUDE_CODE_USE_GEMINI,
  OPENAI_MODEL: process.env.OPENAI_MODEL,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
}

afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) {
      delete process.env[key]
    } else {
      process.env[key] = value
    }
  }
})

async function getOpenAIFirstTurnToolNames(model: string): Promise<string[]> {
  const tools = getTools(getEmptyToolPermissionContext())
  const useToolSearch = await isToolSearchEnabled(
    model,
    tools,
    async () => getEmptyToolPermissionContext(),
    [],
    'team-provider-test',
  )

  const deferredToolNames = new Set<string>()
  if (useToolSearch) {
    for (const tool of tools) {
      if (isDeferredTool(tool)) deferredToolNames.add(tool.name)
    }
  }

  return tools
    .filter(tool => {
      if (!useToolSearch) return true
      if (!deferredToolNames.has(tool.name)) return true
      return tool.name === TOOL_SEARCH_TOOL_NAME
    })
    .map(tool => tool.name)
}

describe('team tools across providers', () => {
  test('OpenAI first turn includes team tools', async () => {
    process.env.CLAUDE_CODE_USE_OPENAI = '1'
    delete process.env.CLAUDE_CODE_USE_GEMINI
    process.env.OPENAI_MODEL = 'gpt-5.4'

    const toolNames = await getOpenAIFirstTurnToolNames(process.env.OPENAI_MODEL)

    expect(toolNames).toContain('TeamCreate')
    expect(toolNames).toContain('TeamDelete')
    expect(toolNames).toContain('SendMessage')
  })

  test('Gemini request tool set includes team tools', () => {
    process.env.CLAUDE_CODE_USE_GEMINI = '1'
    delete process.env.CLAUDE_CODE_USE_OPENAI
    process.env.GEMINI_MODEL = 'gemini-3.1-pro-preview'

    const toolNames = getTools(getEmptyToolPermissionContext()).map(
      tool => tool.name,
    )

    expect(toolNames).toContain('TeamCreate')
    expect(toolNames).toContain('TeamDelete')
    expect(toolNames).toContain('SendMessage')
  })
})
