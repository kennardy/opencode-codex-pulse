import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { runtime } from "../gui/runtime.ts"

test("запуск через PATH с пробелами игнорирует относительный путь к проекту", { skip: process.platform !== "darwin" }, () => {
  const home = mkdtempSync(join(tmpdir(), "pulse-"))
  try {
    const bin = join(home, "test bin")
    mkdirSync(bin)
    writeFileSync(join(home, "codex"), "#!/bin/sh\nexit 1\n", { mode: 0o700 })
    writeFileSync(join(bin, "codex"), '#!/bin/sh\necho "$@"\n', { mode: 0o700 })
    const output = execFileSync(runtime.program, runtime.args, {
      cwd: home, env: { HOME: home, PATH: `.:${bin}` }, encoding: "utf8",
    })
    assert.equal(output.trim(), "app-server --stdio")
  } finally {
    rmSync(home, { recursive: true })
  }
})
