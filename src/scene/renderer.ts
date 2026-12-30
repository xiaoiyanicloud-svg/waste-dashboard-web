import { fmt, pct } from '../utils/format.ts'
import { C, clamp, FACTORY_COORDS, FACTORY_SHELLS, ICO_E, ICO_V, MOTES, OCTA_E, OCTA_V, project, rgba } from './math.ts'
import { drawCometArc, drawDiamondBeacon, drawFloorRatioGauge, drawPcbTrace, drawReticle, drawRing3D, pushPrism, pushScanSlice } from './primitives.ts'
import type { Camera, FaceItem, HitTarget, Mode, TwinLabel, TwinModel, Vec3 } from './types.ts'

export type RenderParams = {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  t: number
  model: TwinModel
  mode: Mode
  cam: Camera
  hoverId: string | null
  lockedId: string | null
  animating: boolean
}

export function renderTwinFrame({ ctx, w, h, t, model: m, mode: curMode, cam, hoverId, lockedId: curLock, animating }: RenderParams): HitTarget[] {
  ctx.clearRect(0, 0, w, h)
  const cx = w * 0.5
  const cy = h * 0.625
  const baseScale = Math.min(w * 0.138, h * 0.208) * cam.zoom
  const fov = 7.6
  const proj = (v: Vec3) => project(v, cam.yaw, cam.pitch, cx, cy, baseScale, fov)

  // 1. Deep volumetric sci-fi vault backdrop
  const aura = ctx.createRadialGradient(cx, cy - baseScale * 0.55, baseScale * 0.1, cx, cy - baseScale * 0.18, Math.max(w, h) * 0.64)
  aura.addColorStop(0, 'rgba(18,120,248,0.28)')
  aura.addColorStop(0.36, 'rgba(8,52,126,0.14)')
  aura.addColorStop(0.72, 'rgba(4,16,42,0.06)')
  aura.addColorStop(1, 'rgba(2,6,16,0)')
  ctx.fillStyle = aura
  ctx.fillRect(0, 0, w, h)

  // 2. Parallax floating 3D starfield / ambient cyber motes
  for (const mote of MOTES) {
    const my = mote.y + Math.sin(t * mote.speed * 3 + mote.x * 2) * 0.12
    const pt = proj([mote.x, my, mote.z])
    if (pt.x < -10 || pt.x > w + 10 || pt.y < -10 || pt.y > h + 10) continue
    const rgb = mote.hue === 2 ? C.gold : mote.hue === 1 ? C.recTop : C.cyan
    const a = clamp(0.16 + pt.s * 0.28, 0.08, 0.54)
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, mote.size * pt.s, 0, Math.PI * 2)
    ctx.fillStyle = rgba(rgb, a)
    ctx.fill()
  }

  // 3. Holographic perspective grid floor + calibration rings + degree ticks
  ctx.save()
  ctx.lineWidth = 0.66
  for (let g = -4; g <= 4; g++) {
    const a = proj([g * 0.72, 0, -2.88]), b = proj([g * 0.72, 0, 2.88])
    ctx.strokeStyle = g === 0 ? 'rgba(41,208,255,0.28)' : 'rgba(120,182,248,0.08)'
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    const c = proj([-2.88, 0, g * 0.72]), d = proj([2.88, 0, g * 0.72])
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke()
  }
  ctx.restore()

  drawRing3D(ctx, 2.60, 0.004, 0, 0, proj, 'rgba(41,208,255,0.25)', 1.1)
  drawRing3D(ctx, 2.36, 0.004, 0, 0, proj, 'rgba(148,197,255,0.16)', 0.9, [2, 6])
  drawRing3D(ctx, 1.48, 0.006, 0, 0, proj, 'rgba(248,196,68,0.24)', 0.95, [8, 8])

  drawFloorRatioGauge(ctx, 1.14, 1.30, 0.009, m.paidShare, proj, t)

  ctx.strokeStyle = 'rgba(120,210,255,0.34)'
  ctx.lineWidth = 0.9
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = deg * Math.PI / 180
    const inner = deg % 90 === 0 ? 2.40 : deg % 45 === 0 ? 2.46 : 2.53
    const p1 = proj([Math.cos(rad) * inner, 0.008, Math.sin(rad) * inner])
    const p2 = proj([Math.cos(rad) * 2.60, 0.008, Math.sin(rad) * 2.60])
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke()
  }

  const sonar = (t * 0.34) % 1
  drawRing3D(ctx, 0.45 + sonar * 2.15, 0.014, 0, 0, proj,
    rgba(C.cyan, (1 - sonar) * 0.46), 1.4 * (1 - sonar * 0.5))

  const sweep = t * 0.90
  const origin = proj([0, 0.012, 0])
  ctx.beginPath()
  ctx.moveTo(origin.x, origin.y)
  for (let i = 0; i <= 16; i++) {
    const a = sweep - 0.62 + (i / 16) * 0.62
    const p = proj([Math.cos(a) * 2.58, 0.012, Math.sin(a) * 2.58])
    ctx.lineTo(p.x, p.y)
  }
  ctx.closePath()
  const sg = ctx.createRadialGradient(origin.x, origin.y, 4, origin.x, origin.y, baseScale * 2.5)
  sg.addColorStop(0, 'rgba(41,208,255,0.28)')
  sg.addColorStop(0.65, 'rgba(41,208,255,0.08)')
  sg.addColorStop(1, 'rgba(41,208,255,0)')
  ctx.fillStyle = sg
  ctx.fill()

  const faces: FaceItem[] = []
  const hits: HitTarget[] = []
  const labelsToDraw: TwinLabel[] = []

  const hubHover = hoverId === 'core'
  pushPrism(faces, ctx, 0, 0, 0, 0.11, 0.68, 0.68, [120, 198, 255], [16, 72, 166], [4, 22, 60], proj, 0.86, hubHover)
  pushPrism(faces, ctx, 0, 0, 0.11, 0.26, 0.48, 0.48, [188, 236, 255], [18, 118, 238], [6, 38, 98], proj, 0.9, hubHover)
  pushPrism(faces, ctx, 0, 0, 0.26, 0.36, 0.30, 0.30, C.gold, C.cyan, C.blueDark, proj, 0.96, hubHover)

  const spBot = proj([0, 0.36, 0]), spTop = proj([0, 2.40, 0])
  const beamG = ctx.createLinearGradient(spBot.x, spBot.y, spTop.x, spTop.y)
  beamG.addColorStop(0, 'rgba(248,196,68,0.44)')
  beamG.addColorStop(0.45, 'rgba(41,208,255,0.22)')
  beamG.addColorStop(1, 'rgba(41,208,255,0)')
  ctx.strokeStyle = beamG
  ctx.lineWidth = 2.2
  ctx.beginPath(); ctx.moveTo(spBot.x, spBot.y); ctx.lineTo(spTop.x, spTop.y); ctx.stroke()
  for (let strand = 0; strand < 2; strand++) {
    ctx.beginPath()
    for (let i = 0; i <= 24; i++) {
      const u = i / 24
      const ang = u * Math.PI * 3.5 + t * 1.4 + strand * Math.PI
      const hr = 0.16 * (1 - u * 0.35)
      const hp = proj([Math.cos(ang) * hr, 0.38 + u * 1.65, Math.sin(ang) * hr])
      if (i === 0) ctx.moveTo(hp.x, hp.y)
      else ctx.lineTo(hp.x, hp.y)
    }
    ctx.strokeStyle = strand === 0 ? 'rgba(41,208,255,0.34)' : rgba(C.gold, 0.34)
    ctx.lineWidth = 0.9
    ctx.stroke()
  }

  const drawLockFloorRing = (wx: number, wz: number, r: number, rgb: readonly [number, number, number]) => {
    ctx.save()
    ctx.beginPath()
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2 + t * 1.1
      const p = proj([wx + Math.cos(a) * r, 0.02, wz + Math.sin(a) * r])
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    ctx.strokeStyle = rgba(rgb, 0.88)
    ctx.lineWidth = 1.6
    ctx.setLineDash([6, 4])
    ctx.stroke()
    ctx.restore()
  }

  if (curMode === 'factory' && m.depts.length > 0) {
    const maxDept = Math.max(1, ...m.depts.map(d => d.weightKg))
    for (let i = 0; i < Math.min(4, m.depts.length); i++) {
      const [x1, z1] = FACTORY_COORDS[i], [x2, z2] = FACTORY_COORDS[(i + 1) % 4]
      drawCometArc(ctx, [x1, 0.14, z1], [(x1 + x2) * 0.5, 0.22, (z1 + z2) * 0.5], [x2, 0.14, z2],
        C.blue, C.cyan, proj, t, i * 0.25, false, 1)
    }

    m.depts.forEach((dept, i) => {
      const [dx, dz] = FACTORY_COORDS[i % FACTORY_COORDS.length]
      const [bw, bd] = FACTORY_SHELLS[i % FACTORY_SHELLS.length]
      const totalH = 0.44 + (dept.weightKg / maxDept) * 1.24
      const paidH = dept.weightKg > 0 ? totalH * (dept.paidKg / dept.weightKg) : 0
      const active = hoverId === dept.id || curLock === dept.id
      const lift = active ? 0.10 : 0
      const isPaidDom = dept.paidKg >= dept.recoveryKg
      const accentRgb = isPaidDom ? C.paidTop : C.recTop

      const midX = dx * 0.5
      drawPcbTrace(ctx, [[0, 0.01, 0], [midX, 0.01, 0], [midX, 0.01, dz], [dx, 0.01, dz]],
        isPaidDom ? C.paidTop : C.cyan, proj, t, i * 0.23)

      if (curLock === dept.id) drawLockFloorRing(dx, dz, Math.max(bw, bd) + 0.30, accentRgb)

      pushPrism(faces, ctx, dx, dz, 0, 0.06, bw + 0.18, bd + 0.18, [118, 194, 255], [14, 52, 114], [4, 16, 40], proj, 0.80, active)
      const wingSignX = dx < 0 ? -1 : 1
      if (i < 2) {
        pushPrism(faces, ctx, dx + wingSignX * (bw + 0.07), dz - 0.10, 0.06, 0.38, 0.085, 0.085, C.ice, C.blueMid, C.blueDark, proj, 0.78, active)
        pushPrism(faces, ctx, dx + wingSignX * (bw + 0.07), dz + 0.11, 0.06, 0.29, 0.085, 0.085, C.gold, C.blueMid, C.blueDark, proj, 0.78, active)
      } else {
        pushPrism(faces, ctx, dx + wingSignX * (bw + 0.06), dz, 0.06, 0.24, 0.11, bd * 0.72, C.recTop, C.blueMid, C.blueDark, proj, 0.72, active)
      }

      pushPrism(faces, ctx, dx, dz, 0.06 + lift, 0.14 + lift + totalH, bw + 0.06, bd + 0.06,
        accentRgb, accentRgb, C.blueDark, proj, 0.40, active, true)

      const gBot = proj([dx, 0.06, dz]), gTop = proj([dx, totalH + 0.82, dz])
      const rayG = ctx.createLinearGradient(gBot.x, gBot.y, gTop.x, gTop.y)
      rayG.addColorStop(0, rgba(isPaidDom ? C.paidSide : C.recSide, active ? 0.26 : 0.10))
      rayG.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = rayG
      ctx.beginPath()
      const rw = (active ? 32 : 21) * gBot.s
      ctx.moveTo(gBot.x - rw, gBot.y); ctx.lineTo(gBot.x + rw, gBot.y)
      ctx.lineTo(gTop.x + rw * 0.55, gTop.y); ctx.lineTo(gTop.x - rw * 0.55, gTop.y)
      ctx.closePath(); ctx.fill()

      if (dept.recoveryKg > 0) {
        pushPrism(faces, ctx, dx, dz, 0.06 + lift, 0.06 + lift + (totalH - paidH), bw - 0.04, bd - 0.04,
          C.recTop, C.recSide, C.recDark, proj, active ? 0.96 : 0.86, active)
      }
      if (dept.paidKg > 0) {
        const base = 0.06 + lift + (totalH - paidH) + (dept.recoveryKg > 0 ? 0.045 : 0)
        pushPrism(faces, ctx, dx, dz, base, base + paidH, bw - 0.06, bd - 0.06,
          C.paidTop, C.paidSide, C.paidDark, proj, active ? 0.96 : 0.88, active)
      }

      const scanPhase = (t * 0.42 + i * 0.27) % 1
      const scanY = 0.08 + lift + scanPhase * Math.max(0.12, totalH)
      pushScanSlice(faces, ctx, dx, dz, scanY, bw + 0.02, bd + 0.02, accentRgb, proj, active ? 0.92 : 0.72)

      const roofY = 0.14 + lift + totalH
      pushPrism(faces, ctx, dx, dz, roofY - 0.04, roofY, bw * 0.34, bd * 0.34, [255, 250, 224], accentRgb, C.blueDark, proj, 0.96, active)
      drawDiamondBeacon(ctx, dx, roofY + 0.16 + Math.sin(t * 2 + i) * 0.03, dz, active ? 0.10 : 0.075, t * 1.6 + i, accentRgb, proj)

      const topPt = proj([dx, totalH + 0.26 + lift, dz])
      hits.push({
        id: dept.id, label: dept.label, x: topPt.x, y: topPt.y + 24 * topPt.s,
        r: Math.max(26, 40 * topPt.s), wx: dx, wz: dz,
        weightKg: dept.weightKg, paidKg: dept.paidKg, recoveryKg: dept.recoveryKg,
        sharePct: dept.sharePct, topCat: dept.topCat,
        kind: isPaidDom ? 'paid' : 'recovery'
      })
      labelsToDraw.push({
        x: topPt.x, y: topPt.y - 26, anchorY: topPt.y + 6, text: dept.label,
        sub: `${fmt(dept.weightKg, 1)} kg`,
        color: isPaidDom ? '#ffd28a' : '#8ef7d2',
        active, z: topPt.z
      })
      drawCometArc(ctx, [dx, 0.25 + totalH * 0.58, dz],
        [dx * 0.44, Math.max(1.32, totalH * 0.85 + 0.62), dz * 0.44], [0, 1.04, 0],
        isPaidDom ? C.paidSide : C.recSide,
        isPaidDom ? C.paidTop : C.recTop,
        proj, t, i * 0.22, active, 2)
    })
  } else if (curMode === 'value') {
    const paidH = 0.5 + (m.paidShare / 100) * 1.9
    const recH = 0.5 + (m.recShare / 100) * 1.9
    const chipsH = m.chips ? 0.35 + (m.chips.weightKg / Math.max(1, m.total)) * 1.9 : 0
    const pAct = hoverId === 'val-paid' || curLock === 'val-paid'
    const rAct = hoverId === 'val-rec' || curLock === 'val-rec'
    const cAct = hoverId === 'val-chips'

    drawPcbTrace(ctx, [[0, 0.01, 0], [-0.72, 0.01, 0], [-0.72, 0.01, -0.35], [-1.44, 0.01, -0.35]], C.paidTop, proj, t, 0)
    drawPcbTrace(ctx, [[0, 0.01, 0], [0.72, 0.01, 0], [0.72, 0.01, -0.35], [1.44, 0.01, -0.35]], C.recTop, proj, t, 0.5)
    if (curLock === 'val-paid') drawLockFloorRing(-1.44, -0.35, 0.68, C.paidTop)
    if (curLock === 'val-rec') drawLockFloorRing(1.44, -0.35, 0.68, C.recTop)

    pushPrism(faces, ctx, -1.44, -0.35, 0.02, 0.02 + paidH, 0.42, 0.42, C.paidTop, C.paidSide, C.paidDark, proj, 0.90, pAct)
    pushPrism(faces, ctx, -1.44, -0.35, 0.02, 0.08 + paidH, 0.49, 0.49, C.paidTop, C.paidTop, C.paidDark, proj, 0.38, pAct, true)
    pushScanSlice(faces, ctx, -1.44, -0.35, 0.08 + ((t * 0.45) % 1) * paidH, 0.46, 0.46, C.paidTop, proj, 0.85)

    pushPrism(faces, ctx, 1.44, -0.35, 0.02, 0.02 + recH, 0.42, 0.42, C.recTop, C.recSide, C.recDark, proj, 0.90, rAct)
    pushPrism(faces, ctx, 1.44, -0.35, 0.02, 0.08 + recH, 0.49, 0.49, C.recTop, C.recTop, C.recDark, proj, 0.38, rAct, true)
    pushScanSlice(faces, ctx, 1.44, -0.35, 0.08 + ((t * 0.45 + 0.5) % 1) * recH, 0.46, 0.46, C.recTop, proj, 0.85)

    if (m.chips) {
      pushPrism(faces, ctx, -1.08, 1.38, 0.02 + (cAct ? 0.1 : 0), 0.02 + chipsH + (cAct ? 0.1 : 0), 0.34, 0.34,
        C.gold, C.paidSide, C.paidDark, proj, 0.96, cAct)
      drawCometArc(ctx, [-1.08, 0.45 + chipsH * 0.6, 1.38], [-1.34, 1.55, 0.52], [-1.44, 0.5 + paidH * 0.7, -0.35],
        C.gold, [255, 248, 210], proj, t, 0.1, cAct || pAct, 2)
    }
    const pTop = proj([-1.44, 0.14 + paidH, -0.35])
    const rTop = proj([1.44, 0.14 + recH, -0.35])
    hits.push({
      id: 'val-paid', label: '付费环保处置', x: pTop.x, y: pTop.y + 24 * pTop.s, r: 42 * pTop.s,
      wx: -1.44, wz: -0.35, weightKg: m.paidKg, sharePct: m.paidShare, kind: 'paid'
    })
    hits.push({
      id: 'val-rec', label: '变卖回收（浪费品）', x: rTop.x, y: rTop.y + 24 * rTop.s, r: 42 * rTop.s,
      wx: 1.44, wz: -0.35, weightKg: m.recKg, sharePct: m.recShare, kind: 'recovery'
    })
    labelsToDraw.push({ x: pTop.x, y: pTop.y - 26, anchorY: pTop.y, text: '付费环保处置', sub: `${fmt(m.paidKg, 1)} kg · ${pct(m.paidShare, 1)}`, color: '#ffd28a', active: pAct, z: pTop.z })
    labelsToDraw.push({ x: rTop.x, y: rTop.y - 26, anchorY: rTop.y, text: '变卖回收', sub: `${fmt(m.recKg, 1)} kg · ${pct(m.recShare, 1)}`, color: '#8ef7d2', active: rAct, z: rTop.z })

    if (m.chips) {
      const cTop = proj([-1.08, 0.14 + chipsH, 1.38])
      const cBot = proj([-1.08, 0.04, 1.38])
      hits.push({
        id: 'val-chips', label: `首要痛点 · ${m.chips.label}`, x: cTop.x, y: cTop.y + 18 * cTop.s, r: 34 * cTop.s,
        wx: -1.08, wz: 1.38, weightKg: m.chips.weightKg, sharePct: m.chips.sharePct, kind: 'paid', link: true
      })
      labelsToDraw.push({
        x: cBot.x - 16, y: cBot.y + 26, anchorY: cBot.y + 6,
        text: `废薯片 › 占付费 ${pct(m.chipsPaidShare, 1)}`,
        sub: `${fmt(m.chips.weightKg, 1)} kg · 点击下钻`,
        color: '#ffe285', active: true, z: cTop.z
      })
      drawReticle(ctx, cTop.x, cTop.y + 14 * cTop.s, 29 * cTop.s, 'rgba(248,196,68,0.92)', t * 0.85)
      drawReticle(ctx, cTop.x, cTop.y + 14 * cTop.s, 21 * cTop.s, 'rgba(41,208,255,0.72)', -t * 1.1)
    }
    for (let i = 0; i < 24; i++) {
      const a = t * 1.15 + (i / 24) * Math.PI * 2
      const pt = proj([Math.cos(a) * 1.72, 0.78 + Math.sin(a * 2) * 0.30, Math.sin(a) * 1.12])
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2)
      ctx.fillStyle = rgba(i % 2 === 0 ? C.paidTop : C.recTop, 0.85)
      ctx.fill()
    }
  } else if (curMode === 'matrix' && m.cats.length > 0) {
    const maxCat = Math.max(1, ...m.cats.map(c => c.weightKg))
    m.cats.forEach((cat, i) => {
      const angle = (i / m.cats.length) * Math.PI * 2 - Math.PI / 2
      const r = 1.82
      const cx3 = Math.cos(angle) * r, cz3 = Math.sin(angle) * r
      const h3 = 0.22 + (cat.weightKg / maxCat) * 1.72
      const active = hoverId === cat.id || curLock === cat.id
      const lift = active ? 0.14 : 0
      const isPaid = cat.kind === 'paid'

      drawPcbTrace(ctx, [[0, 0.008, 0], [cx3, 0.008, cz3]], isPaid ? C.paidTop : C.recTop, proj, t, i * 0.083)
      pushPrism(faces, ctx, cx3, cz3, 0, 0.035, 0.26, 0.26, C.ice, C.blueMid, C.blueDark, proj, 0.72, active)
      if (curLock === cat.id) drawLockFloorRing(cx3, cz3, 0.38, isPaid ? C.paidTop : C.recTop)

      pushPrism(faces, ctx, cx3, cz3, 0.035 + lift, 0.035 + lift + h3, 0.20, 0.20,
        isPaid ? C.paidTop : C.recTop, isPaid ? C.paidSide : C.recSide, isPaid ? C.paidDark : C.recDark,
        proj, active ? 0.98 : 0.86, active)
      if (i < 3 || active) {
        pushScanSlice(faces, ctx, cx3, cz3, 0.05 + lift + ((t * 0.45 + i * 0.2) % 1) * h3, 0.22, 0.22,
          isPaid ? C.paidTop : C.recTop, proj, 0.84)
        drawDiamondBeacon(ctx, cx3, 0.20 + lift + h3 + Math.sin(t * 2.2 + i) * 0.03, cz3, 0.068, t * 1.8 + i,
          cat.link ? C.gold : isPaid ? C.paidTop : C.recTop, proj)
      }
      const topPt = proj([cx3, 0.12 + lift + h3, cz3])
      hits.push({
        id: cat.id, label: cat.label, x: topPt.x, y: topPt.y + 14 * topPt.s, r: Math.max(18, 25 * topPt.s),
        wx: cx3, wz: cz3, weightKg: cat.weightKg, sharePct: cat.sharePct,
        kind: cat.kind, link: cat.link
      })
      if (cat.link) {
        drawCometArc(ctx, [cx3, 0.32 + h3 * 0.65, cz3], [cx3 * 0.45, 1.56, cz3 * 0.45], [0, 1.04, 0], C.gold, [255, 250, 224], proj, t, 0, active, 2)
        drawReticle(ctx, topPt.x, topPt.y + 14 * topPt.s, 23 * topPt.s, 'rgba(248,196,68,0.88)', -t * 0.75)
      }
      if (i < 4 || active) {
        labelsToDraw.push({ x: topPt.x, y: topPt.y - 24, anchorY: topPt.y, text: cat.link ? cat.label + ' ›' : cat.label, sub: fmt(cat.weightKg, 1) + ' kg', color: isPaid ? '#ffd28a' : '#8ef7d2', active, z: topPt.z })
      }
    })
  }

  faces.sort((a, b) => b.z - a.z)
  for (const f of faces) f.draw()

  const centerY = 1.04 + Math.sin(t * 1.45) * 0.05
  const icoSpin = t * 0.48
  const icoR = 0.36
  const icoPts = ICO_V.map(v => {
    const rx = v[0] * Math.cos(icoSpin) - v[2] * Math.sin(icoSpin)
    const rz = v[0] * Math.sin(icoSpin) + v[2] * Math.cos(icoSpin)
    const ry = v[1] * Math.cos(0.32) - rz * Math.sin(0.32)
    const rz2 = v[1] * Math.sin(0.32) + rz * Math.cos(0.32)
    return proj([rx * icoR, centerY + ry * icoR, rz2 * icoR])
  })
  ctx.save()
  for (const [a, b] of ICO_E) {
    const depth = (icoPts[a].z + icoPts[b].z) * 0.5
    const alpha = clamp(0.68 - depth * 0.14, 0.24, 0.85)
    ctx.strokeStyle = rgba(C.cyan, alpha)
    ctx.lineWidth = alpha > 0.58 ? 1.15 : 0.72
    ctx.beginPath(); ctx.moveTo(icoPts[a].x, icoPts[a].y); ctx.lineTo(icoPts[b].x, icoPts[b].y); ctx.stroke()
  }
  ctx.restore()

  const innerSpin = -t * 0.92
  const oPts = OCTA_V.map(v => {
    const rx = v[0] * Math.cos(innerSpin) - v[2] * Math.sin(innerSpin)
    const rz = v[0] * Math.sin(innerSpin) + v[2] * Math.cos(innerSpin)
    return proj([rx * 0.21, centerY + v[1] * 0.21, rz * 0.21])
  })
  ctx.save()
  ctx.strokeStyle = rgba(C.gold, 0.88)
  ctx.lineWidth = 1.1
  for (const [a, b] of OCTA_E) {
    ctx.beginPath(); ctx.moveTo(oPts[a].x, oPts[a].y); ctx.lineTo(oPts[b].x, oPts[b].y); ctx.stroke()
  }
  ctx.restore()

  drawRing3D(ctx, 0.98, centerY, 0.36, 0.16 * Math.sin(t * 0.7), proj, rgba(C.cyan, 0.52), 1.3)
  drawRing3D(ctx, 0.80, centerY, -0.26 * Math.cos(t * 0.58), 0.38, proj, 'rgba(248,196,68,0.56)', 1.15, [10, 6])
  drawRing3D(ctx, 0.62, centerY, 0.18, -0.32 * Math.sin(t * 0.8), proj, 'rgba(32,220,160,0.44)', 1, [4, 5])
  for (let i = 0; i < 3; i++) {
    const rr = [0.98, 0.80, 0.62][i]
    const baseAng = t * (i % 2 === 0 ? 1.45 : -1.75) + i * 2.1
    for (let trail = 2; trail >= 0; trail--) {
      const ang = baseAng - (i % 2 === 0 ? 1 : -1) * trail * 0.12
      const rx = Math.cos(ang) * rr, rz = Math.sin(ang) * rr
      const ry = i === 0 ? Math.sin(ang) * rr * 0.36 + Math.cos(ang) * rr * 0.16 * Math.sin(t * 0.7)
        : i === 1 ? Math.sin(ang) * rr * -0.26 * Math.cos(t * 0.58) + Math.cos(ang) * rr * 0.38
          : Math.sin(ang) * rr * 0.18 + Math.cos(ang) * rr * -0.32 * Math.sin(t * 0.8)
      const bp = proj([rx, centerY + ry, rz])
      ctx.beginPath()
      ctx.arc(bp.x, bp.y, trail === 0 ? 3.2 : 2.1 - trail * 0.4, 0, Math.PI * 2)
      ctx.fillStyle = rgba(i === 1 ? C.gold : i === 2 ? C.recTop : C.ice, trail === 0 ? 0.96 : 0.48 - trail * 0.15)
      ctx.fill()
    }
  }

  const corePt = proj([0, centerY, 0])
  const haloR = Math.max(28, baseScale * 0.48)
  const cg = ctx.createRadialGradient(corePt.x, corePt.y, 2, corePt.x, corePt.y, haloR)
  cg.addColorStop(0, 'rgba(255,244,196,0.80)')
  cg.addColorStop(0.28, 'rgba(41,208,255,0.44)')
  cg.addColorStop(0.65, 'rgba(18,112,240,0.16)')
  cg.addColorStop(1, 'rgba(10,88,208,0)')
  ctx.fillStyle = cg
  ctx.beginPath(); ctx.arc(corePt.x, corePt.y, haloR, 0, Math.PI * 2); ctx.fill()
  ctx.beginPath(); ctx.arc(corePt.x, corePt.y, Math.max(5.5, 7 * corePt.s), 0, Math.PI * 2)
  ctx.fillStyle = '#fff6d1'; ctx.fill()

  ctx.save()
  const coreText = m.hasTotal ? `${fmt(m.total, 1)} kg` : '—'
  const coreFs = Math.round(clamp(baseScale * 0.195, 12, 18.5))
  ctx.font = `700 ${coreFs}px "Bahnschrift","Segoe UI",sans-serif`
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const tw = ctx.measureText(coreText).width + 20
  const th = 24
  ctx.fillStyle = 'rgba(4,12,28,0.90)'
  ctx.beginPath(); ctx.roundRect(corePt.x - tw / 2, corePt.y - th - 12, tw, th, 5); ctx.fill()
  ctx.strokeStyle = 'rgba(248,196,68,0.70)'
  ctx.lineWidth = 1.1; ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillText(coreText, corePt.x, corePt.y - 24)
  ctx.restore()

  const compact = w < 360
  const shown = compact ? labelsToDraw.filter((_, i) => labelsToDraw[i].active || i < 2) : labelsToDraw
  shown.sort((a, b) => b.z - a.z)
  for (const lbl of shown) {
    const lx = clamp(lbl.x, 48, w - 48)
    const ly = clamp(lbl.y, 24, h - 24)
    const lh = lbl.sub ? 29 : 18
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(lbl.x, clamp(lbl.anchorY, 4, h - 4))
    ctx.lineTo(lx, ly > lbl.anchorY ? Math.max(4, ly - lh / 2 - 4) : Math.min(h - 4, ly + 12))
    ctx.strokeStyle = lbl.active ? lbl.color : 'rgba(148,197,255,0.36)'
    ctx.lineWidth = 0.85; ctx.stroke()
    ctx.font = `${lbl.active ? 700 : 600} ${lbl.active ? 12 : 11}px "Segoe UI","Microsoft YaHei UI",sans-serif`
    ctx.textAlign = 'center'
    const lw = Math.max(ctx.measureText(lbl.text).width, lbl.sub ? ctx.measureText(lbl.sub).width : 0) + 14
    ctx.fillStyle = lbl.active ? 'rgba(8,24,52,0.96)' : 'rgba(4,12,28,0.90)'
    ctx.beginPath(); ctx.roundRect(lx - lw / 2, ly - lh / 2 - 4, lw, lh, 5); ctx.fill()
    ctx.strokeStyle = lbl.active ? lbl.color : 'rgba(148,197,255,0.30)'
    ctx.lineWidth = lbl.active ? 1.2 : 0.75; ctx.stroke()
    ctx.fillStyle = lbl.active ? '#ffffff' : '#dcecff'
    ctx.fillText(lbl.text, lx, ly - (lbl.sub ? 6 : 0))
    if (lbl.sub) {
      ctx.font = '600 10.5px "Bahnschrift","Segoe UI",sans-serif'
      ctx.fillStyle = lbl.color
      ctx.fillText(lbl.sub, lx, ly + 8)
    }
    ctx.restore()
  }

  const bl = 13, bp = 7
  const corners: [number, number, number, number][] = [
    [bp, bp, 1, 1], [w - bp, bp, -1, 1], [bp, h - bp, 1, -1], [w - bp, h - bp, -1, -1]
  ]
  for (const [x, y, dx, dy] of corners) {
    ctx.strokeStyle = 'rgba(41,208,255,0.56)'
    ctx.lineWidth = 1.3
    ctx.beginPath(); ctx.moveTo(x, y + dy * bl); ctx.lineTo(x, y); ctx.lineTo(x + dx * bl, y); ctx.stroke()
    ctx.strokeStyle = 'rgba(248,196,68,0.34)'
    ctx.lineWidth = 0.85
    ctx.beginPath(); ctx.moveTo(x + dx * 3, y + dy * (bl - 4)); ctx.lineTo(x + dx * 3, y + dy * 3); ctx.lineTo(x + dx * (bl - 4), y + dy * 3); ctx.stroke()
  }

  if (w >= 520) {
    ctx.strokeStyle = 'rgba(120,188,248,0.22)'
    ctx.lineWidth = 0.9
    for (let i = 0; i < 9; i++) {
      const yy = h * 0.22 + (i / 8) * h * 0.56
      const tick = i % 2 === 0 ? 7 : 4
      ctx.beginPath(); ctx.moveTo(7, yy); ctx.lineTo(7 + tick, yy); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(w - 7, yy); ctx.lineTo(w - 7 - tick, yy); ctx.stroke()
    }
  }

  if (w >= 420 && h >= 285) {
    const azm = (((-cam.yaw * 180 / Math.PI) % 360) + 360) % 360
    const elv = Math.round(cam.pitch * 180 / Math.PI)
    ctx.save()
    ctx.beginPath(); ctx.arc(20, 20, 3, 0, Math.PI * 2)
    ctx.fillStyle = animating ? '#20dca0' : '#f8c444'; ctx.fill()
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
    ctx.font = '700 10px "Bahnschrift","Segoe UI",sans-serif'
    ctx.fillStyle = 'rgba(156,220,255,0.88)'
    ctx.fillText('NEURAL-TWIN // 全域实时拓扑', 28, 20)
    ctx.font = '600 9.5px "Bahnschrift","Segoe UI",sans-serif'
    ctx.fillStyle = 'rgba(148,188,228,0.72)'
    ctx.fillText(`AZM ${String(Math.round(azm)).padStart(3, '0')}°  ELV ${String(elv).padStart(2, '0')}°  ${cam.zoom.toFixed(2)}×  ${curLock ? 'LOCKED' : 'ORBIT'}`, 17, 34)

    if (w >= 500 && h >= 240 && m.dailyValues.length > 1) {
      const maxD = Math.max(1, ...m.dailyValues)
      const bars = m.dailyValues.slice(-30)
      const sx = 17, sy = 62, bw = 2, gap = 1
      for (let i = 0; i < bars.length; i++) {
        const bh = Math.max(2, (bars[i] / maxD) * 18)
        ctx.fillStyle = i >= bars.length - 7 ? 'rgba(41,208,255,0.85)' : 'rgba(92,158,228,0.42)'
        ctx.fillRect(sx + i * (bw + gap), sy - bh, bw, bh)
      }
      ctx.font = '600 9px "Bahnschrift","Segoe UI",sans-serif'
      ctx.fillStyle = 'rgba(148,200,248,0.74)'
      ctx.fillText(`7D 均 ${fmt(m.avg7d, 0)} kg/d`, sx + bars.length * (bw + gap) + 6, sy - 6)
    }
    ctx.restore()
  }

  if (w >= 480 && h >= 230) {
    const rx = w - 34, ry = 34, rr = 20
    ctx.save()
    ctx.fillStyle = 'rgba(4,12,28,0.72)'
    ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(41,208,255,0.38)'; ctx.lineWidth = 1; ctx.stroke()
    ctx.strokeStyle = 'rgba(148,197,255,0.18)'; ctx.lineWidth = 0.65
    ctx.beginPath(); ctx.moveTo(rx - rr, ry); ctx.lineTo(rx + rr, ry); ctx.moveTo(rx, ry - rr); ctx.lineTo(rx, ry + rr); ctx.stroke()
    const viewA = -cam.yaw - Math.PI / 2
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.arc(rx, ry, rr - 1, viewA - 0.36, viewA + 0.36); ctx.closePath()
    ctx.fillStyle = 'rgba(41,208,255,0.22)'; ctx.fill()
    FACTORY_COORDS.forEach(([bx, bz], i) => {
      const dept = m.depts[i]
      const br = 0.33
      const px = rx + bx * br * Math.cos(cam.yaw) - bz * br * Math.sin(cam.yaw)
      const py = ry + (bx * br * Math.sin(cam.yaw) + bz * br * Math.cos(cam.yaw))
      ctx.beginPath(); ctx.arc(px, py, 2, 0, Math.PI * 2)
      ctx.fillStyle = dept && dept.paidKg >= dept.recoveryKg ? '#ffbe66' : '#64f5c8'
      ctx.fill()
    })
    ctx.restore()
  }

  return hits
}
