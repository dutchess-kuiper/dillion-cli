# Dillion CLI

Command-line interface for the Dillion Bastion API.

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/dutchess-kuiper/dillion-cli/main/install.sh | bash
```

Installs to `/usr/local/bin` (asks for sudo if that folder isn't writable). If `dillion` is already on your PATH, the installer and `dillion update` replace that copy in its folder instead. To choose the folder, set `INSTALL_DIR`:

```sh
curl -fsSL https://raw.githubusercontent.com/dutchess-kuiper/dillion-cli/main/install.sh | INSTALL_DIR="$HOME/.local/bin" bash
```

## Setup

```sh
dillion auth <your-api-key>
```

By default connects to `https://bastion.dillion.ai`. To use a different server:

```sh
dillion auth <your-api-key> --url=http://localhost:3100
```

Or skip the config file and pass the key through the environment (CI, containers, agents). When `DILLION_API_KEY` is set it is used instead of the saved key; when it is unset the CLI uses the key saved by `dillion auth`:

```sh
export DILLION_API_KEY=dil_...
export DILLION_API_URL=http://localhost:3100   # optional; only read with DILLION_API_KEY. Default: the saved server, else https://bastion.dillion.ai
```

Saved defaults (`org use`, `project use`) still apply with an env key when it talks to the saved server. Against any other server, or with no config file at all, pass `--org-id` and `-p` per command.

Check which key is in use and whether it still works:

```sh
dillion auth status          # server, masked key (and whether it came from DILLION_API_KEY), org, project + live validation
dillion auth status --json   # machine-readable; exit 0 = valid, 1 = invalid/not authenticated
```

## Commands

### Organizations

If your key belongs to multiple organizations, select the one to act in (sent on every request):

```sh
dillion org list                 # list memberships (marks the active one)
dillion org use <id-or-name>     # set the active organization
dillion org show                 # print the active organization
dillion org clear                # remove the saved selection
```

Override for a single command with the global `--org-id <org_...>` flag.

### Search

Hybrid search across document chunks:

```sh
dillion search "revenue recognition" -p <project-id>
dillion search "lease terms" -p <project-id> --limit 20 --alpha 0.7
```

### Projects

List projects (optional substring filter on name):

```sh
dillion projects list
dillion projects list --name acme
```

Create a project:

```sh
dillion projects create "Q4 diligence"
dillion projects create my-project -d "Optional description"
dillion projects create "Private deal" --access none
```

`--access` sets the project's General access, what everyone in the workspace gets without being added: `none` (only people added to the project), `view` (everyone can read it) or `edit` (everyone can upload, run Auto DD and share). Leaving it out gives `edit`, the same default as the web app.

Share the VDR data room (project access — not artifact share links):

```sh
dillion projects members -p <project-id>
dillion projects invite abarry@example.com -p <project-id>
dillion projects invitations -p <project-id>
```

Existing Dillion users are added immediately. New users get a pending invitation until they sign up (send a Clerk signup email from the web UI if needed).

### Files

Search files by name:

```sh
dillion files search "agreement" -p <project-id>
```

Download VDR source documents locally (original uploads or extracted text):

```sh
# Original PDFs, XLSX, etc. (signed URLs)
dillion files download <job-id-1> <job-id-2> -p <project-id> --out ./downloads/

# Extracted plain text (offline review, quote extraction)
dillion files download <job-id> -p <project-id> --format txt --out ./txt/

# Resolve job IDs from filename
dillion jobs list -p <project-id> --status completed --search "credit agreement"
dillion files search "agreement" -p <project-id> --json
```

`--out` is treated as a directory when downloading multiple jobs or when the path looks like a folder; otherwise it is the literal output filename.

`--format txt` reads long documents a page at a time (a couple of million characters per request), so a 15M-character PDF arrives in several short requests rather than one long one. If the document's extraction is re-run mid-read, the download starts over (up to 3 times) instead of mixing the two versions.

Upload files for ingestion:

```sh
dillion files upload report.pdf contract.docx -p <project-id>
dillion files upload report.pdf -p <project-id> --wait   # block until ingestion completes
```

`--wait` polls each upload's job until it finishes (`--interval <sec>` to change the poll rate, `--timeout <sec>` to cap the wait; default is no limit).

### Jobs

List jobs with filters:

```sh
dillion jobs list -p <project-id>
dillion jobs list -p <project-id> --status completed --search "lease"
dillion jobs list -p <project-id> --archived         # archived jobs only
dillion jobs list -p <project-id> --archived false   # active jobs only
```

Get job details:

```sh
dillion jobs get <job-id>
```

Wait for ingestion to finish (shows per-step timing while polling):

```sh
dillion jobs wait <job-id>
dillion jobs wait <job-id> --timeout 7200   # give up after 2h; exit 1 on failure/timeout
```

Archive or unarchive jobs (accepts multiple job ids):

```sh
dillion jobs archive <job-id> <job-id>
dillion jobs unarchive <job-id> --json
```

Archived jobs are excluded from `dillion search` and `dillion agent`, and cannot be
retried until they are unarchived. List them with `dillion jobs list -p <project-id> --archived`.
Archiving is idempotent; the commands exit 0 when every job was updated and exit 1 on the
first failure.

### Agent

Ask a question (generates an answer from documents):

```sh
dillion agent ask "What are the key financial covenants?" -p <project-id>
```

Retrieval-only search:

```sh
dillion agent search "indemnification clauses" -p <project-id>
```

### Obligations

Download material obligations as CSV:

```sh
dillion obligations <project-id>
dillion obligations <project-id> --out obligations.csv
```

### Research reports (`artifacts`)

Scaffold, build, and publish interactive JSX reports (see `dillion artifacts help`).

Report bundles are **classic IIFE builds** loaded in a **same-origin iframe** on the VDR share/member viewer — no sandbox, no PostHog dependency in the bundle.

**Session replay** is handled entirely by the VDR web app after the viewer email gate (same model as ONDA memos). Nothing to configure in the report project — republish with CLI v0.1.20+ to drop PostHog from older bundles.

#### Publish and download report source (raw zip)

Each `artifacts publish` uploads a **source zip** of the report directory (excluding `node_modules`, `dist`, `.git`, and secrets) so teammates can sync the Vite project. Skip it with `--no-raw` if you only want the built bundle.

```sh
# First publish — returns report.id
dillion artifacts publish ./report --title "Acme FDD" -p <project-id>

# Later versions — same report.id
dillion artifacts publish ./report --report <report-id> --notes "v2 — updated KPIs"

# Download the source zip (latest version by default)
dillion artifacts download-raw <report-id> --out ./report-source.zip

# Pin to a specific published version
dillion artifacts download-raw <report-id> --out ./report-v1.zip --version 1
```

Unzip and run locally:

```sh
unzip report-source.zip -d ./report && cd ./report && bun install && dillion artifacts dev
```

#### Attached PDF (share viewer "Download as PDF")

Attach a pre-rendered PDF so the share viewer's **Download as PDF** button serves it directly (instead of generating one server-side). Optional — without it the generated-PDF flow still works.

```sh
# Attach on publish (max 32 MiB)
dillion artifacts publish ./report --report <report-id> --pdf ./report.pdf

# Replace or attach after the report is live — no republish, no new version
dillion artifacts attach-pdf <report-id> --pdf ./updated.pdf

# Remove (viewer falls back to generated PDF)
dillion artifacts attach-pdf <report-id> --remove

# Target a specific version (default: current). Share links pinned to a
# different version keep that version's PDF.
dillion artifacts attach-pdf <report-id> --pdf ./v1.pdf --version 1
```

#### Ask memo chat

Toggle the "Ask memo" chat on the VDR viewer for a published report (off by default):

```sh
dillion artifacts memo-chat enable <report-id>
dillion artifacts memo-chat disable <report-id>   # report stays viewable

# Or set it at publish time
dillion artifacts publish ./report --report <report-id> --memo-chat
```

#### Single-report share links

Create one password-protected link for a single published report. The link follows **latest** by default — republishing with `--report <id>` updates what viewers see at the same URL.

```sh
# List reports and pick report-id
dillion artifacts list -p <project-id>

# Create share (password required for external diligence — 8+ chars)
dillion artifacts share <report-id> --password '<password>' --expires-days 30

# Inspect existing shares
dillion artifacts share list <report-id>

# Update password, expiry, or citation preview
dillion artifacts share update <report-id> <share-id> --password '<new-password>'
dillion artifacts share update <report-id> <share-id> --expires-days 14
dillion artifacts share update <report-id> <share-id> --no-citations   # hide source preview
dillion artifacts share update <report-id> <share-id> --latest         # follow latest version
```

Counterparty URL format:

```
https://vdr.dillion.ai/share/reports/<token>
```

Useful viewer URLs (append to the share URL):

| Suffix / query | Purpose |
|----------------|---------|
| `/files` | Full-page VDR corpus browser (requires citation preview enabled) |
| `?tab=files` | Open the “VDR Files” tab beside the report |
| `?noTop=1` or `?embed=1` | Hide the title/version header |

### Report markups (`artifacts markups`)

Analysts mark up a published report in the web app: highlight + comment, suggested edits, comments pinned to a chart or table, and Apple Pencil / freehand ink. Markups belong to the version they were made on. The CLI reads **submitted** markups (never anyone's drafts) and can reply, resolve and reopen. Resolving records who did it.

```sh
# Open markups across all versions, grouped by version
dillion artifacts markups list <report-id>
dillion artifacts markups list <report-id> --version 3 --status all
dillion artifacts markups list <report-id> --author me

# One markup: anchor (section, quote with surrounding text), suggestion or ink reading, thread
dillion artifacts markups get <markup-id>
dillion artifacts markups get <markup-id> --save-ink ./ink   # writes ./ink/<markup-id>.png

# Act on it
dillion artifacts markups reply <markup-id> "Which TB, FY24 or LTM?"
dillion artifacts markups resolve <markup-id> --note "Fixed in v4"
dillion artifacts markups reopen <markup-id>
```

`--json` prints the API's markup objects unchanged, so an agent fixing the report can work from them directly.

### Multi-report share links (`share-links`)

Use when one counterparty link should bundle **multiple reports** as tabs — e.g. FDD memo + cap table + doc-DD summary on the same deal.

```sh
# Create — comma-separated report IDs, optional tab labels and version pins
dillion share-links create \
  -p <project-id> \
  --title "Acme diligence pack" \
  --description "Q3 2025 financial and legal review" \
  --reports <report-id-1>,<report-id-2>,<report-id-3> \
  --labels "FDD|Cap Table|Doc DD" \
  --versions "3||1" \
  --password '<password>' \
  --expires-days 30

# Optional email gate (viewer must enter an allowed address)
dillion share-links create \
  -p <project-id> \
  --title "Counsel review" \
  --reports <report-id> \
  --password '<password>' \
  --domains lawfirm.com \
  --emails partner@lawfirm.com

# Manage
dillion share-links list -p <project-id>
dillion share-links get <link>        # link id, slug, /share/<slug> URL or portal URL
dillion share-links update <link-id> --password '<new-password>' --expires-days 14
dillion share-links update <link-id> --reports <id1>,<id2> --labels "FDD|Cap Table"
dillion share-links revoke <link-id>
```

Counterparty URL format:

```
https://vdr.dillion.ai/share/<slug>
```

`get`, `portal-list` and `portal-add` take the link however you have it: its id, its slug, the `/share/<slug>` URL or its portal URL. So you can paste a counterparty URL straight in to find its link id and project. A slug or URL is looked up across every project you can share from in the active org. `update` and `revoke` still need the link id.

### Portal links (no password)

A share link can also be opened on the client portal (`portal.dillion.ai`): the people and orgs you attach sign in there and see it, with no link password. `--portal` makes the link portal-only (no public `/share` URL at all).

The CLI only attaches **existing** portal clients (exact email) and **existing** client orgs. `--orgs` takes org **ids** (`org_…`), never names, because names aren't unique: look the id up with `portal-orgs` first. The server checks everything before granting anything and grants it all at once, so an unknown email or org id means nothing was granted and nobody was emailed. It never creates new people or orgs — invite those from the VDR web app first. Newly added clients and org members are emailed unless you pass `--no-notify`.

```sh
# Find the org id (name search; prints id, name, created date/by, description)
dillion share-links portal-orgs "Acme"

# New portal-only link for an existing client and an existing org
dillion share-links create \
  -p <project-id> \
  --title "Acme diligence pack" \
  --reports <report-id-1>,<report-id-2> \
  --portal \
  --clients client@example.com \
  --orgs org_01J8ZK3QW2V9N4T6R5B7C1D0EF

# Give more existing clients/orgs access to any link (public or portal-only)
dillion share-links portal-add <link> --clients a@x.com,b@y.com --orgs org_01J8ZK3QW2V9N4T6R5B7C1D0EF

# Who can open it, and the portal URL to send
dillion share-links portal-list <link>
```

Portal URL format (printed by the commands above; override the origin with `DILLION_PORTAL_URL`):

```
https://portal.dillion.ai/projects/<project-id>/bundles/<link-id>
```

Portal viewers always see each report's latest version and its source previews, so `--versions` pins and `--no-citations` can't be combined with `--portal`, `--clients` or `--orgs`. On an existing link with source previews turned off, `portal-add` grants nothing unless you pass `--with-previews`. If granting access fails during `create`, the CLI tries to revoke the new link (a revoked link opens for nobody) and says whether that revoke succeeded, failed or couldn't be confirmed. When the grant or the revoke response is unconfirmed (a server error or a lost connection), the CLI can't tell what was granted or emailed; check with `dillion share-links portal-list <link-id>` and `dillion share-links get <link-id>`. With `--json`, a failed grant still prints one JSON object: `{"error", "granted": "no" | "unknown", "link_id"}`, plus `"revoked": true | false | "unknown"` (and `revoke_error`) on `create`. A successful grant's JSON includes `link_id` (on both `create` and `portal-add`), `email_results`, `notified_count` and `notify_org_errors`; an invite that couldn't be sent is `"email_sent": false` there, and a `warning:` line in the normal output. Its access still stands.

**`--labels` and `--versions` alignment:** pipe-separated entries match `--reports` index-by-index. An empty entry means “use report title” (labels) or “always latest” (versions). Example: `--reports a,b,c --versions "2||1"` pins report A to v2, B to latest, C to v1.

**Defaults:** source-document preview (click-through citations) is **on** unless you pass `--no-citations`. Passwords must be **8+ characters**; expiry is **1–365 days** when set.

Set `DILLION_FRONTEND_URL` (e.g. `https://vdr.dillion.ai`) if the CLI should print full URLs instead of relative paths.

### Filters

Get available filter facets for a project:

```sh
dillion filters <project-id>
```

### Other

```sh
dillion health       # Check server status
dillion update       # Update to latest version
dillion --version    # Show version
dillion help         # Quick list of every command
dillion <command> --help   # Help for one command (or: dillion help <command>)
dillion docs         # Full command reference
```

`--help` never runs a command: `dillion update --help` or `dillion org clear --help` only print help.

### Agent skill (`skill`)

Prints the **dillion-cli agent skill**: the full guide (every command, the publish/share rules, portal links) that Claude Code uses when it drives this CLI. It's fetched from your Dillion server, so log in first with `dillion auth`.

```sh
dillion skill                                               # print it (Markdown)
dillion help skill                                          # same
dillion skill --out ~/.claude/skills/dillion-cli/SKILL.md   # install it as a personal Claude Code skill
```

## Flags

| Flag | Short | Description |
|------|-------|-------------|
| `--project` | `-p` | Project ID |
| `--org-id` | | Act in this organization for one command (overrides `org use`) |
| `--description` | `-d` | Project description (`projects create`) |
| `--access` | | General access: `none`, `view` or `edit` (`projects create`) |
| `--name` | | Filter projects by name substring (`projects list`) |
| `--json` | | Output raw JSON |
| `--limit` | | Result limit |
| `--out` | `-o` | Output file or directory |

All commands support `--json` for raw JSON output, useful for piping:

```sh
dillion jobs list -p <project-id> --json | jq '.jobs[].fileName'
```

## Errors

`files download` keeps going when a file fails and downloads the rest, then exits 1 if any file failed (including a job id the server didn't return), and 0 only when every file was saved. With `--json`, the output lists every requested id, each failed one with its own `error` (an id the server didn't return gets `"error": "not returned by the server"`), and the command exits 0 so scripts can still read the files that worked; failures are also named on stderr.

When the server can't be reached (connection refused, unknown host, timeout, bad server URL) the CLI says which, in one line, and exits 1. Any other unexpected error is also one line; set `DILLION_DEBUG=1` to see the full stack trace.

## Update

```sh
dillion update
```

## Uninstall

```sh
rm "$(command -v dillion)"    # prefix with sudo if it is in /usr/local/bin
rm -rf ~/.config/dillion
```

## Development

Requires [Bun](https://bun.sh). Run from source, test, and typecheck:

```sh
bun src/index.ts <command>   # run the CLI locally
bun test                     # unit tests
bunx tsc --noEmit            # typecheck
bun run build                # compile platform binaries into dist/
```

Architecture and conventions are documented in [CLAUDE.md](CLAUDE.md). Note that `main` is protected — all changes land via pull request.

## Releasing (maintainers)

See [RELEASING.md](RELEASING.md) for versioning, tags, and CI.
