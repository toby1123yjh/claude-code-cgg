import { asSystemPrompt, type SystemPrompt } from '../../../utils/systemPromptType.js'
import { isGeminiMainSessionTargetModel } from './modelMapping.js'

const MAIN_SESSION_ADDENDUM = [
  'Plan before acting when the task spans multiple steps.',
  'Use tools deliberately.',
  'Keep advancing until the task is actually done.',
  'Preserve constraints and prior findings across turns.',
].join('\n')

const AGENTIC_ADDENDUM = [
  'You are operating inside an agentic workflow.',
  'Do not reset your plan when work is still in progress.',
].join('\n')

export function buildGeminiSystemPrompt(input: {
  model: string
  querySource: string
  agentId?: string
  systemPrompt: SystemPrompt
}): SystemPrompt {
  if (!isGeminiMainSessionTargetModel(input.model)) {
    return input.systemPrompt
  }

  const extras = [MAIN_SESSION_ADDENDUM]
  if (input.querySource.startsWith('agent:') || input.agentId) {
    extras.push(AGENTIC_ADDENDUM)
  }

  return asSystemPrompt([...input.systemPrompt, ...extras])
}
