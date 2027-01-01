import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from "d3-force"
export const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
export function key(id) {
  return id
    .split("#")[0]
    .replace(/^\//, "")
    .replace(/(^|\/)index$/, "$1")
}
export function model(data, here, local) {
  const nodes = new Map(),
    edges = []
  function add(id, title, tag = false) {
    if (!nodes.has(id))
      nodes.set(id, { id, title: String(title || id || "Home"), tag, links: new Set() })
  }
  function link(a, b) {
    const x = nodes.get(a),
      y = nodes.get(b)
    if (!x || !y || a === b || x.links.has(b)) return
    x.links.add(b)
    y.links.add(a)
    edges.push([x, y])
  }
  for (const [path, x] of Object.entries(data)) if (x.note) add(key(path), x.title)
  for (const [path, x] of Object.entries(data)) {
    if (!x.note) continue
    const id = key(path)
    for (const tag of x.tags || []) {
      const dest = "tags/" + tag
      if (data[dest]) {
        add(dest, "#" + tag, true)
        link(id, dest)
      }
    }
    for (const to of x.links || []) link(id, key(to))
  }
  const focus = nodes.get(here),
    close = Boolean(local && here && focus)
  const list = [...nodes.values()].filter((n) => !close || n === focus || focus.links.has(n.id))
  list.sort(
    (a, b) =>
      Number(b === focus) - Number(a === focus) ||
      b.links.size - a.links.size ||
      a.id.localeCompare(b.id),
  )
  const visible = new Set(list)
  return { list, edges: edges.filter(([a, b]) => visible.has(a) && visible.has(b)), close, focus }
}

// Simulate in world coordinates. Fit separately per canvas and adapt node
// radius to the closest pair on dense displays.
export function layout(g, w, h) {
  const ns = g.list,
    N = ns.length
  if (!N) return
  const W = w - 2 * Math.min(48, w * 0.15),
    H = h - 2 * Math.min(37, h * 0.16)
  ns.forEach((v, i) => {
    const a = 2.39996323 * i,
      r = Math.sqrt(i) * 27
    Object.assign(v, {
      x: r * Math.cos(a),
      y: r * Math.sin(a),
      vx: 0,
      vy: 0,
      r: clamp(4 + Math.sqrt(v.links.size) * 1.6, 4.4, 9),
    })
  })
  const simulation = forceSimulation(ns)
    .stop()
    .force(
      "links",
      forceLink(g.edges.map(([source, target]) => ({ source, target })))
        .distance(54)
        .strength(0.55),
    )
    .force("repel", forceManyBody().strength(-95).distanceMax(180))
    .force("x", forceX().strength(0.045))
    .force("y", forceY().strength(0.045))
    .force("collision", forceCollide(21).iterations(2))
  simulation.tick(N > 150 ? 50 : 105)
  for (const [axis, len, space] of [
    ["x", w, W],
    ["y", h, H],
  ]) {
    const vals = ns.map((v) => v[axis]),
      min = Math.min(...vals),
      max = Math.max(...vals)
    const scale = (space * Math.min(1, Math.sqrt((N - 1) / 5))) / Math.max(max - min, 1)
    for (const v of ns) v[axis] = len / 2 + (v[axis] - (min + max) / 2) * scale
  }
  const sorted = [...ns].sort((a, b) => a.x - b.x)
  sorted.forEach((v, i) => {
    for (let j = i + 1; j < N && sorted[j].x - v.x < 20; j++) {
      const u = sorted[j],
        limit = 0.46 * Math.hypot(u.x - v.x, u.y - v.y)
      u.r = Math.min(u.r, limit)
      v.r = Math.min(v.r, limit)
    }
  })
}
