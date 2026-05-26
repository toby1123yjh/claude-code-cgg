import { afterEach, describe, expect, test } from 'bun:test'
import { isAgentSwarmsEnabled } from '../utils/agentSwarmsEnabled'

const originalUserType = process.env.USER_TYPE
const originalExperimentalTeams = process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS

afterEach(() => {
  if (originalUserType === undefined) {
    delete process.env.USER_TYPE
  } else {
    process.env.USER_TYPE = originalUserType
  }

  if (originalExperimentalTeams === undefined) {
    delete process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS
  } else {
    process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS =
      originalExperimentalTeams
  }
})

describe('isAgentSwarmsEnabled', () => {
  test('defaults to enabled for external users', () => {
    delete process.env.USER_TYPE
    delete process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS

    expect(isAgentSwarmsEnabled()).toBe(true)
  })
})
