import type { AssistantMessage, UserMessage } from '../../../types/message.js'

function startsNewUserTurn(message: UserMessage): boolean {
  const content = message.message.content
  if (typeof content === 'string') {
    return content.length > 0
  }

  if (!Array.isArray(content)) {
    return false
  }

  return content.some(
    block =>
      typeof block === 'string' ||
      (block &&
        typeof block === 'object' &&
        'type' in block &&
        block.type !== 'tool_result'),
  )
}

function isBeforeAnyTurnBoundary(index: number, boundaries: Set<number>): boolean {
  for (const boundary of boundaries) {
    if (index < boundary) {
      return true
    }
  }

  return false
}

function stripThinkingBlocksFromAssistant(
  message: AssistantMessage,
): AssistantMessage {
  const content = message.message.content
  if (!Array.isArray(content)) {
    return message
  }

  return {
    ...message,
    message: {
      ...message.message,
      content: content.filter(
        block =>
          typeof block === 'string' ||
          !block ||
          typeof block !== 'object' ||
          !('type' in block) ||
          block.type !== 'thinking',
      ),
    },
  }
}

export function stripStaleGeminiThoughts(
  messages: (UserMessage | AssistantMessage)[],
): (UserMessage | AssistantMessage)[] {
  const turnBoundaries = new Set<number>()
  let hasSeenAssistant = false

  for (let index = 0; index < messages.length; index++) {
    const message = messages[index]
    if (message.type === 'assistant') {
      hasSeenAssistant = true
      continue
    }

    if (hasSeenAssistant && startsNewUserTurn(message)) {
      turnBoundaries.add(index)
    }
  }

  if (turnBoundaries.size === 0) {
    return messages
  }

  return messages.map((message, index) => {
    if (
      message.type === 'assistant' &&
      isBeforeAnyTurnBoundary(index, turnBoundaries)
    ) {
      return stripThinkingBlocksFromAssistant(message)
    }

    return message
  })
}
