# pi-codex-compatibility

A [pi](https://pi.dev) extension that bridges Codex models' hard-coded `apply_patch` expectations to pi.

Codex models may attempt to call `apply_patch` even when a coding harness advertises a different editing tool. This package provides both compatibility paths Codex commonly uses:

- A pi tool named `apply_patch` for direct tool calls.
- `apply_patch` shell shims for Bash, PowerShell, and Command Prompt fallbacks.

The extension delegates patch parsing and application to the installed Codex CLI's own patch runner. It does not maintain a separate parser for Codex's patch grammar.

## Requirements

- pi
- OpenAI Codex CLI available as `codex.exe` or `codex` on `PATH`
- A Codex CLI release that supports `--codex-run-as-apply-patch`

## Install

From GitHub:

```bash
pi install git:github.com/samanthar0se/pi-codex-compatibility
```

From a local checkout:

```bash
pi install C:/git/codex-compatibility
```

Restart pi or run `/reload` after installation.

## Verify

Run `/codex-compat` inside pi. The command reports the detected Codex version and whether compatibility is ready.

You can also verify the shell fallback directly:

```bash
apply_patch <<'PATCH'
*** Begin Patch
*** Add File: compatibility-check.txt
+apply_patch works
*** End Patch
PATCH
```

## How It Works

On load, the extension:

1. Registers a sequential pi tool named `apply_patch`.
2. Adds tool guidance so Codex prefers the direct tool over a Bash fallback.
3. Manages `apply_patch`, `apply_patch.ps1`, and `apply_patch.cmd` under `~/.pi/agent/bin`.
4. Delegates each patch to `codex --codex-run-as-apply-patch` in pi's current working directory.

Sequential execution avoids concurrent patch calls racing with each other. The Codex runner handles Add, Update, Move, and Delete operations using the native `*** Begin Patch` format.

## Compatibility Notes

- `apply_patch` is the only concrete Codex/pi blocker addressed by this package.
- Codex's `exec_command` behavior maps to pi's `bash` tool through the advertised tool schema.
- User questions map to pi's question tools, and images map to pi's `read` tool.
- Codex's `update_plan` is an optional workflow feature rather than an execution requirement.
- `--codex-run-as-apply-patch` is an internal Codex CLI interface and may change in a future release. `/codex-compat` provides a quick diagnostic after upgrades.

## Security

Pi extensions run with the user's full permissions. This extension can create, modify, move, and delete files requested by model-generated patches. Review package source before installation and use normal repository safeguards.

## Development

```bash
npm run check
npm pack --dry-run
```

`npm run check` verifies package metadata and exercises the installed Codex patch runner in a temporary directory.
