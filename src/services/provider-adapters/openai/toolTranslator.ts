import type {
  BetaToolResultBlockParam,
  BetaToolUnion,
} from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import { jsonSchema, type ToolChoice, type ToolSet } from 'ai'
import type { ChatCompletionTool } from 'openai/resources/chat/completions/completions.mjs'
import { buildProviderToolChoice } from '../tools/buildProviderToolChoice.js'
import {
  filterProviderToolSchemas,
  sanitizeProviderJsonSchema,
} from '../tools/buildProviderToolSchemas.js'
import {
  normalizeProviderToolResult,
  type NormalizedProviderToolResult,
} from '../tools/normalizeProviderToolResult.js'

const SEARCH_LIKE_TOOL_NAME = /(search|grep|read|find|list)/i
const EXEC_LIKE_TOOL_NAME = /(exec|bash|test|run|lint|command)/i
const PATH_LINE_PATTERN =
  /\b(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]+(?::\d+)?\b/

function shapeSearchLikeToolResult(content: string): string {
  return content
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => (PATH_LINE_PATTERN.test(line) ? `match: ${line}` : line))
    .join('\n')
}

function shapeExecLikeToolResult(content: string): string {
  const lines = content
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
  const exitLineIndex = lines.findIndex(line =>
    /exit (?:code|status) \d+/i.test(line),
  )

  if (exitLineIndex === -1) {
    return content
  }

  const exitMatch = lines[exitLineIndex]?.match(/exit (?:code|status) (\d+)/i)
  if (!exitMatch) {
    return content
  }

  const stderrLines = lines.filter((_, index) => index !== exitLineIndex)
  return [
    `exit code: ${exitMatch[1]}`,
    ...(stderrLines.length > 0 ? ['stderr:', ...stderrLines] : []),
  ].join('\n')
}

function getToolSchema(tool: BetaToolUnion): {
  description: string
  inputSchema: Record<string, unknown>
  name: string
} {
  const anyTool = tool as unknown as Record<string, unknown>
  return {
    name: (anyTool.name as string) || '',
    description: (anyTool.description as string) || '',
    inputSchema: (anyTool.input_schema as
      | Record<string, unknown>
      | undefined) || {
      properties: {},
      type: 'object',
    },
  }
}

export function buildOpenAIToolSchemas(
  tools: BetaToolUnion[],
): ChatCompletionTool[] {
  return filterProviderToolSchemas(tools).map(tool => {
    const { description, inputSchema, name } = getToolSchema(tool)

    return {
      type: 'function',
      function: {
        name,
        description,
        parameters: sanitizeProviderJsonSchema(inputSchema),
      },
    } satisfies ChatCompletionTool
  })
}

export function buildOpenAIToolSet(tools: BetaToolUnion[]): ToolSet {
  return Object.fromEntries(
    filterProviderToolSchemas(tools).map(tool => {
      const { description, inputSchema, name } = getToolSchema(tool)

      return [
        name,
        {
          description,
          inputSchema: jsonSchema(sanitizeProviderJsonSchema(inputSchema)),
        },
      ]
    }),
  ) as ToolSet
}

export function buildOpenAIToolChoice(
  toolChoice: unknown,
): ToolChoice<Record<string, unknown>> | undefined {
  const normalizedToolChoice = buildProviderToolChoice(toolChoice)
  if (!normalizedToolChoice) {
    return undefined
  }

  switch (normalizedToolChoice.type) {
    case 'auto':
      return 'auto'
    case 'required':
      return 'required'
    case 'tool':
      return {
        type: 'tool',
        toolName: normalizedToolChoice.name,
      }
  }
}

export function buildOpenAIChatToolChoice(toolChoice: unknown):
  | string
  | {
      type: 'function'
      function: { name: string }
    }
  | undefined {
  const normalizedToolChoice = buildProviderToolChoice(toolChoice)
  if (!normalizedToolChoice) {
    return undefined
  }

  switch (normalizedToolChoice.type) {
    case 'auto':
      return 'auto'
    case 'required':
      return 'required'
    case 'tool':
      return {
        type: 'function',
        function: { name: normalizedToolChoice.name },
      }
  }
}

export function normalizeOpenAIToolResult(
  block: BetaToolResultBlockParam,
  toolName?: string,
): NormalizedProviderToolResult {
  const normalized = normalizeProviderToolResult(block)

  if (toolName && SEARCH_LIKE_TOOL_NAME.test(toolName)) {
    return {
      ...normalized,
      content: shapeSearchLikeToolResult(normalized.content),
    }
  }

  if (toolName && EXEC_LIKE_TOOL_NAME.test(toolName)) {
    return {
      ...normalized,
      content: shapeExecLikeToolResult(normalized.content),
    }
  }

  return normalized
}
