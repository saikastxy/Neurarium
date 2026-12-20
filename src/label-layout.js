// All coordinates below are CSS pixels. Export scales the same layout as the
// viewer. Only explicitly dragged centers are stored, in viewport proportions.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const overlap = (a, b, gap = 0) => a.x < b.x+b.w+gap && b.x < a.x+a.w+gap &&
  a.y < b.y+b.h+gap && b.y < a.y+a.h+gap

function lines(text, limit, measure) {
  const output = []
  let row = ''
  for (const token of text.match(/[a-zA-Z0-9+]+-?|\s+|./gu) || []) {
    if (row && measure(row+token) > limit) {
      output.push(row.trim())
      row = ''
    }
    // A very long word may have no space at which to wrap.
    if (measure(token) > limit) {
      for (const ch of token) {
        if (row && measure(row+ch) > limit) {
          output.push(row)
          row = ''
        }
        row += ch
      }
    } else row += row ? token : token.trimStart()
  }
  if (row) output.push(row.trim())
  return output
}

export function measureLabel(m, language, width, height, note, measure, count = 1) {
  const compact = width < 850 || height < 500
  const dense = count >= 9 && height < 530
  const pad = dense ? 6 : compact ? 8 : 10
  const codeFont = 'bold ' + (compact ? 12 : 14) + 'px Arial,sans-serif'
  const cnFont = '500 ' + (compact ? 12 : 13) + 'px "PingFang SC","Microsoft YaHei",sans-serif'
  const enFont = (language === 'both' ? '500 ' : '600 ') + (compact ? 11 : 12) + 'px Arial,sans-serif'
  const codeWidth = Math.ceil(measure(m.id, codeFont))
  const offset = codeWidth + pad
  const limit = Math.min(250, Math.max(168, width*(dense ? .30 : .265))) - 2*pad - (note ? 12 : 0)
  const rows = []
  function append(text, font) {
    const indent = rows.length ? 0 : offset
    for (const row of lines(text, limit-indent, s => measure(s, font))) {
      rows.push({ text:row, font, indent })
    }
  }
  if (language === 'zh' || language === 'both') append(m.name.replace(/ (V[134]A?|MT\+|OP2)$/, ''), cnFont)
  if (language === 'en' || language === 'both') append(m.en, enFont)
  const line = dense ? 13 : compact ? 14 : 16
  const w = Math.ceil(Math.max(codeWidth, ...rows.map(r => r.indent + measure(r.text,r.font)))) + pad*2 + (note ? 12 : 0)
  const h = rows.length <= 1 ? (compact ? 28 : 32) : rows.length*line + (dense ? 6 : compact ? 9 : 12)
  return { m, w, h, rows, codeFont, line, pad, note }
}

export function fitLabel(box, center, w, h, obstacles = []) {
  const left = x => clamp(x, 5, w-box.w-5)
  const top = y => clamp(y, 5, h-box.h-5)
  const origin = { ...box, x:left(center.x - box.w/2), y:top(center.y - box.h/2) }
  if (!obstacles.some(o => overlap(origin, o, 3))) return origin
  // Closest unobstructed position, including the corners between two controls.
  const xs = [origin.x], ys = [origin.y]
  for (const o of obstacles) {
    xs.push(left(o.x - box.w - 4), left(o.x+o.w+4))
    ys.push(top(o.y - box.h - 4), top(o.y+o.h+4))
  }
  let best = origin, score = Infinity
  for (const x of xs) for (const y of ys) {
    const cost = (x-origin.x)**2+(y-origin.y)**2
    if (cost >= score) continue
    const candidate = { ...box, x, y }
    if (!obstacles.some(o => overlap(candidate,o,3))) {
      best = candidate
      score = cost
    }
  }
  return best
}

function connect(b) {
  const { m, x, y, w, h } = b
  const cx = x+w/2, cy = y+h/2, dx = m.x-cx, dy = m.y-cy
  const vertical = Math.abs(dy) > h/2 && Math.abs(dx) < w/2 + 6
  const ex = vertical ? cx : (dx > 0 ? x+w : x)
  const ey = vertical ? (dy > 0 ? y+h : y) : cy
  const reach = v => Math.sign(v) * Math.min(38, Math.abs(v)*.3)
  const elbow = vertical ? [ex,ey+reach(m.y-ey)] : [ex+reach(m.x-ex),ey]
  return [[m.x,m.y],elbow,[ex,ey]]
}

function crosses(a, b) {
  const orient = (p,q,r) => (q[0]-p[0])*(r[1]-p[1]) - (q[1]-p[1])*(r[0]-p[0])
  for (let i=1; i<a.length; i++) for (let j=1; j<b.length; j++) {
    const p=a[i-1], q=a[i], r=b[j-1], s=b[j]
    if (orient(p,q,r)*orient(p,q,s)<0 && orient(r,s,p)*orient(r,s,q)<0) return true
  }
  return false
}

// For a column ordered by marker height, find the least-displaced sequence
// of nonoverlapping boxes. Prefix minima avoid testing every pair of heights.
function column(items, side, w, h, blockers, markers, gap) {
  if (!items.length) return { boxes:[], cost:0 }
  const margin = side < 0 ? Math.max(74,w*.082) : Math.max(18,w*.05)
  const sorted = items.slice().sort((a,b) => a.m.y-b.m.y)
  const boxes = sorted.map(b => ({ ...b, x:side<0 ? margin : w-margin-b.w, y:0, side }))
  const rows = Math.ceil(h/3)
  let prev, index = -1
  const links = []
  let cost = Infinity
  for (let i=0; i<boxes.length; i++) {
    const b = boxes[i]
    const next = new Float64Array(rows).fill(Infinity)
    const link = new Int32Array(rows)
    const step = i ? Math.ceil((boxes[i-1].h+gap)/3) : 0
    const desired = h*.47+(b.m.y-h*.47)*1.27
    const xCost = Math.min(Math.abs(b.m.x-b.x),Math.abs(b.m.x-b.x-b.w))**2*.14
    const barriers = blockers.filter(o => b.x < o.x+o.w+4 && o.x < b.x+b.w+4)
    const near = markers.filter(m => m.x > b.x-10 && m.x < b.x+b.w+10)
    let low = i ? Infinity : 0, parent = -1
    cost = Infinity
    for (let j=step; j<rows && j*3+b.h<=h-5; j++) {
      if (i && prev[j-step] < low) {
        low = prev[j-step]
        parent = j-step
      }
      if (!Number.isFinite(low) || j < 2) continue
      const y = j*3
      if (barriers.some(o => y < o.y+o.h+4 && y+b.h+4 > o.y)) continue
      const cover = near.some(m => y-10 < m.y && y+b.h+10 > m.y)
      const outside = Math.max(0,69-y,y+b.h-h+66)
      next[j] = low+(y+b.h/2-desired)**2+xCost+outside**2*6+(cover ? 250000 : 0)
      link[j] = parent
      if (next[j] < cost) { cost = next[j]; index = j }
    }
    if (!Number.isFinite(cost)) return null
    links.push(link)
    prev = next
  }
  for (let i=boxes.length-1; i>=0; i--) {
    boxes[i].y=index*3
    index=links[i][index]
    boxes[i].points=connect(boxes[i])
  }
  return { boxes, cost }
}

export function layoutLabels(items, { w, h, positions = {}, obstacles = [], dragging }) {
  const fixed = [], auto = []
  for (const b of items.slice(0,12)) {
    const saved = positions[b.m.id]
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
      const pinned = fitLabel(b, { x:saved.x*w, y:saved.y*h }, w, h, [...obstacles,...fixed])
      pinned.points = connect(pinned)
      fixed.push(pinned)
    } else auto.push(b)
  }
  const blockers = [...obstacles,...fixed]
  const markers = items.map(b => b.m)
  let best = [], score = Infinity
  while (auto.length && !best.length) {
    const sorted = auto.slice().sort((a,b) => a.m.x-b.m.x)
    const n = sorted.length
    for (const gap of [n<=6 ? (w<850 ? 20 : 34) : 8, 3]) {
      for (let k=Math.max(0,Math.floor(n/2)-1); k<=Math.min(n,Math.ceil(n/2)+1); k++) {
        const left = column(sorted.slice(0,k), -1, w, h, blockers, markers, gap)
        if (!left) continue
        const right = column(sorted.slice(k), 1, w, h, blockers, markers, gap)
        if (!right) continue
        const trial = [...left.boxes,...right.boxes]
        let cost = left.cost + right.cost + (n-2*k)**2*1400
        for (const [i,box] of trial.entries()) {
          for (const other of [...trial.slice(0,i),...fixed]) {
            if (crosses(box.points,other.points)) cost += 40000
          }
        }
        if (cost < score) { best = trial; score = cost }
      }
      if (best.length) break
    }
    if (!best.length) auto.pop()
  }
  // A direct leader can resolve a crossing introduced by the short elbow.
  const result = [...best,...fixed.filter(b => b.m.id!==dragging),...fixed.filter(b => b.m.id===dragging)]
  for (const box of result) {
    const count = points => result.filter(other => other!==box && crosses(points,other.points)).length
    const direct = [box.points[0],box.points[2]]
    if (count(direct) < count(box.points)) box.points = direct
  }
  return result
}
