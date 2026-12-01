/**
 * Who is calling bastion, sent on every request so CLI usage can be analysed
 * (bastion turns it into a `cli_request` PostHog event):
 *
 *   X-Dillion-Client   dillion-cli/<version>
 *   X-Dillion-Command  the command, plus its subcommand for command groups
 *                      ("jobs list", "agent ask") — never arguments
 *   X-Dillion-Skill    $DILLION_SKILL, set by a marketplace skill that drives
 *                      the CLI (e.g. "fdd-memo"); absent otherwise
 *
 * Only command words are sent. Arguments can be search text, project names or
 * emails, so they never leave the machine.
 */

// Commands whose second word is a fixed subcommand, not user input. `search`,
// `filters` and `obligations` take a query or id there, so they are left out.
const COMMAND_GROUPS = new Set([
  "auth",
  "org",
  "project",
  "projects",
  "files",
  "jobs",
  "agent",
  "artifacts",
  "share-links",
]);

const WORD = /^[a-z][a-z-]{0,30}$/;

let client = "dillion-cli";
let command: string | undefined;

/** Called once from index.ts with the parsed argv, before any request. */
export function setInvocation(version: string, args: string[]): void {
  client = `dillion-cli/${version}`;
  const [first, second] = args;
  if (!first || !WORD.test(first)) {
    command = undefined;
    return;
  }
  command = COMMAND_GROUPS.has(first) && second && WORD.test(second) ? `${first} ${second}` : first;
}

export function clientHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "X-Dillion-Client": client };
  if (command) headers["X-Dillion-Command"] = command;
  const skill = process.env.DILLION_SKILL?.trim();
  if (skill && /^[\w.:\/-]{1,80}$/.test(skill)) headers["X-Dillion-Skill"] = skill;
  return headers;
}
