import type { BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'

export type NormalizedProviderToolResult = {
  toolCallId: string
  content: string
  isError: boolean
}

export function getProviderToolResultText(
  block: BetaToolResultBlockParam,
): string {
  if (typeof block.content === 'string') {
    return block.content
  }

  if (!Array.isArray(block.content)) {
    return ''
  }

  return block.content
    .map(contentItem => {
      if (typeof contentItem === 'string') return contentItem
      if ('text' in contentItem && typeof contentItem.text === 'string') {
        return contentItem.text
      }
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

export function normalizeProviderToolResult(
  block: BetaToolResultBlockParam,
): NormalizedProviderToolResult {
  return {
    toolCallId: block.tool_use_id,
    content: getProviderToolResultText(block),
    isError: block.is_error === true,
  }
}
