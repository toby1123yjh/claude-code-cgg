type BuildProviderAgentPromptOptions = {
  providerLabel: string
  planningGuidance?: string | null
  coordinationGuidance?: string | null
  taskGradingGuidance?:
    | {
        simpleTaskCriteria: string[]
        simpleTaskDirective?: string | null
        nonSimpleTaskFlow: string[]
      }
    | null
  directnessGuidance?: string | null
  continuityGuidance?: string | null
}

function buildTaskGradingBlock(taskGradingGuidance: {
  simpleTaskCriteria: string[]
  simpleTaskDirective?: string | null
  nonSimpleTaskFlow: string[]
}): string {
  const lines = ['## Task grading']

  if (taskGradingGuidance.simpleTaskCriteria.length > 0) {
    lines.push(
      `- Treat a task as simple only if it is: ${taskGradingGuidance.simpleTaskCriteria.join(', ')}.`,
    )
  }

  if (taskGradingGuidance.simpleTaskDirective) {
    lines.push(`- ${taskGradingGuidance.simpleTaskDirective}`)
  }

  if (taskGradingGuidance.nonSimpleTaskFlow.length > 0) {
    lines.push('- For non-simple tasks:')
    lines.push(
      ...taskGradingGuidance.nonSimpleTaskFlow.map(item => `  - ${item}`),
    )
  }

  return lines.join('\n')
}

export function buildProviderAgentPrompt({
  providerLabel,
  planningGuidance,
  coordinationGuidance,
  taskGradingGuidance,
  directnessGuidance,
  continuityGuidance,
}: BuildProviderAgentPromptOptions): string[] | null {
  const blocks = [
    '# Provider runtime guidance\n' +
      `You are running through the ${providerLabel} provider path.`,
  ]

  if (taskGradingGuidance) {
    blocks.push(buildTaskGradingBlock(taskGradingGuidance))
  } else {
    const legacyGuidance = [planningGuidance, coordinationGuidance].filter(
      Boolean,
    )
    if (legacyGuidance.length > 0) {
      blocks.push(
        ['## Planning and coordination', ...legacyGuidance.map(item => `- ${item}`)].join(
          '\n',
        ),
      )
    }
  }

  if (directnessGuidance) {
    blocks.push(
      ['## User directness override', `- ${directnessGuidance}`].join('\n'),
    )
  }

  const continuity = continuityGuidance ?? coordinationGuidance
  if (continuityGuidance || (taskGradingGuidance && continuity)) {
    blocks.push(['## Internal continuity', `- ${continuity}`].join('\n'))
  }

  if (blocks.length === 1) {
    return null
  }

  return blocks
}
