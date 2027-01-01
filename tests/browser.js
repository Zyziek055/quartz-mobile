import { chromium, webkit } from "playwright"
import assert from "node:assert/strict"
import fs from "node:fs"

const base = process.env.TEST_URL || "http://127.0.0.1:8080/"
for (const [file, status] of [
  ["healthz", 200],
  ["", 200],
  ["agents/context-engineering", 200],
  ["static/contentIndex.json", 200],
  ["static/app.webmanifest", 200],
  ["static/apple.png", 200],
  ["static/icon.png", 200],
  [".git/config", 400],
  ["digest", 404],
  ["index.xml", 404],
  ["missing", 404],
]) {
  const result = await fetch(base + file)
  assert.equal(result.status, status, file)
  assert.equal(result.headers.get("cache-control"), "no-store")
  await result.arrayBuffer()
}
assert.equal((await fetch(base, { method: "POST" })).status, 405)
const sizes = [
  [402, 874],
  [375, 667],
  [874, 402],
  [1440, 900],
]
fs.mkdirSync("test-results", { recursive: true })
for (const engine of [webkit, chromium]) {
  const browser = await engine.launch({
    executablePath: engine === webkit ? process.env.WEBKIT_PATH : undefined,
  })
  try {
    for (const [width, height] of sizes) {
      const mobile = width < 1200
      const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: mobile,
        isMobile: mobile,
      })
      p.setDefaultTimeout(4500)
      const errors = []
      p.on("pageerror", (e) => errors.push(e.message))
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url())
      })
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text())
      })
      p.on("request", (r) => {
        if (!r.url().startsWith(base)) errors.push(r.url())
        if (r.url().startsWith(base + "static/scripts/"))
          errors.push("Unbundled script: " + r.url())
      })
      // Record text actually painted by the native canvas, including its tap target.
      await p.addInitScript(() => {
        const proto = CanvasRenderingContext2D.prototype
        const fill = proto.fillText,
          clear = proto.clearRect
        proto.clearRect = function (...args) {
          this.canvas.labels = []
          return clear.apply(this, args)
        }
        proto.fillText = function (...args) {
          this.canvas.labels.push(args)
          return fill.apply(this, args)
        }
      })
      const shot = async (name) => {
        await p.waitForTimeout(220)
        await p.screenshot({ path: "test-results/" + engine.name() + width + "-" + name + ".png" })
        assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
      }
      const click = (label) => p.getByRole("button", { name: label, exact: true }).click()
      await p.goto(base)
      const card = p.locator(".jg-card canvas")
      await card.waitFor()
      assert.equal(await p.locator(".jg-card .jg-count").textContent(), "19 notes")
      assert.equal(await p.locator("html").getAttribute("saved-theme"), "dark")
      await shot("home")
      assert(await card.evaluate((c) => c.labels.length >= 10))
      await p.evaluate(() => scrollTo(0, document.body.scrollHeight))
      assert(
        await p
          .locator("article")
          .innerText()
          .then((s) => s.includes("sample notes")),
      )
      if (width === 402) await p.waitForFunction(() => scrollY > 0)
      await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" }))
      await click("Open full graph")
      await shot("full")
      const canvas = p.locator("dialog canvas")
      if (engine === chromium && mobile) {
        const cdp = await p.context().newCDPSession(p)
        const touch = (type, ...xs) =>
          cdp.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: xs.map((x, id) => ({ x, y: 190, id })),
          })
        const snapshot = () => canvas.evaluate((c) => c.toDataURL())
        const before = await snapshot()
        await touch("touchStart", 110, 205)
        await touch("touchMove", 75, 300)
        await touch("touchEnd")
        await p.waitForTimeout(120)
        const pinched = await snapshot()
        assert.notEqual(pinched, before, "Pinch must change the graph")
        await touch("touchStart", 180)
        await touch("touchMove", 220)
        await touch("touchEnd")
        await p.waitForTimeout(120)
        assert.notEqual(await snapshot(), pinched, "Pan must change the graph")
      }
      for (const action of ["Zoom in", "Zoom out", "Fit graph"]) await click(action)
      await p.waitForTimeout(100)
      const [label, x, y] = await canvas.evaluate(
        (c) =>
          c.labels.find(([s]) => s === "Context Engineering") ||
          c.labels.find(([s]) => !s.startsWith("#") && s !== "Demo notebook"),
      )
      console.log(engine.name(), width, label)
      if (mobile) await canvas.tap({ position: { x, y } })
      else await canvas.click({ position: { x, y } })
      const link = p.locator("dialog .jg-link")
      await link.waitFor()
      await shot("selected")
      await link.click()
      await p.locator(".jg-card .jg-name", { hasText: "Local graph" }).waitFor()
      const url = p.url()
      await shot("spa")
      assert.equal(await p.locator(".jg-card").count(), 1)
      await click("Open full graph")
      await click("Close graph")
      assert.equal(p.url(), url)
      await p.goBack()
      await p.locator('body[data-slug="index"]').waitFor()
      await p.goForward()
      await p.locator(".jg-card .jg-name", { hasText: "Local graph" }).waitFor()
      await p.goto(base + "agents/context-engineering")
      await card.waitFor()
      await shot("note")
      await p.locator("article a").first().click()
      await p.waitForURL("**/agents/agent-skills")
      await p.locator(".darkmode").click()
      await p.locator('html[saved-theme="light"]').waitFor()
      await shot("light")
      await p.locator(".search-button").click()
      await p.locator(".search-bar").fill("Journal")
      await p.locator(".search-layout .result-card:not(.no-match)").first().waitFor()
      await shot("search")
      await p.locator(".search-layout .result-card:not(.no-match)").first().click()
      await p.waitForURL("**/notebook/journal")
      assert.equal(await p.locator(".jg-card .jg-count").textContent(), "1 note")
      assert.equal(await p.locator("dialog.jg-full").count(), 1)
      await p.locator(".graph-text summary").click()
      await p.locator(".graph-text a").first().waitFor()
      await p.goto(base + "agents/context-engineering")
      await p.locator("a[href$='tags/agents']").first().click()
      await p.waitForURL("**/tags/agents")
      await p.locator(".section-ul a").first().waitFor()
      await p.goto(base + "learning/gradient-descent")
      await p.locator(".katex").first().waitFor()
      await p.goto(base + "learning/relu")
      await p.locator("pre code").waitFor()
      await p.waitForFunction(() => typeof window.spaNavigate === "function")
      if (width === 402) {
        await p.locator(".mobile-explorer").click()
        await p.locator(".explorer-ul a").first().waitFor()
        await shot("explorer")
      }
      assert.deepEqual(errors, [])
      await p.close()
    }
  } finally {
    await browser.close()
  }
}
