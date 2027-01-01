import { key, layout, model } from "./layout.js"
import { draw, target, zoom } from "./draw.js"
const el = (tag, c, txt) => {
  const t = document.createElement(tag)
  t.className = c
  if (txt !== undefined) t.textContent = txt
  return t
}
const icons = {
  expand: "M9 4H4v5 M15 4h5v5 M4 15v5h5 M15 20h5v-5",
  close: "M6 6l12 12M6 18L18 6",
  fit: "M8 3H3v5 M16 3h5v5 M3 16v5h5 M16 21h5v-5 M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
}
function button(icon, label, fn) {
  const b = el("button", "jg-btn")
  b.type = "button"
  b.setAttribute("aria-label", label)
  b.innerHTML =
    '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[icon] +
    '"/></svg>'
  b.onclick = fn
  return b
}
function mount(host, data, here) {
  const global = model(data, here, false),
    local = model(data, here, true)
  const byId = new Map(global.list.map((n) => [n.id, n]))
  if (!global.list.length) {
    const empty = el("p", "empty", "No published notes yet.")
    host.prepend(empty)
    return () => empty.remove()
  }
  const home = here === "",
    mini = local
  const root = el("section", "jg2 jg-card")
  if (home) root.classList.add("jg-overview")
  const dialog = el("dialog", "jg2 jg-full")
  dialog.setAttribute("aria-label", "Graph view")
  const top = el("div", "jg-head"),
    cv = el("canvas", "jg-cv"),
    pop = el("canvas", "jg-cv")
  const bar = el("div", "jg-head"),
    foot = el("div", "jg-foot"),
    info = el("div", "jg-info"),
    ctrl = el("div", "jg-ctrl")

  function header(row, msg, g) {
    const t = el("div", "jg-name", msg)
    const count = g.list.filter((n) => !n.tag).length
    row.append(t, el("span", "jg-count", count + (count === 1 ? " note" : " notes")))
  }
  header(top, mini.close ? "Local graph" : "Graph view", mini)
  header(bar, "Graph view", global)
  const expand = button("expand", "Open full graph", () => open(null))
  top.append(expand)
  for (const canvas of [cv, pop])
    canvas.setAttribute("aria-label", "Note graph. Select a note or its label.")
  bar.append(button("close", "Close graph", () => dialog.close()))
  root.append(top, cv)
  dialog.append(bar, pop, foot)
  foot.append(info, ctrl)

  const list = el("details", "graph-text")
  list.append(el("summary", "", "Graph as text"))
  function link(v) {
    const a = el("a", "jg-link", v.title)
    a.href = new URL(
      "../" + v.id.split("/").map(encodeURIComponent).join("/"),
      window.quartzStaticUrl,
    ).href
    a.title = v.title
    return a
  }
  list.ontoggle = () => {
    if (!list.open || list.children.length > 1) return
    for (const n of mini.list) {
      const row = el("div", "")
      row.append(
        link(n),
        document.createTextNode(" — " + (n.links.size ? "Connected to " : "Isolated")),
      )
      for (const id of n.links) {
        const other = byId.get(id)
        if (other) row.append(link(other), document.createTextNode(" "))
      }
      list.append(row)
    }
  }
  const wrap = el("div", "graph-wrap")
  wrap.append(root, list)
  if (home || host.matches("aside")) host.prepend(wrap)
  else host.querySelector("article").after(wrap)
  document.body.append(dialog)
  info.setAttribute("aria-live", "polite")
  const view = { x: 0, y: 0, k: 1 },
    plain = { x: 0, y: 0, k: 1 }
  let active = null,
    raf = 0,
    oldW = 0,
    oldH = 0
  function paint(canvas, g, full, relayout) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w < 80 || h < 80) return
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const pw = Math.round(w * dpr),
      ph = Math.round(h * dpr)
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw
      canvas.height = ph
      relayout = true
    }
    if (relayout || g.list[0]?.x === undefined) layout(g, w, h)
    const ctx = canvas.getContext("2d")
    ctx.setTransform(pw / w, 0, 0, ph / h, 0, 0)
    const dark = getComputedStyle(root).getPropertyValue("--jg-mode").trim() === "dark"
    draw(ctx, g, w, h, full ? view : plain, full ? active : null, dark, full)
  }
  function refresh() {
    if (!root.isConnected) return
    if (dialog.open) {
      const resized = pop.clientWidth !== oldW || pop.clientHeight !== oldH
      if (resized) {
        Object.assign(view, plain)
        oldW = pop.clientWidth
        oldH = pop.clientHeight
      }
      paint(pop, global, true, resized)
    } else paint(cv, mini, false, false)
  }
  function frame() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0
        refresh()
      })
  }
  function select(v) {
    active = v
    info.replaceChildren()
    if (v) {
      const a = link(v)
      a.textContent += " ↗"

      a.title = v.title
      info.append(
        a,
        el("span", "jg-meta", v.links.size + (v.links.size === 1 ? " connection" : " connections")),
      )
    } else info.append(el("span", "jg-help", "Tap a node or label"))
    frame()
  }
  function open(v) {
    if (dialog.open) return
    oldW = oldH = 0
    dialog.showModal()
    document.documentElement.classList.add("jg-open")
    select(v ? byId.get(v.id) : null)
    refresh()
  }
  const pts = new Map()
  dialog.onclose = () => {
    document.documentElement.classList.remove("jg-open")
    pts.clear()
    refresh()
  }
  function adjust(k) {
    zoom(view, k, pop.clientWidth / 2, pop.clientHeight / 2)
    frame()
  }
  ctrl.append(
    button("minus", "Zoom out", () => adjust(view.k / 1.35)),
    button("fit", "Fit graph", () => {
      Object.assign(view, plain)
      select(null)
    }),
    button("plus", "Zoom in", () => adjust(view.k * 1.35)),
  )
  function point(canvas, e) {
    const r = canvas.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  cv.onclick = (e) => open(target(mini.list, ...point(cv, e)))
  let start = null
  function fingers() {
    const [a, b] = Array.from(pts.values())
    return b
      ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]))]
      : [a[0], a[1], 1]
  }
  pop.onwheel = (e) => {
    e.preventDefault()
    zoom(view, view.k * Math.exp(-e.deltaY * 0.002), ...point(pop, e))
    frame()
  }
  pop.onpointerdown = (e) => {
    if (pts.size >= 2) return
    pop.setPointerCapture(e.pointerId)
    pts.set(e.pointerId, point(pop, e))
    start = pts.size === 1 ? point(pop, e) : null
  }
  pop.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return
    const before = fingers(),
      p = point(pop, e)
    pts.set(e.pointerId, p)
    if (start && Math.hypot(p[0] - start[0], p[1] - start[1]) < 6) return
    start = null
    const after = fingers()
    zoom(view, (view.k * after[2]) / before[2], before[0], before[1])
    view.x += after[0] - before[0]
    view.y += after[1] - before[1]
    frame()
  }
  pop.onpointerup = (e) => {
    if (!pts.has(e.pointerId)) return
    if (start) select(target(global.list, ...point(pop, e)))
    pts.delete(e.pointerId)
    start = null
  }
  pop.onpointercancel = pop.onlostpointercapture = (e) => {
    if (pts.delete(e.pointerId)) start = null
  }
  const ob = new ResizeObserver(frame)
  ob.observe(cv)
  ob.observe(pop)
  const theme = new MutationObserver(frame)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["saved-theme"] })
  function dispose() {
    ob.disconnect()
    theme.disconnect()
    cancelAnimationFrame(raf)
    if (dialog.open) dialog.close()
    dialog.remove()
    wrap.remove()
    document.documentElement.classList.remove("jg-open")
  }
  refresh()
  return dispose
}

let dispose,
  serial = 0
const wide = matchMedia("(min-width:1201px)")
function reset() {
  serial++
  dispose?.()
  dispose = null
}
async function init() {
  reset()
  const ticket = serial
  // Visibility checks in the upstream explorer can fail during WebKit SPA swaps.
  if (matchMedia("(max-width:800px)").matches) {
    document.querySelector(".explorer")?.classList.add("collapsed")
    document.querySelector(".mobile-explorer")?.setAttribute("aria-expanded", "false")
    document.documentElement.classList.remove("mobile-no-scroll")
  }
  const here = key(document.body.dataset.slug || "")
  const host = document.querySelector(wide.matches && here ? "aside.right" : "main.center")
  if (!host || !document.querySelector("article")) return
  const data = await fetchData
  if (here && !data[document.body.dataset.slug]?.note) return
  if (ticket === serial && host.isConnected) dispose = mount(host, data, here)
}
document.addEventListener("prenav", reset)
document.addEventListener("nav", init)
wide.addEventListener("change", init)
init()
