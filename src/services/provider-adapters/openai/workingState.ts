import type {
  BetaToolResultBlockParam,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages.mjs'
import type { AssistantMessage, UserMessage } from '../../../types/message.js'
import { normalizeOpenAIToolResult } from './toolTranslator.js'

export type OpenAIWorkingState = {
  activeConstraints: string[]
  confirmedPaths: string[]
  currentObjective: string | null
  nextStepHint: string | null
  phase: 'edit' | 'explore' | 'verify' | null
  recentToolName: string | null
  recentToolOutcome: string | null
  unresolvedQuestions: string[]
  verificationTarget: string | null
}

const PATH_PATTERN = /\b(?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+\.[A-Za-z0-9]+\b/g
const SEARCH_LIKE_TOOL_NAME = /(search|grep|read|find|list)/i
const EXEC_LIKE_TOOL_NAME = /(exec|bash|test|run|lint|command)/i
const EDIT_LIKE_TOOL_NAME = /(edit|write|create|delete|move|patch|replace)/i
const DIRECT_ACTION_PATTERN =
  /(directly edit|edit directly|just edit|be quick|move fast|don't analyze|do not analyze|minimal planning|without much analysis|without a long analysis|don't spend time on a long analysis|do not spend time on a long analysis)/i

type RecentToolExchange = {
  normalizedContent: string
  toolName: string
}

type UserExecutionBrief = {
  activeConstraints: string[]
  currentObjective: string | null
}

function extractTextFragments(
  messages: (UserMessage | AssistantMessage)[],
): string[] {
  const fragments: string[] = []

  for (const message of messages) {
    const content = message.message?.content

    if (typeof content === 'string') {
      if (message.type === 'assistant') {
        fragments.push(content)
      }
      continue
    }

    if (!Array.isArray(content)) {
      continue
    }

    for (const block of content) {
      if (typeof block === 'string') {
        if (message.type === 'assistant') {
          fragments.push(block)
        }
        continue
      }

      if (
        block.type === 'tool_result' &&
        typeof block.content === 'string'
      ) {
        fragments.push(block.content)
        continue
      }

      if (
        message.type === 'assistant' &&
        block.type === 'text' &&
        typeof block.text === 'string'
      ) {
        fragments.push(block.text)
        continue
      }

      if (
        message.type === 'assistant' &&
        block.type === 'thinking' &&
        typeof (block as Record<string, unknown>).thinking === 'string'
      ) {
        fragments.push((block as Record<string, unknown>).thinking as string)
      }
    }
  }

  return fragments
}

function extractPaths(text: string): string[] {
  return Array.from(text.matchAll(PATH_PATTERN), match => match[0]!)
}

function uniquePush(target: string[], value: string) {
  if (!target.includes(value)) {
    target.push(value)
  }
}

function extractExitCode(text: string): string | null {
  const match = text.match(/exit (?:code|status)[: ]+(\d+)/i)
  return match?.[1] ?? null
}

function extractPrimaryPath(text: string): string | null {
  return extractPaths(text)[0] ?? null
}

function extractVisibleUserTexts(
  messages: (UserMessage | AssistantMessage)[],
): string[] {
  const texts: string[] = []

  for (const message of messages) {
    if (message.type !== 'user') {
      continue
    }

    const content = message.message?.content
    if (typeof content === 'string') {
      const trimmed = content.trim()
      if (trimmed) {
        texts.push(trimmed)
      }
      continue
    }

    if (!Array.isArray(content)) {
      continue
    }

    const text = content
      .flatMap(block => {
        if (typeof block === 'string') {
          return [block]
        }
        if (block.type === 'text' && typeof block.text === 'string') {
          return [block.text]
        }
        return []
      })
      .join('\n')
      .trim()

    if (text) {
      texts.push(text)
    }
  }

  return texts
}

function splitIntoClauses(text: string): string[] {
  return text
    .split('\n')
    .flatMap(line => line.split(/(?<=[.!?])\s+/))
    .map(line => line.trim())
    .filter(Boolean)
}

function isConstraintClause(clause: string): boolean {
  return DIRECT_ACTION_PATTERN.test(clause)
}

function deriveUserExecutionBrief(
  messages: (UserMessage | AssistantMessage)[],
): UserExecutionBrief {
  const visibleUserTexts = extractVisibleUserTexts(messages)
  const activeConstraints: string[] = []

  for (const text of visibleUserTexts) {
    if (
      DIRECT_ACTION_PATTERN.test(text) &&
      !activeConstraints.includes(
        'Direct action requested; keep planning minimal.',
      )
    ) {
      activeConstraints.push('Direct action requested; keep planning minimal.')
    }
  }

  const latestVisibleUserText = visibleUserTexts.at(-1) ?? null
  if (!latestVisibleUserText) {
    return {
      activeConstraints,
      currentObjective: null,
    }
  }

  const objectiveClause =
    splitIntoClauses(latestVisibleUserText).find(
      clause => !isConstraintClause(clause),
    ) ?? null

  return {
    activeConstraints,
    currentObjective: objectiveClause,
  }
}

function extractRecentToolExchange(
  messages: (UserMessage | AssistantMessage)[],
): RecentToolExchange | null {
  const toolNameById = new Map<string, string>()
  let recentExchange: RecentToolExchange | null = null

  for (const message of messages) {
    const content = message.message?.content
    if (!Array.isArray(content)) {
      continue
    }

    if (message.type === 'assistant') {
      for (const block of content) {
        if (
          typeof block === 'object' &&
          block !== null &&
          block.type === 'tool_use'
        ) {
          const toolUse = block as BetaToolUseBlock
          toolNameById.set(toolUse.id, toolUse.name)
        }
      }
      continue
    }

    for (const block of content) {
      if (
        typeof block !== 'object' ||
        block === null ||
        block.type !== 'tool_result'
      ) {
        continue
      }

      const toolResult = block as BetaToolResultBlockParam
      const toolName = toolNameById.get(toolResult.tool_use_id)
      if (!toolName) {
        continue
      }
      const normalized = normalizeOpenAIToolResult(toolResult, toolName)
      recentExchange = {
        normalizedContent: normalized.content.trim(),
        toolName,
      }
    }
  }

  return recentExchange
}

function summarizeRecentToolExchange(exchange: RecentToolExchange): {
  nextStepHint: string
  phase: OpenAIWorkingState['phase']
  recentToolName: string
  recentToolOutcome: string
  verificationTarget: string | null
} {
  const { normalizedContent, toolName } = exchange
  const primaryPath = extractPrimaryPath(normalizedContent)

  if (SEARCH_LIKE_TOOL_NAME.test(toolName)) {
    if (/No matches found|No files found/i.test(normalizedContent)) {
      return {
        nextStepHint: 'Broaden or adjust the search before editing.',
        phase: 'explore',
        recentToolName: toolName,
        recentToolOutcome: `${toolName} found no matches.`,
        verificationTarget: null,
      }
    }

    return {
      nextStepHint: primaryPath
        ? `Inspect ${primaryPath} before editing.`
        : 'Inspect the returned results before editing.',
      phase: 'explore',
      recentToolName: toolName,
      recentToolOutcome: primaryPath
        ? `${toolName} returned matches in ${primaryPath}.`
        : `${toolName} returned relevant results.`,
      verificationTarget: null,
    }
  }

  if (EXEC_LIKE_TOOL_NAME.test(toolName)) {
    const exitCode = extractExitCode(normalizedContent)
    if (exitCode && exitCode !== '0') {
      return {
        nextStepHint:
          'Inspect the command output, fix the failure, then rerun the command.',
        phase: null,
        recentToolName: toolName,
        recentToolOutcome: `${toolName} failed with exit code ${exitCode}.`,
        verificationTarget: null,
      }
    }

    if (exitCode === '0') {
      return {
        nextStepHint:
          'Use the command result to decide the next focused verification or summarize the outcome.',
        phase: null,
        recentToolName: toolName,
        recentToolOutcome: `${toolName} completed successfully.`,
        verificationTarget: null,
      }
    }

    return {
      nextStepHint: 'Inspect the command output before deciding the next step.',
      phase: null,
      recentToolName: toolName,
      recentToolOutcome: `${toolName} returned command output.`,
      verificationTarget: null,
    }
  }

  if (EDIT_LIKE_TOOL_NAME.test(toolName)) {
    if (/has been updated|successfully replaced/i.test(normalizedContent)) {
      return {
        nextStepHint: primaryPath
          ? `Run a focused verification for ${primaryPath} before moving on.`
          : 'Run a focused verification before moving on.',
        phase: 'verify',
        recentToolName: toolName,
        recentToolOutcome: primaryPath
          ? `${toolName} updated ${primaryPath}.`
          : `${toolName} applied the requested edit.`,
        verificationTarget: primaryPath,
      }
    }

    if (
      /no changes|did not apply|not found|modified since read|unexpectedly modified/i.test(
        normalizedContent,
      )
    ) {
      return {
        nextStepHint: 'Re-read the target and adjust the edit before retrying.',
        phase: 'explore',
        recentToolName: toolName,
        recentToolOutcome: `${toolName} did not apply the requested change.`,
        verificationTarget: null,
      }
    }
  }

  return {
    nextStepHint: 'Use the latest tool result to choose the next focused step.',
    phase: null,
    recentToolName: toolName,
    recentToolOutcome: `${toolName} returned new information.`,
    verificationTarget: null,
  }
}

export function deriveOpenAIWorkingState(
  messages: (UserMessage | AssistantMessage)[],
): OpenAIWorkingState | null {
  const fragments = extractTextFragments(messages)
  const activeConstraints: string[] = []
  const confirmedPaths: string[] = []
  let currentObjective: string | null = null
  const unresolvedQuestions: string[] = []
  let nextStepHint: string | null = null
  let phase: OpenAIWorkingState['phase'] = null
  let recentToolName: string | null = null
  let recentToolOutcome: string | null = null
  let verificationTarget: string | null = null

  for (const fragment of fragments) {
    for (const rawLine of fragment.split('\n')) {
      const line = rawLine.trim()
      if (!line) continue

      if (line.startsWith('Confirmed implementation point:')) {
        for (const path of extractPaths(line)) {
          uniquePush(confirmedPaths, path)
        }
        continue
      }

      if (line.startsWith('Next step:')) {
        nextStepHint = line.replace(/^Next step:\s*/, '').trim() || null
        continue
      }

      if (line.startsWith('Phase:')) {
        const normalizedPhase = line
          .replace(/^Phase:\s*/, '')
          .trim()
          .toLowerCase()
        if (
          normalizedPhase === 'explore' ||
          normalizedPhase === 'edit' ||
          normalizedPhase === 'verify'
        ) {
          phase = normalizedPhase
        }
        continue
      }

      if (line.endsWith('?')) {
        uniquePush(unresolvedQuestions, line)
        continue
      }

      for (const path of extractPaths(line)) {
        uniquePush(confirmedPaths, path)
      }
    }
  }

  const recentToolExchange = extractRecentToolExchange(messages)
  if (recentToolExchange) {
    const userExecutionBrief = deriveUserExecutionBrief(messages)
    const summary = summarizeRecentToolExchange(recentToolExchange)
    activeConstraints.push(...userExecutionBrief.activeConstraints)
    currentObjective = userExecutionBrief.currentObjective
    recentToolName = summary.recentToolName
    recentToolOutcome = summary.recentToolOutcome
    verificationTarget = summary.verificationTarget
    if (nextStepHint === null) {
      nextStepHint = summary.nextStepHint
    }
    if (phase === null) {
      phase = summary.phase
    }
  }

  if (
    activeConstraints.length === 0 &&
    confirmedPaths.length === 0 &&
    currentObjective === null &&
    unresolvedQuestions.length === 0 &&
    nextStepHint === null &&
    phase === null &&
    recentToolName === null &&
    recentToolOutcome === null &&
    verificationTarget === null
  ) {
    return null
  }

  return {
    activeConstraints,
    confirmedPaths,
    currentObjective,
    nextStepHint,
    phase,
    recentToolName,
    recentToolOutcome,
    unresolvedQuestions,
    verificationTarget,
  }
}

export function formatOpenAIWorkingState(
  state: OpenAIWorkingState,
): string {
  const lines = ['# Internal working state']

  if (state.currentObjective) {
    lines.push(`- Current objective: ${state.currentObjective}`)
  }

  if (state.recentToolOutcome) {
    lines.push(`- Recent tool outcome: ${state.recentToolOutcome}`)
  }

  if (state.confirmedPaths.length > 0) {
    lines.push(
      `- Confirmed implementation points: ${state.confirmedPaths.join(', ')}`,
    )
  }

  if (state.activeConstraints.length > 0) {
    lines.push(`- Active constraints: ${state.activeConstraints.join(' | ')}`)
  }

  if (state.unresolvedQuestions.length > 0) {
    lines.push(`- Open questions: ${state.unresolvedQuestions.join(' | ')}`)
  }

  if (state.phase) {
    lines.push(`- Current phase: ${state.phase}`)
  }

  if (state.verificationTarget) {
    lines.push(`- Verification target: ${state.verificationTarget}`)
  }

  if (state.nextStepHint) {
    lines.push(`- Next step hint: ${state.nextStepHint}`)
  }

  return lines.join('\n')
}
