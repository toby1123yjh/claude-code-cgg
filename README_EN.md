# CGG Code

<div align="center">

<img src="assets/CGG_LOGO.png" alt="CGG Code Logo" width="360">

[![GitHub stars](https://img.shields.io/github/stars/toby1123yjh/claude-code-cgg?style=social)](https://github.com/toby1123yjh/claude-code-cgg/stargazers)
[![npm downloads](https://img.shields.io/npm/dt/claude-code-cgg.svg)](https://www.npmjs.com/package/claude-code-cgg)
[![npm version](https://img.shields.io/npm/v/claude-code-cgg.svg)](https://www.npmjs.com/package/claude-code-cgg)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Bun](https://img.shields.io/badge/Bun-%3E%3D1.3.11-f9f1e1?logo=bun)](https://bun.sh)
[![Claude Code](https://img.shields.io/badge/Based%20on-claude--code--best%2Fclaude--code-4d6bfe.svg)](https://github.com/claude-code-best/claude-code)

**Claude in one terminal, with native multi-model collaboration**

CGG Code is a source-level extended build of Claude Code focused on out-of-the-box multi-model collaboration. It works natively with Subagents and Teams, breaks down model boundaries, and lets the main session and each agent choose the most suitable underlying model independently, such as GPT, Gemini, Grok, or Claude.  
There is no need for external scripts, no need for a complex bridge layer, and no need to orchestrate multiple CLI terminals.  
All cross-model coordination happens smoothly inside the same CLI and the same session.

**English** | [中文](./README.md)

</div>

---

## What CGG Code Solves

### 📝 Multiple Models in the Same Session

The main session, subagents, and Teams all run on the same native session system. Context does not need to be copied around manually.

### 📢 Team Mode Is Strongly Recommended

Strongly prefer Team mode over one-shot subagent calls. Team members can keep ongoing context and ongoing memory inside the same session, so you can continue asking, continue splitting work, and continue collaborating.

### ⚙️ One Config File

Anthropic, OpenAI, and Gemini can all be managed in one `settings.json`.

### 🧠 Source-Level Integration

This is not a wrapper built around Claude Code. Multi-provider and multi-agent collaboration are integrated directly into the source.

### 🖥️ Built for Further Forking

If you want to keep extending permission control, model integrations, or workflow behavior, you can do it at the source level.

---

## Quick Start

### Install

```sh
npm install -g claude-code-cgg
cgg
```

### Configure Providers

The default user config directory is `~/.claude/`, shared with Claude Code.  
Top-level `"modelType"` controls which provider the main session uses by default.  
Provider credentials, base URLs, and model names go under `env`.

`~/.claude/settings.json`

```json
{
  "modelType": "anthropic",
  "env": {
    "ANTHROPIC_API_KEY": "sk-ant-xxx",
    "ANTHROPIC_BASE_URL": "https://your-anthropic-endpoint.example.com",
    "OPENAI_API_KEY": "sk-openai-xxx",
    "OPENAI_BASE_URL": "https://your-openai-endpoint.example.com/v1",
    "OPENAI_MODEL": "gpt-5.4",
    "GEMINI_API_KEY": "sk-gemini-xxx",
    "GEMINI_BASE_URL": "https://generativelanguage.googleapis.com/v1beta",
    "GEMINI_MODEL": "gemini-3.1-pro-preview"
  }
}
```

### Define Agents

Each subagent can declare its own `provider` and `model` in frontmatter.  
That means the main session can stay on Anthropic while a specific subagent runs on OpenAI or Gemini.

`~/.claude/agents/openai-dev.md`

```md
---
name: openai-dev
description: Backend / API reviewer and implementer
provider: openai
model: gpt-5.4
---

You focus on backend design, API contracts, and implementation details.
```

`~/.claude/agents/gemini-dev.md`

```md
---
name: gemini-dev
description: Frontend / UX reviewer and implementer
provider: gemini
model: gemini-3.1-pro-preview
---

You focus on UI flow, UX details, and frontend implementation ideas.
```

### Start Collaborating

```text
Ask openai-dev to review the API design, then ask gemini-dev for a frontend interaction proposal, and finally summarize everything and make the final decision.
```

### ⚡ Advanced Recommendation: Prefer Team Mode

If you want subagents to keep ongoing context and ongoing memory within the same session, strongly prefer Team mode over one-shot subagent calls.  
One-shot subagents are better for a single query or a single task. Team members can be followed up with, reassigned, and kept collaborating within the current session.

Team / teammate capabilities are enabled by default in this project. You do not need to turn on an extra experimental flag.

---

## Usage

The interaction style stays close to Claude Code, but with stronger model orchestration.

| What you say | What happens |
| --- | --- |
| `Ask openai-dev to review this API design` | The main session calls the OpenAI subagent and returns a review |
| `Ask gemini-dev for a frontend interaction proposal` | The main session calls the Gemini subagent and returns a UI proposal |
| `Create a product-team with openai-dev and gemini-dev, discuss the signup flow first, then keep collaborating until you reach a conclusion` | The main session creates a Team, keeps members inside the same session context, and lets you keep assigning follow-up work or questions to that Team |
| `Let openai-dev build the backend, gemini-dev build the frontend, then review both` | Multiple agents split the work inside one session |

---

## Architecture: Source-Level Integration vs External Orchestration

```text
  CGG Code                                External orchestration
  ─────────────────────────────           ─────────────────────────────

  ┌─── Claude Code core ─────────────┐    ┌────┐  ┌────┐  ┌────┐
  │                                  │    │CLI │  │CLI │  │CLI │
  │  ┌───────┐ ┌─────┐ ┌───────┐    │    │ A  │  │ B  │  │ C  │
  │  │Claude │ │ GPT │ │Gemini │    │    └─┬──┘  └─┬──┘  └─┬──┘
  │  └───┬───┘ └──┬──┘ └──┬────┘    │      │       │       │
  │      └────────┼───────┘         │    ┌─┴───────┴───────┴─┐
  │               ▼                 │    │ scripts / hooks /  │
  │  ┌──────────────────────────┐   │    │ daemon / tmux      │
  │  │ unified session · Agent  │   │    └────────────────────┘
  │  │ · Team                   │   │
  │  └──────────────────────────┘   │
  └─────────────────────────────────┘    separate runtimes / separate sessions
                                         requires bridge communication
  one CLI · one config · one session
```

| Dimension | CGG Code | External orchestration |
| --- | --- | --- |
| Integration point | Inside Claude Code | Outside Claude Code |
| Entry point | One `cgg` | Multiple CLIs / multiple terminals |
| Session context | Shared natively | Must be bridged manually |
| Provider config | One `settings.json` | Often split across multiple clients |
| Forking cost | Modify source directly | First deal with the orchestration layer |

---

## Config Directory

CGG Code directly reuses Claude Code's config directory conventions.  
User-level config lives in `~/.claude/`, and project-level config lives in the project's `.claude/`.

By default it uses the same `.claude` directories as Claude Code.  
Only when you explicitly set `CLAUDE_CONFIG_DIR` will it use a different path.

---

## Development

### Run Locally

```sh
bun install
bun run dev
```

### Build

```sh
bun run build
```

### Debug

```sh
bun run dev:inspect
```

After startup, attach your editor to the Bun Inspector.  
If you manually set `CLAUDE_CONFIG_DIR` before, clear it first, or the debugger will not use the default `~/.claude`.

---

## License

This project is released under the [MIT License](https://opensource.org/licenses/MIT).
