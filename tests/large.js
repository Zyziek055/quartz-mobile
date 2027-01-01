import { chromium, webkit } from "playwright"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import assert from "node:assert/strict"

// A real local publisher plus a prefix-stripping proxy simulated by Playwright.
const root = fs.mkdtempSync(path.join(os.tmpdir(), "qm-large-"))
const vault = root + "/vault"
fs.mkdirSync(vault + "/Folder", { recursive: true })
for (let i = 0; i < 499; i++)
  fs.writeFileSync(vault + "/Folder/N" + i + ".md", "[[N" + ((i + 1) % 499) + "]]")
const name = "Zażółć 東京 🌱 ".repeat(11).trim()
fs.writeFileSync(vault + "/Folder/Łódź.md", "---\ntitle: " + name + "\n---\n## Section\n\n[[N1]]")
const server = spawn(process.execPath, ["src/server.js"], {
  env: {
    PATH: process.env.PATH,
    SOURCE: "local",
    DATA_DIR: root + "/data",
    VAULT_PATH: vault,
    HTTP_PORT: "18096",
    SITE_HOST: "example.invalid/notes",
  },
  stdio: "inherit",
})
const url = "http://127.0.0.1:18096/"
try {
  for (let i = 0; i < 100 && !fs.existsSync(root + "/data/current/site"); i++) await delay(200)
  assert.equal((await fetch(url + "healthz")).status, 200)
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch({
      executablePath: engine === webkit ? process.env.WEBKIT_PATH : undefined,
    })
    try {
      const p = await browser.newPage({
        viewport: { width: 402, height: 874 },
        hasTouch: true,
        isMobile: true,
      })
      p.setDefaultTimeout(8000)
      await p.route("**/*", async (r) => {
        const target = r.request().url()
        if (!target.startsWith(url + "notes/")) return r.abort()
        await r.continue({ url: target.replace(url + "notes/", url) })
      })
      await p.goto(url + "notes/")
      await p.locator(".jg-card canvas").waitFor()
      assert.equal(await p.locator(".jg-card .jg-count").textContent(), "500 notes")
      await p.locator(".jg-card button").click()
      await p.locator('[aria-label="Fit graph"]').click()
      await p.locator('[aria-label="Close graph"]').click()
      await p.locator(".graph-text summary").click()
      const note = p.getByRole("link", { name, exact: true }).first()
      const href = await note.getAttribute("href")
      assert.equal(decodeURI(href), url + "notes/folder/łódź")
      await p.goto(href + "#section")
      await p.locator("#section").waitFor()
      assert.equal(await p.locator(".article-title").textContent(), name)
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
      await p.locator(".graph-text summary").click()
      assert.equal(
        await p.locator('.graph-text a[title="N1"]').first().getAttribute("href"),
        url + "notes/folder/n1",
      )
      console.log(engine.name(), "500 notes, prefix, Unicode and anchor passed")
    } finally {
      await browser.close()
    }
  }
} finally {
  if (server.exitCode === null) {
    server.kill()
    await once(server, "exit")
  }
  fs.rmSync(root, { recursive: true, force: true })
}
