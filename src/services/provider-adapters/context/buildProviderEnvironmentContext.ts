import type { SystemPrompt } from '../../../utils/systemPromptType.js'

type BuildProviderEnvironmentContextOptions = {
  systemPrompt: SystemPrompt
  shouldStripLine?: (line: string) => boolean
}

function normalizePromptBlock(
  block: string,
  shouldStripLine?: (line: string) => boolean,
): string | null {
  const filteredLines = block
    .split('\n')
    .filter(line => !shouldStripLine?.(line))

  const normalized = filteredLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return normalized.length > 0 ? normalized : null
}

export function buildProviderEnvironmentContext({
  systemPrompt,
  shouldStripLine,
}: BuildProviderEnvironmentContextOptions): string | null {
  const environmentBlock = systemPrompt.find(block =>
    block.startsWith('# Environment'),
  )
  if (!environmentBlock) {
    return null
  }

  return normalizePromptBlock(environmentBlock, shouldStripLine)
}
