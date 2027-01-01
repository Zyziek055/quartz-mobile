import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { createHash, randomUUID } from "node:crypto"
import { checkout, stage, subdirectory } from "./source.js"
import { render } from "./render.js"
import { isMainThread } from "node:worker_threads"

function fingerprint(env) {
  const hash = createHash("sha256")
  for (const name of [
    "SOURCE",
    "INCLUDE",
    "EXCLUDE",
    "ATTACHMENTS",
    "SITE_HOST",
    "GIT_BRANCH",
    "GIT_REPO",
    "VAULT_SUBDIR",
  ])
    hash.update(JSON.stringify([name, env[name]]))
  for (const file of [
    "package-lock.json",
    "LICENSE",
    "docs/FLEXSEARCH-LICENSE.txt",
    ...["src", "web"].flatMap((dir) =>
      fs
        .readdirSync(dir)
        .sort()
        .map((f) => dir + "/" + f),
    ),
  ]) {
    hash.update(file).update(fs.readFileSync(file))
  }
  return hash.digest("hex")
}

function point(dir, name, target) {
  const temp = dir + "/next"
  fs.rmSync(temp, { force: true })
  fs.symlinkSync(target, temp)
  fs.renameSync(temp, dir + "/" + name)
}

export function update(env, localTest = false, report = () => {}) {
  report("source")
  const dir = path.resolve(env.DATA_DIR || "data"),
    work = dir + "/work"
  fs.mkdirSync(dir, { recursive: true })
  fs.rmSync(work, { force: true, recursive: true })
  let root
  switch (env.SOURCE || "demo") {
    case "demo":
      root = "examples/demo-vault"
      break
    case "local":
      root = env.VAULT_PATH || "/vault"
      break
    case "git":
      root = checkout(dir + "/repo", env.GIT_REPO, env.GIT_BRANCH || "main", localTest)
      break
    default:
      throw Error("Invalid source")
  }
  const input = fs.mkdtempSync(path.join(os.tmpdir(), "qm-input-"))
  try {
    report("staging")
    const source = stage(subdirectory(root, env.VAULT_SUBDIR), input, env)
    const digest = source.digest + fingerprint(env)
    const current = dir + "/current"
    if (
      fs.existsSync(current + "/digest") &&
      fs.readFileSync(current + "/digest", "utf8") === digest &&
      fs.existsSync(current + "/site/index.html")
    )
      return false
    report("build or validation")
    fs.mkdirSync(work)
    render(work, input, source, env.SITE_HOST || "localhost:8080")

    report("activation")
    fs.writeFileSync(work + "/digest", digest)
    const release = "release-" + randomUUID()
    fs.renameSync(work, dir + "/" + release)
    const old = fs.existsSync(current) ? fs.readlinkSync(current) : null
    if (old) point(dir, "previous", old)
    point(dir, "current", release)
    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith("release-") && f !== release && f !== old)
        fs.rmSync(dir + "/" + f, { recursive: true })
    }
    return true
  } finally {
    fs.rmSync(input, { recursive: true, force: true })
    fs.rmSync(work, { recursive: true, force: true })
  }
}

if (!isMainThread) {
  const seconds = Number(process.env.POLL_SECONDS || 120)
  function poll() {
    let phase
    try {
      if (
        update(process.env, false, (value) => {
          phase = value
        })
      )
        console.log("Site activated")
    } catch {
      console.error("Sync failed during " + phase + ". Retrying after the poll interval.")
    }
    setTimeout(
      poll,
      (Number.isInteger(seconds) && seconds >= 1 && seconds <= 86400 ? seconds : 120) * 1000,
    )
  }
  poll()
}
