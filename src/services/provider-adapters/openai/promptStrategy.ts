import type { SystemPrompt } from '../../../utils/systemPromptType.js'
import { buildProviderAgentPrompt } from '../context/buildProviderAgentPrompt.js'
import { buildProviderEnvironmentContext } from '../context/buildProviderEnvironmentContext.js'
import { buildProviderSystemPrompt } from '../context/buildProviderSystemPrompt.js'

type BuildOpenAIPromptStrategyOptions = {
  model: string
  systemPrompt: SystemPrompt
}

const CLAUDE_PRODUCT_LINE_PATTERNS = [
  /Anthropic's official CLI for Claude/i,
  /Get help with using Claude Code/i,
  /To give feedback, users should/i,
  /Claude Code is available as a CLI/i,
  /Fast mode for Claude Code uses/i,
  /The most recent Claude model family is/i,
] as const

function shouldStripClaudeProductLine(line: string): boolean {
  const trimmedLine = line.trim()
  return CLAUDE_PRODUCT_LINE_PATTERNS.some(pattern => pattern.test(trimmedLine))
}

function isGPT5FamilyModel(model: string): boolean {
  return model.toLowerCase().includes('gpt-5')
}

export function buildOpenAIPromptStrategy({
  model,
  systemPrompt,
}: BuildOpenAIPromptStrategyOptions): SystemPrompt {
  const planningGuidance = isGPT5FamilyModel(model)
    ? 'For GPT-5 family models, make a short execution plan before the first tool call unless the task is trivial.'
    : 'Make a short execution plan before the first tool call unless the task is trivial.'

  const environmentContext = buildProviderEnvironmentContext({
    systemPrompt,
    shouldStripLine: shouldStripClaudeProductLine,
  })

  const agentPrompt = buildProviderAgentPrompt({
    providerLabel: 'OpenAI',
    taskGradingGuidance: {
      nonSimpleTaskFlow: [
        planningGuidance,
        'Search until the implementation point, likely dependencies, side effects, and the minimum verification path are clearer.',
        'Only edit after the implementation point and likely side effects are clearer.',
      ],
      simpleTaskCriteria: ['single-file', 'small change', 'explicit target'],
      simpleTaskDirective:
        'Simple tasks may proceed directly with minimal planning and exploration.',
    },
    directnessGuidance:
      'If the user explicitly asks for speed or direct action, lower planning and exploration intensity.',
    continuityGuidance:
      'Keep compact internal summaries between tool calls. Each summary should capture the current objective, confirmed implementation points, open questions, and the next step.',
  })

  return buildProviderSystemPrompt({
    systemPrompt,
    environmentContext,
    agentPrompt,
    shouldStripLine: shouldStripClaudeProductLine,
  })
}
