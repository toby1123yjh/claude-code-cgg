export const CLI_COMMAND_NAME = 'cgg'
export const CLI_PROCESS_TITLE = 'cgg'
export const CLI_PRODUCT_NAME = 'CGG CODE'

export function formatCliDescription(): string {
  return `${CLI_PRODUCT_NAME} - starts an interactive session by default, use -p/--print for non-interactive output`
}

export function formatLaunchTip(): string {
  return `Tip: You can launch ${CLI_PRODUCT_NAME} with just \`${CLI_COMMAND_NAME}\``
}

export function formatVersionLabel(version: string): string {
  return `${version} (${CLI_PRODUCT_NAME})`
}

export function formatAssistantReconnectMessage(installedDir: string): string {
  return `Assistant installed in ${installedDir}. The daemon is starting up — run \`${CLI_COMMAND_NAME} assistant\` again in a few seconds to connect.`
}

export function formatRemoteUsageError(): string {
  return `Error: --remote requires a description.\nUsage: ${CLI_COMMAND_NAME} --remote "your task description"`
}

export function formatTeleportResume(sessionId: string): string {
  return `Resume with: ${CLI_COMMAND_NAME} --teleport ${sessionId}\n`
}

export function formatTeleportCheckoutError(
  teleport: string,
  sessionRepo: string,
): string {
  return `You must run ${CLI_COMMAND_NAME} --teleport ${teleport} from a checkout of ${sessionRepo}.`
}

export function formatServerAlreadyRunning(
  pid: number,
  httpUrl: string,
): string {
  return `A ${CLI_COMMAND_NAME} server is already running (pid ${pid}) at ${httpUrl}\n`
}

export function formatSshUsage(): string {
  return (
    `Usage: ${CLI_COMMAND_NAME} ssh <user@host | ssh-config-alias> [dir]\n\n` +
    `${CLI_PRODUCT_NAME} runs on a remote Linux host. You don't need to install\n` +
    `anything on the remote or run \`${CLI_COMMAND_NAME} auth login\` there — the binary is\n` +
    'deployed over SSH and API auth tunnels back through your local machine.\n'
  )
}
