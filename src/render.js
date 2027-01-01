import fs from "node:fs"
import path from "node:path"
import { execFileSync } from "node:child_process"
import { parse, stringify } from "yaml"
import * as html from "parse5"
import { buildSync } from "esbuild"

const read = (f) => fs.readFileSync(f, "utf8")
function attr(node, key) {
  return node.attrs?.find((x) => x.name === key)
}
function text(node) {
  return node.value ?? node.childNodes?.map(text).join("") ?? ""
}

// Keep the Quartz document and SPA intact. Replace the head's inline loader
// with an external script so the server can forbid inline JavaScript.
function decorate(file, site, skip) {
  const doc = html.parse(read(file))
  const base = path.relative(path.dirname(file), site) || "."
  let head, title, article
  function visit(parent) {
    parent.childNodes = parent.childNodes?.filter((node) => {
      // The stock explorer's optional callbacks need eval. Use its built-in defaults.
      if (attr(node, "data-data-fns"))
        node.attrs = node.attrs.filter((a) => a.name !== "data-data-fns")
      // parse5 serializes self-closing tags as plain HTML. A self-canonical
      // would then look like an alias redirect to Quartz's SPA router.
      if (node.tagName === "link" && attr(node, "rel")?.value === "canonical") return false
      const src = attr(node, "src")?.value
      const href = attr(node, "href")?.value
      if (node.tagName === "head") head = node
      if (node.tagName === "article") article = node
      if (node.tagName === "h1" && attr(node, "class")?.value.includes("article-title"))
        title = node
      if (
        node.tagName === "script" &&
        (!src ||
          !/^([.]+\/)+(pre|post)script-[\da-f]+\.js$|^([.]+\/)+static\/resource-after-[\da-f]+\.js$/.test(
            src,
          ) ||
          skip.has(path.basename(src)))
      )
        return false
      if (
        node.tagName === "base" ||
        node.tagName === "noscript" ||
        (node.tagName === "meta" && attr(node, "http-equiv"))
      )
        return false
      if (node.tagName === "link" && href?.startsWith("https://cdn.jsdelivr.net/")) return false
      if (node.tagName === "meta" && attr(node, "name")?.value === "viewport")
        attr(node, "content").value += ", viewport-fit=cover"
      visit(node)
      return true
    })
  }
  visit(doc)
  if (!head) throw Error("Missing head")
  const prefix = base + "/static/"
  const extra = html.parseFragment(`<script data-persist="true" src="${prefix}boot.js"></script>
 <link rel="manifest" href="${prefix}app.webmanifest"><link rel="apple-touch-icon" href="${prefix}apple.png">
 <link rel="stylesheet" href="${prefix}katex/katex.min.css"><link rel="stylesheet" href="${prefix}mobile.css">
 <script data-persist="true" type="module" src="${prefix}graph.js"></script>`).childNodes
  head.childNodes.unshift(extra.shift())
  head.childNodes.push(...extra)
  const wrapper = article?.childNodes.find((n) => n.tagName)
  const block = wrapper?.childNodes.find((n) => n.tagName)
  const first = block?.childNodes.find((n) => n.tagName)
  if (
    title &&
    first?.tagName === "h1" &&
    (attr(first, "data-heading")?.value ?? text(first)).trim() === text(title).trim()
  ) {
    // Keep the original anchor target.
    title.attrs.push(...first.attrs.filter((a) => a.name === "id"))
    wrapper.childNodes.splice(wrapper.childNodes.indexOf(block), 1)
  }
  fs.writeFileSync(file, html.serialize(doc))
}

export function render(work, input, source, host) {
  const site = work + "/site",
    assets = site + "/static"
  const config = parse(read("src/quartz.yaml"))
  if (!/^[a-z0-9.-]+(:\d+)?(\/[\w-]+)*$/i.test(host)) throw Error("Invalid SITE_HOST")
  config.configuration.baseUrl = host
  fs.writeFileSync(work + "/config.yaml", stringify(config))
  execFileSync(
    process.execPath,
    [
      "quartz/bootstrap-cli.mjs",
      "build",
      "-C",
      work + "/config.yaml",
      "-c",
      "1",
      "-d",
      input,
      "-o",
      site,
    ],
    {
      cwd: ".engine",
      env: { PATH: process.env.PATH, HOME: "/tmp" },
      timeout: 300000,
      stdio: "pipe",
    },
  )
  const indexFile = assets + "/contentIndex.json",
    index = JSON.parse(read(indexFile))
  for (const slug of source.notes) {
    if (!index[slug] || !fs.statSync(site + "/" + slug + ".html").size)
      throw Error("Incomplete build")
    index[slug].note = slug !== "index" || !source.generated
  }
  fs.writeFileSync(indexFile, JSON.stringify(index))
  // Quartz imports the router after its components. A quick page change in
  // WebKit can cancel that last request. Keep the order in one local module.
  const postscript = fs.readdirSync(site).find((f) => /^postscript-[\da-f]+\.js$/.test(f))
  if (!postscript) throw Error("Missing Quartz script loader")
  const loader = path.join(site, postscript)
  buildSync({
    entryPoints: [loader],
    bundle: true,
    format: "esm",
    minify: true,
    outfile: loader,
    allowOverwrite: true,
  })
  const skip = new Set()
  for (const f of fs.readdirSync(assets)) {
    if (
      f.startsWith("resource-after-") &&
      read(assets + "/" + f).includes("cdn.jsdelivr.net/npm/katex")
    ) {
      skip.add(f)
      fs.unlinkSync(assets + "/" + f)
    }
  }
  // Include licenses with the generated browser bundles.
  const notices = [
    "LICENSE",
    "docs/FLEXSEARCH-LICENSE.txt",
    ".engine/LICENSE.txt",
    ".engine/node_modules/@lucide/icons/LICENSE",
    ".engine/node_modules/micromorph/LICENSE",
    // The enabled Quartz Community plugins share this notice.
    ".engine/node_modules/@quartz-community/search/LICENSE",
    ...["d3-force", "d3-dispatch", "d3-timer", "d3-quadtree", "katex"].map(
      (name) => "node_modules/" + name + "/LICENSE",
    ),
  ]
  fs.writeFileSync(assets + "/licenses.txt", notices.map((f) => f + "\n" + read(f)).join("\n"))
  for (const f of fs.readdirSync(site, { recursive: true })) {
    if (f.endsWith(".html")) decorate(site + "/" + f, site, skip)
  }
  for (const f of ["icon.png", "apple.png", "app.webmanifest", "boot.js", "mobile.css"])
    fs.copyFileSync("web/" + f, assets + "/" + f)
  fs.copyFileSync("web/icon.png", assets + "/og-image.png")
  fs.cpSync("node_modules/katex/dist/fonts", assets + "/katex/fonts", { recursive: true })
  fs.copyFileSync("node_modules/katex/dist/katex.min.css", assets + "/katex/katex.min.css")
  fs.copyFileSync("node_modules/katex/LICENSE", assets + "/katex/LICENSE.txt")
  buildSync({
    entryPoints: ["web/graph.js"],
    bundle: true,
    format: "esm",
    outfile: assets + "/graph.js",
    minify: true,
  })
  const home = read(site + "/index.html")
  for (const part of [
    "static/graph.js",
    "static/boot.js",
    "postscript-",
    "prescript-",
    'class="search"',
  ]) {
    if (!home.includes(part)) throw Error("Missing frontend")
  }
  for (const file of [
    "index.html",
    "static/contentIndex.json",
    "static/graph.js",
    "static/mobile.css",
    "static/icon.png",
  ]) {
    if (!fs.statSync(site + "/" + file).size) throw Error("Empty asset")
  }
}
