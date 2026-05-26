export type NormalizedProviderToolChoice =
  | { type: 'auto' }
  | { type: 'required' }
  | { name: string; type: 'tool' }

export function buildProviderToolChoice(
  toolChoice: unknown,
): NormalizedProviderToolChoice | undefined {
  if (!toolChoice || typeof toolChoice !== 'object') return undefined

  const normalizedToolChoice = toolChoice as Record<string, unknown>
  switch (normalizedToolChoice.type) {
    case 'auto':
      return { type: 'auto' }
    case 'any':
      return { type: 'required' }
    case 'tool':
      return {
        type: 'tool',
        name: normalizedToolChoice.name as string,
      }
    default:
      return undefined
  }
}
