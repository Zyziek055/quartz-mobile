import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { update } from "../src/sync.js"
import { subdirectory, checkout } from "../src/source.js"
import { key, model, layout } from "../web/layout.js"
import { zoom, target } from "../web/draw.js"

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qm-test-"))
  t.after(() => fs.rmSync(root, { recursive: true, force: true }))
  const data = root + "/data",
    vault = root + "/source",
    site = data + "/current/site"
  fs.mkdirSync(vault)
  function write(file, text) {
    fs.mkdirSync(path.dirname(vault + "/" + file), { recursive: true })
    fs.writeFileSync(vault + "/" + file, text)
  }
  return {
    vault,
    data,
    site,
    write,
    index: () => JSON.parse(fs.readFileSync(site + "/static/contentIndex.json")),
    env: { SOURCE: "local", VAULT_PATH: vault, DATA_DIR: data },
  }
}

test("isolation, reciprocal links, anchors, tag, independent layouts and hit testing", () => {
  const data = {
    index: { note: true },
    "a/b": { note: true, links: ["c#hi", "missing"], tags: ["foo"] },
    c: { note: true, links: ["a/b"] },
    "tags/foo": {},
    isolated: { note: true },
  }
  const g = model(data, "", true),
    mini = model(data, "a/b", true)
  assert.equal(g.list.length, 5)
  assert.equal(g.edges.length, 2)
  assert.equal(mini.list.length, 3)
  assert.equal(model(data, "isolated", true).list.length, 1)
  assert.equal(key("a/index#test"), "a/")
  layout(g, 402, 640)
  const before = g.list.map((v) => v.x)
  layout(mini, 300, 268)
  assert.deepEqual(
    g.list.map((v) => v.x),
    before,
  )
  const v = { x: 0, y: 0, k: 1 }
  zoom(v, 2, 110, 150)
  assert.equal(v.x, -110)
  const node = { px: 40, py: 25, label: [50, 50, 100, 100] }
  assert.equal(target([node], 70, 75), node)
})

test("filters all output and stages only permitted files", (t) => {
  const { write, vault, site, index, env } = fixture(t)
  const secret = "SYNTHETIC_OMIT_9531"
  for (const file of [
    ".git/x.md",
    ".obsidian/x.md",
    ".other.md",
    "Private/a.md",
    "sub/Drafts/n.md",
    "credentials.md",
    "secret.key",
    "missing.txt",
    "skip.md",
    "sub/secret.pem.md",
    "sub/hidden.svg",
    "private/x.jpg",
  ])
    write(file, secret)
  for (const [i, param] of [
    "draft: true",
    "draft: [false]",
    "publish: [true]",
    'private: "false"',
    '"private ": true',
    "private: yes",
    "publish: false",
    "password: value",
    "unlisted: true",
  ].entries())
    write(i + ".md", "---\n" + param + "\n---\n" + secret)
  write("leading.md", "\r\n  ---\r\nprivate: true\r\n---\r\n" + secret)
  write("visible.md", "---\nprivate: false\npublish: true\n---\nVisible")
  write(
    "a.md",
    "---\ntitle: Hello\ncustom: " +
      secret +
      "\n---\n# Hello\n\nPublic text\n<script>alert(1)</script>",
  )
  write("photo.jpg", "TEST_IMAGE_011")
  fs.symlinkSync(vault + "/skip.md", vault + "/linked.md")
  fs.symlinkSync(vault + "/Private", vault + "/external")
  for (const dir of ["../other", "/abs", "sub/../x", "external", "Private", ".git"])
    assert.throws(() => subdirectory(vault, dir))
  assert.throws(() => checkout("unused", "https://user:example@github.com/org/repo.git", "main"))
  function checkOutput() {
    for (const file of fs.readdirSync(site, { recursive: true })) {
      const f = site + "/" + file
      if (fs.statSync(f).isFile()) assert(!fs.readFileSync(f).includes(secret), file)
    }
  }
  env.EXCLUDE = "skip.md"
  assert(update(env))
  assert(index().visible.content.includes("Visible"))
  checkOutput()
  assert(!fs.existsSync(site + "/photo.jpg"))
  assert.equal(index().index.note, false)
  assert(index().a.content.includes("Public text"))
  env.ATTACHMENTS = "true"
  assert(update(env))
  assert.equal(fs.readFileSync(site + "/photo.jpg", "utf8"), "TEST_IMAGE_011")
  checkOutput()
  const html = fs.readFileSync(site + "/a.html", "utf8")
  assert.equal(html.match(/<h1/g).length, 1)
  assert(!html.includes("<script>alert"))
  assert(!html.includes("cdn.jsdelivr"))
  const notices = fs.readFileSync(site + "/static/licenses.txt", "utf8")
  for (const name of ["FlexSearch", "Lucide", "Nate Moore", "quartz-mobile", "jackyzha0"])
    assert(notices.includes(name), name)
  assert(!fs.existsSync(site + "/index.xml"))
  assert(!fs.existsSync(site + "/sitemap.xml"))
  env.INCLUDE = "x/**"
  assert(update(env))
  assert.equal(model(index(), "", false).list.length, 0)
  assert(fs.readFileSync(vault + "/a.md", "utf8").includes(secret))
})

for (const mode of ["git", "local"])
  test(mode + " sync, changes, failed build and recovery", (t) => {
    const { env, write, vault, site, index, data } = fixture(t)
    const git = (...args) =>
      execFileSync("git", args, {
        cwd: vault,
        env: { PATH: process.env.PATH, HOME: vault, GIT_CONFIG_NOSYSTEM: "1" },
      })
    if (mode === "git") {
      git("init", "-q", "-b", "notes")
      Object.assign(env, { SOURCE: "git", GIT_REPO: vault, GIT_BRANCH: "notes" })
    }
    env.VAULT_SUBDIR = "docs"
    function poll(commit = true) {
      if (mode === "git" && commit) {
        git("add", ".")
        git(
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.invalid",
          "commit",
          "-qm",
          "Synthetic change",
        )
      }
      return update(env, true)
    }
    write("docs/index.md", "Custom home")
    write("elsewhere.md", "Outside")
    assert(poll())
    assert(!poll(false))
    assert(!index().elsewhere)
    assert(index().index.content.includes("Custom home"))
    write("docs/Example.md", "Added")
    assert(poll())
    assert(index().example)
    write("docs/Example.md", "Edited")
    assert(poll())
    assert(index().example.content.includes("Edited"))
    fs.renameSync(vault + "/docs/Example.md", vault + "/docs/Renamed.md")
    assert(poll())
    assert(index().renamed && !index().example)
    const old = fs.readlinkSync(data + "/current")
    write("docs/Broken.md", "---\ninvalid: [\n---")
    assert.throws(() => poll())
    assert.equal(fs.readlinkSync(data + "/current"), old)
    assert(fs.existsSync(site + "/renamed.html"))
    fs.unlinkSync(vault + "/docs/Broken.md")
    fs.unlinkSync(vault + "/docs/Renamed.md")
    assert(poll())
    assert(!index().renamed)
    assert.equal(fs.readlinkSync(data + "/previous"), old)
    env.SITE_HOST = "demo.invalid/notes"
    assert(poll(false))
    assert(!poll(false))
    assert.equal(fs.readdirSync(data).filter((f) => f.startsWith("release-")).length, 2)
  })

test("build and lay out 500 notes with Unicode and long titles", (t) => {
  const { write, env, index, site } = fixture(t)
  for (let i = 0; i < 500; i++)
    write(
      "Folder/N" + i + ".md",
      "---\ntitle: " + "Łódź 東京 🌱 ".repeat(9) + i + "\n---\n[[N" + ((i + 1) % 500) + "]]",
    )
  update(env)
  const g = model(index(), "", false)
  assert.equal(g.list.length, 500)
  assert.equal(g.edges.length, 500)
  layout(g, 370, 580)
  for (const [i, v] of g.list.entries()) {
    assert(v.x >= v.r && v.y >= v.r && v.x + v.r <= 370 && v.y + v.r <= 580)
    for (const u of g.list.slice(0, i)) assert(Math.hypot(u.x - v.x, u.y - v.y) >= u.r + v.r)
  }
  assert(fs.existsSync(site + "/folder/n499.html"))
})

test("validation failure leaves the live site untouched", (t) => {
  const { write, env, data, site } = fixture(t)
  write("index.md", "Live copy")
  update(env)
  const current = fs.readlinkSync(data + "/current")
  write("index.md", "New copy")
  const phases = []
  assert.throws(
    () => update({ ...env, SITE_HOST: "invalid host" }, false, (phase) => phases.push(phase)),
    /Invalid SITE_HOST/,
  )
  assert.equal(phases.at(-1), "build or validation")
  assert.equal(fs.readlinkSync(data + "/current"), current)
  assert(fs.readFileSync(site + "/index.html", "utf8").includes("Live copy"))
  assert(update(env))
  assert(fs.readFileSync(site + "/index.html", "utf8").includes("New copy"))
})
