import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
if (!packageJson.keywords?.includes("pi-package")) {
  throw new Error("package.json must include the pi-package keyword");
}
if (packageJson.pi?.extensions?.[0] !== "./extensions/codex-compat/index.ts") {
  throw new Error("package.json must expose the Codex compatibility extension");
}

const workspace = await mkdtemp(join(tmpdir(), "pi-codex-compatibility-"));
try {
  const target = join(workspace, "check.txt");
  await writeFile(target, "old\n", "utf8");

  const patch = [
    "*** Begin Patch",
    "*** Update File: check.txt",
    "@@",
    "-old",
    "+new",
    "*** End Patch",
  ].join("\n");
  const result = spawnSync("codex.exe", ["--codex-run-as-apply-patch", patch], {
    cwd: workspace,
    encoding: "utf8",
  });

  if (result.error) {
    throw new Error(`Could not run codex.exe: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "Codex patch runner failed").trim());
  }
  if ((await readFile(target, "utf8")) !== "new\n") {
    throw new Error("Codex patch runner did not apply the expected change");
  }

  console.log("Package metadata and Codex patch runner are compatible.");
} finally {
  await rm(workspace, { recursive: true, force: true });
}
