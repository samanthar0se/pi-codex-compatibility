import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Type } from "typebox";

const binDirectory = join(homedir(), ".pi", "agent", "bin");

const bashShim = `#!/usr/bin/env bash
# Managed by the pi-codex-compatibility extension.
set -euo pipefail

if (( $# > 0 )); then
  patch_text="$*"
else
  patch_text="$(cat)"
fi

if [[ -z "$patch_text" ]]; then
  echo "apply_patch: expected a patch argument or patch text on stdin" >&2
  exit 2
fi

if command -v codex.exe >/dev/null 2>&1; then
  codex_command="codex.exe"
elif command -v codex >/dev/null 2>&1; then
  codex_command="codex"
else
  echo "apply_patch: Codex CLI was not found on PATH" >&2
  exit 127
fi

exec "$codex_command" --codex-run-as-apply-patch "$patch_text"
`;

const powershellShim = `# Managed by the pi-codex-compatibility extension.
$ErrorActionPreference = "Stop"

if ($args.Count -gt 0) {
    $patchText = $args -join " "
} else {
    $patchText = [Console]::In.ReadToEnd()
}

if ([string]::IsNullOrWhiteSpace($patchText)) {
    [Console]::Error.WriteLine("apply_patch: expected a patch argument or patch text on stdin")
    exit 2
}

$codex = Get-Command codex.exe, codex -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $codex) {
    [Console]::Error.WriteLine("apply_patch: Codex CLI was not found on PATH")
    exit 127
}

& $codex.Source --codex-run-as-apply-patch $patchText
exit $LASTEXITCODE
`;

const cmdShim = `@echo off\r
rem Managed by the pi-codex-compatibility extension.\r
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply_patch.ps1" %*\r
exit /b %ERRORLEVEL%\r
`;

async function writeManagedFile(path: string, content: string, executable = false): Promise<void> {
  let existing: string | undefined;
  try {
    existing = await readFile(path, "utf8");
  } catch {
    existing = undefined;
  }

  if (existing !== content) {
    await writeFile(path, content, "utf8");
  }
  if (executable) {
    await chmod(path, 0o755);
  }
}

async function installShims(): Promise<void> {
  await mkdir(binDirectory, { recursive: true });
  await Promise.all([
    writeManagedFile(join(binDirectory, "apply_patch"), bashShim, true),
    writeManagedFile(join(binDirectory, "apply_patch.ps1"), powershellShim),
    writeManagedFile(join(binDirectory, "apply_patch.cmd"), cmdShim),
  ]);
}

function normalizePatchArguments(args: unknown): { patch: string } {
  if (typeof args === "string") {
    return { patch: args };
  }
  if (!args || typeof args !== "object") {
    return { patch: "" };
  }

  const input = args as { patch?: unknown; input?: unknown; patchText?: unknown };
  const patch = input.patch ?? input.input ?? input.patchText;
  return { patch: typeof patch === "string" ? patch : "" };
}

export default async function codexCompat(pi: ExtensionAPI) {
  await installShims();

  pi.registerTool({
    name: "apply_patch",
    label: "Apply Patch",
    description:
      "Apply a Codex-format patch in the current working directory. Supports Add, Update, Move, and Delete file operations using the *** Begin Patch format.",
    promptSnippet: "Apply Codex-format file patches in the current working directory",
    promptGuidelines: [
      "Use apply_patch directly for Codex-format patches; do not invoke apply_patch through bash when the tool is available.",
    ],
    parameters: Type.Object({
      patch: Type.String({ description: "Complete patch text from *** Begin Patch through *** End Patch" }),
    }),
    prepareArguments: normalizePatchArguments,
    executionMode: "sequential",
    async execute(_toolCallId, params, signal, _onUpdate, ctx) {
      if (!params.patch.trim()) {
        throw new Error("apply_patch requires non-empty patch text");
      }

      const result = await pi.exec("codex.exe", ["--codex-run-as-apply-patch", params.patch], {
        cwd: ctx.cwd,
        signal,
      });
      const output = [result.stdout, result.stderr].filter(Boolean).join("\n").trim();

      if (result.code !== 0) {
        throw new Error(output || `apply_patch exited with code ${result.code}`);
      }

      return {
        content: [{ type: "text", text: output || "Patch applied successfully." }],
        details: { code: result.code },
      };
    },
  });

  pi.registerCommand("codex-compat", {
    description: "Check Codex apply_patch compatibility",
    handler: async (_args, ctx) => {
      const result = await pi.exec("codex.exe", ["--version"], { cwd: ctx.cwd });
      const version = [result.stdout, result.stderr].filter(Boolean).join(" ").trim();
      const message = result.code === 0
        ? `Codex compatibility ready (${version || "version unknown"}); apply_patch tool and PATH shims are installed.`
        : "Codex compatibility shims are installed, but codex.exe is not available on PATH.";
      ctx.ui.notify(message, result.code === 0 ? "info" : "error");
    },
  });
}
