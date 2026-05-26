import type { BetaToolUnion } from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'

export function filterProviderToolSchemas(
  tools: BetaToolUnion[],
): BetaToolUnion[] {
  return tools.filter(tool => {
    const toolType = (tool as unknown as { type?: string }).type
    return tool.type === 'custom' || !('type' in tool) || toolType !== 'server'
  })
}

export function sanitizeProviderJsonSchema(
  schema: Record<string, unknown>,
): Record<string, unknown> {
  if (!schema || typeof schema !== 'object') return schema

  const result = { ...schema }

  if ('const' in result) {
    result.enum = [result.const]
    delete result.const
  }

  const objectKeys = [
    'properties',
    'definitions',
    '$defs',
    'patternProperties',
  ] as const
  for (const key of objectKeys) {
    const nested = result[key]
    if (nested && typeof nested === 'object') {
      const sanitized: Record<string, unknown> = {}
      for (const [nestedKey, value] of Object.entries(
        nested as Record<string, unknown>,
      )) {
        sanitized[nestedKey] =
          value && typeof value === 'object'
            ? sanitizeProviderJsonSchema(value as Record<string, unknown>)
            : value
      }
      result[key] = sanitized
    }
  }

  const singleKeys = [
    'items',
    'additionalProperties',
    'not',
    'if',
    'then',
    'else',
    'contains',
    'propertyNames',
  ] as const
  for (const key of singleKeys) {
    const nested = result[key]
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      result[key] = sanitizeProviderJsonSchema(
        nested as Record<string, unknown>,
      )
    }
  }

  const arrayKeys = ['anyOf', 'oneOf', 'allOf'] as const
  for (const key of arrayKeys) {
    const nested = result[key]
    if (Array.isArray(nested)) {
      result[key] = nested.map(item =>
        item && typeof item === 'object'
          ? sanitizeProviderJsonSchema(item as Record<string, unknown>)
          : item,
      )
    }
  }

  return result
}
