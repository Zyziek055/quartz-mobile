import { clamp } from "./layout.js"
export function draw(ctx, g, w, h, view, active, dark, full) {
  const { k, x, y } = view,
    ns = g.list
  ctx.clearRect(0, 0, w, h)
  const bg = dark ? "#19191f" : "#faf9ff",
    ink = dark ? "#e7e5f1" : "#2e2a41"
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = dark ? "#30303a" : "#e5e2ef"
  for (let a = (w / 2) % 22; a < w; a += 22)
    for (let b = (h / 2) % 22; b < h; b += 22) ctx.fillRect(a, b, 1.3, 1.3)
  const boxes = [],
    labels = []
  for (const v of ns) {
    v.px = v.x * k + x
    v.py = v.y * k + y
    v.hot = v === active || (!active && v === g.focus)
    v.near = !active || v === active || active.links.has(v.id)
    v.size = v.r * clamp(Math.sqrt(k), 0.82, 1.32)
    v.label = null
  }
  for (const [a, b] of g.edges) {
    const strong = a === active || b === active
    ctx.strokeStyle = strong ? "#ab8afb" : dark ? "#76718f" : "#9b93b8"
    ctx.globalAlpha = strong ? 1 : active ? 0.25 : 0.76
    ctx.lineWidth = strong ? 2 : 1.15
    ctx.beginPath()
    ctx.moveTo(a.px, a.py)
    ctx.lineTo(b.px, b.py)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  for (const v of ns) {
    const X = v.px,
      Y = v.py,
      r = v.size
    if (X < 0 || Y < 0 || X > w || Y > h) continue
    const c = v.hot
      ? dark
        ? "#ffcf89"
        : "#af5204"
      : v.tag
        ? dark
          ? "#75dccc"
          : "#087b6f"
        : dark
          ? "#bda4ff"
          : "#7142c0"
    ctx.globalAlpha = v.near ? 1 : 0.4
    ctx.fillStyle = c
    ctx.strokeStyle = c
    if (v.hot) {
      ctx.beginPath()
      ctx.arc(X, Y, r + 5, 0, Math.PI * 2)
      ctx.lineWidth = 1.6
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(X, Y, r, 0, Math.PI * 2)
    ctx.fill()
    if (v.tag) {
      ctx.beginPath()
      ctx.arc(X, Y, Math.max(1, r - 2), 0, Math.PI * 2)
      ctx.fillStyle = bg
      ctx.fill()
    }
    const m = r + (v.hot ? 7 : 4)
    boxes.push([X - m, Y - m, X + m, Y + m])
  }
  const order = ns
    .filter((v) => v.px >= 0 && v.py >= 0 && v.px <= w && v.py <= h)
    .sort(
      (a, b) =>
        Number(b.hot) - Number(a.hot) ||
        Number(b.near) - Number(a.near) ||
        Number(a.tag) - Number(b.tag),
    )
  ctx.globalAlpha = 1
  const fs = full ? 14 : 13
  ctx.font = "500 " + fs + "px -apple-system,system-ui,Arial,DejaVu Sans,sans-serif"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  for (const v of order) {
    if (active && !v.near) continue
    if (labels.length >= 110) break
    const X = v.px,
      Y = v.py,
      r = v.size + (v.hot ? 10 : 6),
      bh = fs + 6
    let done = false
    for (const cap of [Math.min(w - 18, 180), 92, 65]) {
      const msg = shorten(ctx, v.title, cap - 10)
      const bw = Math.ceil(ctx.measureText(msg).width) + 9
      for (const [tx, ty] of [
        [X, Y + r + bh / 2],
        [X, Y - r - bh / 2],
        [X + r + bw / 2, Y],
        [X - r - bw / 2, Y],
        [X + bw * 0.3, Y + r + bh / 2],
        [X - bw * 0.3, Y + r + bh / 2],
        [X + bw * 0.3, Y - r - bh / 2],
        [X - bw * 0.3, Y - r - bh / 2],
        [X + r + bw / 2, Y + bh * 0.6],
        [X - r - bw / 2, Y + bh * 0.6],
        [X + r + bw / 2, Y - bh * 0.6],
        [X - r - bw / 2, Y - bh * 0.6],
      ]) {
        const cx = clamp(tx, bw / 2 + 4, w - bw / 2 - 4),
          cy = ty
        const b = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2]
        if (
          b[1] < 3 ||
          b[3] > h - 3 ||
          boxes.some(
            (q) => b[0] < q[2] + 1 && b[2] > q[0] - 1 && b[1] < q[3] + 1 && b[3] > q[1] - 1,
          )
        )
          continue
        v.label = b
        boxes.push(b)
        labels.push(b)
        ctx.fillStyle = bg
        ctx.globalAlpha = 0.95
        ctx.fillRect(b[0], b[1], bw, bh)
        ctx.globalAlpha = 1
        ctx.fillStyle = v.hot
          ? dark
            ? "#ffcf89"
            : "#994600"
          : v.tag
            ? dark
              ? "#7bdfcf"
              : "#087366"
            : ink
        ctx.fillText(msg, cx, cy + 0.5)
        done = true
        break
      }
      if (done) break
    }
  }
  return labels
}
export function target(ns, x, y) {
  let nearest = null,
    best = 22
  for (const v of ns) {
    const b = v.label
    if (b && x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) return v
    const d = Math.hypot(x - v.px, y - v.py)
    if (d < best) {
      nearest = v
      best = d
    }
  }
  return nearest
}
export function zoom(v, scale, x, y) {
  const next = clamp(scale, 0.65, 6)
  v.x = x - ((x - v.x) * next) / v.k
  v.y = y - ((y - v.y) * next) / v.k
  v.k = next
}

// Bound text measurement cost during pinch and pan, even with very long titles.
function shorten(ctx, title, width) {
  const text = title.replace(/\s+/g, " ").trim()
  const chars = Array.from(text).slice(0, 100)
  if (chars.join("") === text && ctx.measureText(text).width <= width) return text
  let low = 1,
    high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(chars.slice(0, mid).join("") + "…").width <= width) low = mid
    else high = mid - 1
  }
  return chars.slice(0, low).join("") + "…"
}
