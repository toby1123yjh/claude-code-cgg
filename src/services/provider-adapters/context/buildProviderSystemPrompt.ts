import type { SystemPrompt } from '../../../utils/systemPromptType.js'

type BuildProviderSystemPromptOptions = {
  systemPrompt: SystemPrompt
  environmentContext?: string | null
  agentPrompt?: string | string[] | null
  shouldStripLine?: (line: string) => boolean
}

function filterPromptBlock(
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

export function buildProviderSystemPrompt({
  systemPrompt,
  environmentContext,
  agentPrompt,
  shouldStripLine,
}: BuildProviderSystemPromptOptions): SystemPrompt {
  const blocks: string[] = []
  const agentPromptBlocks = Array.isArray(agentPrompt)
    ? agentPrompt
    : agentPrompt
      ? [agentPrompt]
      : []

  for (const originalBlock of systemPrompt) {
    const block =
      environmentContext !== undefined &&
      originalBlock.startsWith('# Environment')
        ? environmentContext
        : originalBlock

    const filteredBlock = filterPromptBlock(block, shouldStripLine)
    if (filteredBlock) {
      blocks.push(filteredBlock)
    }
  }

  for (const block of agentPromptBlocks) {
    const filteredBlock = filterPromptBlock(block, shouldStripLine)
    if (filteredBlock) {
      blocks.push(filteredBlock)
    }
  }

  return blocks
}
