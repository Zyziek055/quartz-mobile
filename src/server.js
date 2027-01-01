import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { Worker } from "node:worker_threads"
const types = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  json: "application/json",
  webmanifest: "application/manifest+json",
  png: "image/png",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  gif: "image/gif",
  avif: "image/avif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  ogg: "audio/ogg",
  wav: "audio/wav",
  webm: "video/webm",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  txt: "text/plain",
}
const current = path.resolve(process.env.DATA_DIR || "data", "current/site")
const worker = new Worker(new URL("./sync.js", import.meta.url))
worker.on("error", () => process.exit(1))
http
  .createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store")
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("X-Robots-Tag", "noindex, nofollow")
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    )
    function end(status) {
      res.writeHead(status)
      res.end(http.STATUS_CODES[status])
    }
    if (!["GET", "HEAD"].includes(req.method)) return end(405)
    try {
      const url = decodeURIComponent(req.url.split("?")[0])
      if (url === "/healthz") return end(fs.existsSync(current + "/index.html") ? 200 : 503)
      if (
        !url.startsWith("/") ||
        url.includes("\\") ||
        url.split("/").some((s) => s.startsWith("."))
      )
        return end(400)
      const base = fs.realpathSync(current)
      const file = base + url
      const stat = (f) => fs.statSync(f, { throwIfNoEntry: false })
      if (!url.endsWith("/") && stat(file)?.isDirectory() && !stat(file + ".html")) {
        res.writeHead(308, { Location: encodeURIComponent(path.basename(url)) + "/" })
        return res.end()
      }
      const target = url.endsWith("/")
        ? file + "index.html"
        : stat(file)?.isFile()
          ? file
          : file + ".html"
      const type = types[path.extname(target).slice(1).toLowerCase()]
      if (!type || !stat(target)?.isFile() || !fs.realpathSync(target).startsWith(base + "/"))
        return end(404)
      res.setHeader("Content-Type", type)
      if (req.method === "HEAD") return res.end()
      fs.createReadStream(target)
        .on("error", () => res.destroy())
        .pipe(res)
    } catch {
      return end(404)
    }
  })
  .listen(
    Number(process.env.HTTP_PORT || 8080),
    process.env.DATA_DIR === "/data" ? "0.0.0.0" : "127.0.0.1",
  )
