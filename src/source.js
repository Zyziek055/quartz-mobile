import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { parse, stringify } from "yaml"
import { slugifyFilePath } from "../.engine/node_modules/@quartz-community/utils/dist/index.js"

const blocked =
  /^(private|drafts?|secrets?|credentials?|passwords?|templates?|tokens?|id_rsa|id_ed25519|env)([. _-]|$)/i
const media = /\.(png|jpe?g|gif|webp|avif|pdf|mp3|mp4|ogg|wav|webm)$/i
function safe(name) {
  return (
    name &&
    !name.startsWith(".") &&
    !blocked.test(name) &&
    !/[\\/\x00-\x1f]/.test(name) &&
    !/\.(pem|key|p12|pfx|kdbx|env)(\.|$)/i.test(name)
  )
}
export function subdirectory(root, sub) {
  if (!fs.lstatSync(root).isDirectory()) throw Error("Invalid source directory")
  if (!sub) return root
  for (const part of sub.split("/")) {
    if (!safe(part)) throw Error("Invalid subdirectory")
    root = path.join(root, part)
    if (!fs.lstatSync(root).isDirectory()) throw Error("Missing directory")
  }
  return root
}

// Re-emit a narrow set of metadata. Quartz never sees arbitrary plugin options.
function markdown(buffer) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer).replaceAll("\r\n", "\n")
  const header = text.trimStart()
  if (!header.startsWith("---")) return text
  const match = /^---[ \t]*\n([\s\S]*?)^---[ \t]*(?:\n|$)/m.exec(header)
  if (!match || match.index) throw Error("Expected YAML frontmatter")
  const meta = parse(match[1], { maxAliasCount: 0 }) ?? {}
  if (typeof meta !== "object" || Array.isArray(meta)) throw Error("Invalid frontmatter")
  for (const [key, value] of Object.entries(meta)) {
    if (/^(draft|private|unlisted|encrypted|password)$/i.test(key.trim()) && value !== false) return
    if (/^publish$/i.test(key.trim()) && value !== true) return
  }
  const allowed = {}
  for (const key of ["title", "tags", "aliases", "description"]) {
    if (!Object.hasOwn(meta, key) || meta[key] == null) continue
    for (const item of [meta[key]].flat()) {
      if (
        typeof item !== "string" ||
        (item.includes("..") && key === "tags") ||
        (/[\\\x00-\x1f]/.test(item) && key === "tags")
      )
        throw Error("Invalid metadata")
    }
    allowed[key] = meta[key]
  }
  return "---\n" + stringify(allowed) + "---\n" + header.slice(match[0].length)
}

export function stage(root, dir, env) {
  const patterns = (k) =>
    (env[k] || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean)
  const include = patterns("INCLUDE"),
    exclude = patterns("EXCLUDE")
  const hash = createHash("sha256"),
    notes = new Set(),
    paths = new Set()
  function add(file, data) {
    const slug = slugifyFilePath(file)
    if (
      !slug ||
      slug.split("/").some((s) => !s || s.startsWith(".")) ||
      /^(static|tags|404|healthz)(\/|$)/.test(slug) ||
      paths.has(slug)
    )
      throw Error("Reserved or duplicate slug")
    paths.add(slug)
    if (file.endsWith(".md")) notes.add(slug)
    hash.update(JSON.stringify([file, data.length])).update(data)
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), data)
  }
  function visit(folder) {
    for (const name of fs.readdirSync(path.join(root, folder)).sort()) {
      if (!safe(name)) continue
      const file = path.join(folder, name),
        source = path.join(root, file)
      if (exclude.some((p) => path.matchesGlob(file, p))) continue
      const stat = fs.lstatSync(source)
      if (stat.isDirectory()) {
        visit(file)
        continue
      }
      if (!stat.isFile() || (include.length && !include.some((p) => path.matchesGlob(file, p))))
        continue
      const md = file.endsWith(".md")
      if (!md && !(env.ATTACHMENTS === "true" && media.test(file))) continue
      if (fs.realpathSync(source) !== path.resolve(source)) throw Error("Unexpected symlink")
      const fd = fs.openSync(source, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW)
      try {
        const raw = fs.readFileSync(fd),
          data = md ? markdown(raw) : raw
        if (data !== undefined) add(file, data)
      } finally {
        fs.closeSync(fd)
      }
    }
  }
  visit("")
  const generated = !notes.has("index")
  if (generated) add("index.md", "---\ntitle: Home\n---\n")
  return { notes, generated, digest: hash.update(String(generated)).digest("hex") }
}

export function checkout(cache, repo, branch, localTest = false) {
  const ssh = /^git@github\.com:[\w.-]+\/[\w.-]+\.git$/.test(repo)
  if (
    !ssh &&
    !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\.git$/.test(repo) &&
    !(localTest && path.isAbsolute(repo))
  )
    throw Error("Invalid Git URL")
  fs.mkdirSync(cache, { recursive: true })
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: cache,
      stdio: "pipe",
      timeout: 90000,
      env: {
        PATH: process.env.PATH,
        HOME: "/nonexistent",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        GIT_ALLOW_PROTOCOL: localTest ? "file" : ssh ? "ssh" : "https",
        GIT_SSH_COMMAND:
          "ssh -F /dev/null -i /run/qm-ssh/key -o BatchMode=yes -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile=/run/qm-ssh/hosts -o GlobalKnownHostsFile=/dev/null -o ConnectTimeout=15",
      },
    })
  git("init", "-q")
  if (!branch || branch.startsWith("-")) throw Error("Invalid branch")
  git("check-ref-format", "refs/heads/" + branch)
  git(
    "-c",
    "http.followRedirects=false",
    "fetch",
    "--no-tags",
    "--depth=1",
    repo,
    "refs/heads/" + branch,
  )
  git("checkout", "-q", "--force", "--detach", "FETCH_HEAD")
  git("clean", "-ffdx")
  return cache
}
