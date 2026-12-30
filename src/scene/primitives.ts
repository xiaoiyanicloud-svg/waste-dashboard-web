import { bezier3, C, clamp, OCTA_E, OCTA_V, rgba } from './math.ts'
import type { FaceItem, Projected, Vec3 } from './types.ts'

export function drawQuad(
  ctx: CanvasRenderingContext2D, pts: Projected[],
  fill: string | CanvasGradient, stroke?: string, lineWidth = 0.85
) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
}

export function pushPrism(
  faces: FaceItem[], ctx: CanvasRenderingContext2D,
  x: number, z: number, y0: number, y1: number, hw: number, hd: number,
  topRgb: readonly [number, number, number],
  sideRgb: readonly [number, number, number],
  darkRgb: readonly [number, number, number],
  proj: (v: Vec3) => Projected,
  alpha = 0.88, highlighted = false, wire = false
) {
  if (y1 <= y0) return
  const c = [
    proj([x - hw, y0, z - hd]), proj([x + hw, y0, z - hd]),
    proj([x + hw, y0, z + hd]), proj([x - hw, y0, z + hd]),
    proj([x - hw, y1, z - hd]), proj([x + hw, y1, z - hd]),
    proj([x + hw, y1, z + hd]), proj([x - hw, y1, z + hd])
  ]
  const defs = [
    { idx: [0, 1, 5, 4], shade: 0.72, top: false },
    { idx: [1, 2, 6, 5], shade: 0.96, top: false },
    { idx: [2, 3, 7, 6], shade: 0.82, top: false },
    { idx: [3, 0, 4, 7], shade: 0.62, top: false },
    { idx: [4, 5, 6, 7], shade: 1.0, top: true }
  ]
  for (const f of defs) {
    const pts = f.idx.map(i => c[i])
    const cz = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4
    faces.push({
      z: cz,
      draw: () => {
        if (wire) {
          drawQuad(ctx, pts, 'rgba(0,0,0,0)', rgba(topRgb, highlighted ? 0.62 : 0.24), highlighted ? 1.1 : 0.68)
          return
        }
        if (f.top) {
          const fill = highlighted ? rgba(topRgb, Math.min(1, alpha + 0.16)) : rgba(topRgb, alpha * 0.92)
          drawQuad(ctx, pts, fill, highlighted ? 'rgba(255,252,238,0.98)' : rgba(topRgb, 0.92), highlighted ? 1.5 : 1.05)
        } else {
          const yMin = Math.min(pts[2].y, pts[3].y), yMax = Math.max(pts[0].y, pts[1].y)
          const g = ctx.createLinearGradient(pts[0].x, yMin, pts[0].x, yMax)
          g.addColorStop(0, rgba(sideRgb, clamp(alpha * (highlighted ? 1 : f.shade), 0.14, 0.96)))
          g.addColorStop(1, rgba(darkRgb, clamp(alpha * 0.34 * f.shade, 0.08, 0.64)))
          drawQuad(ctx, pts, g, highlighted ? 'rgba(232,248,255,0.72)' : rgba(topRgb, 0.34), highlighted ? 1.15 : 0.75)
        }
      }
    })
  }
}

export function pushScanSlice(
  faces: FaceItem[], ctx: CanvasRenderingContext2D,
  x: number, z: number, yScan: number, hw: number, hd: number,
  rgb: readonly [number, number, number], proj: (v: Vec3) => Projected, alpha = 0.78
) {
  const pts = [
    proj([x - hw, yScan, z - hd]), proj([x + hw, yScan, z - hd]),
    proj([x + hw, yScan, z + hd]), proj([x - hw, yScan, z + hd])
  ]
  const cz = (pts[0].z + pts[1].z + pts[2].z + pts[3].z) / 4
  faces.push({
    z: cz - 0.02,
    draw: () => drawQuad(ctx, pts, rgba(rgb, alpha * 0.28), rgba(rgb, alpha), 1.35)
  })
}

export function drawDiamondBeacon(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, z: number, radius: number, spin: number,
  rgb: readonly [number, number, number], proj: (v: Vec3) => Projected
) {
  const pts = OCTA_V.map(v => {
    const rx = v[0] * Math.cos(spin) - v[2] * Math.sin(spin)
    const rz = v[0] * Math.sin(spin) + v[2] * Math.cos(spin)
    return proj([x + rx * radius, y + v[1] * radius * 1.25, z + rz * radius])
  })
  ctx.save()
  ctx.strokeStyle = rgba(rgb, 0.92)
  ctx.lineWidth = 1.05
  for (const [a, b] of OCTA_E) {
    ctx.beginPath(); ctx.moveTo(pts[a].x, pts[a].y); ctx.lineTo(pts[b].x, pts[b].y); ctx.stroke()
  }
  const core = proj([x, y, z])
  ctx.beginPath(); ctx.arc(core.x, core.y, Math.max(1.8, radius * 12 * core.s), 0, Math.PI * 2)
  ctx.fillStyle = rgba(rgb, 0.85); ctx.fill()
  ctx.restore()
}

export function drawRing3D(
  ctx: CanvasRenderingContext2D,
  radius: number, y: number, tiltX: number, tiltZ: number,
  proj: (v: Vec3) => Projected,
  stroke: string, lineWidth = 1, dash: number[] = [], segments = 72
) {
  ctx.beginPath()
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2
    const rx = Math.cos(a) * radius
    const rz = Math.sin(a) * radius
    const ry = Math.sin(a) * radius * tiltX + Math.cos(a) * radius * tiltZ
    const p = proj([rx, y + ry, rz])
    if (i === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.save()
  ctx.strokeStyle = stroke
  ctx.lineWidth = lineWidth
  if (dash.length) ctx.setLineDash(dash)
  ctx.stroke()
  ctx.restore()
}

export function drawFloorRatioGauge(
  ctx: CanvasRenderingContext2D,
  rIn: number, rOut: number, y: number, paidSharePct: number,
  proj: (v: Vec3) => Projected, t: number
) {
  const segs = 36
  const paidCount = Math.round(clamp(paidSharePct, 0, 100) / 100 * segs)
  for (let i = 0; i < segs; i++) {
    const a0 = -Math.PI / 2 + (i / segs) * Math.PI * 2 + 0.025
    const a1 = -Math.PI / 2 + ((i + 1) / segs) * Math.PI * 2 - 0.025
    const pts = [
      proj([Math.cos(a0) * rIn, y, Math.sin(a0) * rIn]),
      proj([Math.cos(a0) * rOut, y, Math.sin(a0) * rOut]),
      proj([Math.cos(a1) * rOut, y, Math.sin(a1) * rOut]),
      proj([Math.cos(a1) * rIn, y, Math.sin(a1) * rIn])
    ]
    const isPaid = i < paidCount
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.4 - i * 0.25)
    drawQuad(ctx, pts,
      rgba(isPaid ? C.paidSide : C.recSide, (isPaid ? 0.56 : 0.52) * pulse),
      rgba(isPaid ? C.paidTop : C.recTop, 0.45 * pulse), 0.55)
  }
}

export function drawPcbTrace(
  ctx: CanvasRenderingContext2D,
  pts3: Vec3[], rgb: readonly [number, number, number],
  proj: (v: Vec3) => Projected, t: number, offset: number
) {
  if (pts3.length < 2) return
  ctx.save()
  ctx.beginPath()
  const p2 = pts3.map(proj)
  ctx.moveTo(p2[0].x, p2[0].y)
  for (let i = 1; i < p2.length; i++) ctx.lineTo(p2[i].x, p2[i].y)
  ctx.strokeStyle = rgba(rgb, 0.24)
  ctx.lineWidth = 1.4
  ctx.stroke()

  const segCount = pts3.length - 1
  const u = (t * 0.55 + offset) % 1
  const scaled = u * segCount
  const idx = Math.min(segCount - 1, Math.floor(scaled))
  const lt = scaled - idx
  const px = pts3[idx][0] + (pts3[idx + 1][0] - pts3[idx][0]) * lt
  const py = pts3[idx][1] + (pts3[idx + 1][1] - pts3[idx][1]) * lt
  const pz = pts3[idx][2] + (pts3[idx + 1][2] - pts3[idx][2]) * lt
  const mp = proj([px, py, pz])
  ctx.beginPath(); ctx.arc(mp.x, mp.y, 2.2, 0, Math.PI * 2)
  ctx.fillStyle = rgba(rgb, 0.95); ctx.fill()
  ctx.restore()
}

export function drawCometArc(
  ctx: CanvasRenderingContext2D,
  p0: Vec3, pm: Vec3, p2: Vec3,
  rgb: readonly [number, number, number],
  headRgb: readonly [number, number, number],
  proj: (v: Vec3) => Projected,
  t: number, phaseOffset: number, active: boolean, count = 2
) {
  ctx.beginPath()
  for (let s = 0; s <= 26; s++) {
    const p = proj(bezier3(p0, pm, p2, s / 26))
    if (s === 0) ctx.moveTo(p.x, p.y)
    else ctx.lineTo(p.x, p.y)
  }
  ctx.strokeStyle = rgba(rgb, active ? 0.30 : 0.14)
  ctx.lineWidth = active ? 4.5 : 3
  ctx.stroke()
  ctx.strokeStyle = rgba(rgb, active ? 0.80 : 0.42)
  ctx.lineWidth = active ? 1.45 : 0.95
  ctx.stroke()
  for (let k = 0; k < count; k++) {
    const headT = (t * 0.34 + phaseOffset + k / count) % 1
    for (let seg = 4; seg >= 0; seg--) {
      const tt = headT - seg * 0.022
      if (tt < 0 || tt > 1) continue
      const pt = proj(bezier3(p0, pm, p2, tt))
      const fade = (1 - seg / 5) * (active ? 1 : 0.88)
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, seg === 0 ? (active ? 3.8 : 2.9) : 1.5 + fade, 0, Math.PI * 2)
      ctx.fillStyle = rgba(seg === 0 ? headRgb : rgb, fade)
      ctx.fill()
    }
  }
}

export function drawReticle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, spin: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  ctx.strokeStyle = color
  ctx.lineWidth = 1.35
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.26
    ctx.beginPath()
    ctx.arc(0, 0, r, a0, a0 + 0.50)
    ctx.stroke()
  }
  ctx.restore()
}
