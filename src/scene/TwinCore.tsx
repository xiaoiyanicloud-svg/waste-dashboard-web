import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Board } from '../types/waste.ts'
import { fmt, pct } from '../utils/format.ts'
import { clamp, MODES } from './math.ts'
import { buildTwinModel } from './model.ts'
import { renderTwinFrame } from './renderer.ts'
import type { Camera, HitTarget, Mode } from './types.ts'

export function TwinCore({ data, link }: { data: Board<'solid'>; link: string }) {
  const [mode, setMode] = useState<Mode>('factory')
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState<HitTarget | null>(null)
  const [lockedId, setLockedId] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const hitsRef = useRef<HitTarget[]>([])
  const hoverIdRef = useRef<string | null>(null)
  const lockedIdRef = useRef<string | null>(null)
  const modeRef = useRef<Mode>('factory')
  const pausedRef = useRef(false)
  const camRef = useRef<Camera>({ yaw: -0.44, pitch: 0.42, zoom: 1, tyaw: -0.44, tpitch: 0.42, tzoom: 1 })
  const dragRef = useRef<{ active: boolean; moved: boolean; lx: number; ly: number }>({ active: false, moved: false, lx: 0, ly: 0 })
  const titleId = useId()

  modeRef.current = mode
  pausedRef.current = paused
  lockedIdRef.current = lockedId

  const model = useMemo(() => buildTwinModel(data), [data])
  const modelRef = useRef(model)
  modelRef.current = model

  const applyModeCamera = (targetMode: Mode) => {
    const c = camRef.current
    c.tyaw = targetMode === 'matrix' ? -0.35 : -0.44
    c.tpitch = targetMode === 'value' ? 0.34 : 0.42
    c.tzoom = 1
  }

  const resetView = () => {
    setLockedId(null)
    lockedIdRef.current = null
    setHovered(null)
    hoverIdRef.current = null
    applyModeCamera(modeRef.current)
  }

  useEffect(() => {
    setLockedId(null)
    lockedIdRef.current = null
    setHovered(null)
    hoverIdRef.current = null
    applyModeCamera(mode)
  }, [mode])

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = stageRef.current
    if (!canvas || !stage) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let raf = 0, disposed = false
    let t = 0, w = 0, h = 0, lastNow = 0
    let pageVisible = !document.hidden
    let inView = true

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = Math.max(1, stage.clientWidth)
      h = Math.max(1, stage.clientHeight)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const canAnimate = () => !reduce && !pausedRef.current && pageVisible && inView

    const render = (now = performance.now()) => {
      raf = 0
      if (disposed || w < 2 || h < 2) return
      const curLock = lockedIdRef.current
      const cam = camRef.current
      const animating = canAnimate()
      const dt = lastNow ? Math.min(0.05, Math.max(0, (now - lastNow) / 1000)) : 1 / 60
      lastNow = animating ? now : 0
      const step = dt * 60
      const ease = reduce ? 1 : 1 - Math.pow(1 - 0.14, step)

      if (!dragRef.current.active && !hoverIdRef.current && !curLock && animating) {
        cam.tyaw += 0.0022 * step
      }
      const yawDiff = Math.atan2(Math.sin(cam.tyaw - cam.yaw), Math.cos(cam.tyaw - cam.yaw))
      cam.yaw += yawDiff * ease
      cam.pitch += (cam.tpitch - cam.pitch) * ease
      cam.zoom += (cam.tzoom - cam.zoom) * ease

      hitsRef.current = renderTwinFrame({
        ctx, w, h, t,
        model: modelRef.current,
        mode: modeRef.current,
        cam,
        hoverId: hoverIdRef.current,
        lockedId: curLock,
        animating
      })

      if (animating) {
        t += dt * 0.96
        raf = requestAnimationFrame(render)
      }
    }

    const redrawOnce = () => {
      if (!canAnimate() && !raf) {
        lastNow = 0
        raf = requestAnimationFrame(render)
      }
    }

    const syncLoop = () => {
      if (disposed) return
      if (canAnimate()) {
        if (!raf) { lastNow = 0; raf = requestAnimationFrame(render) }
      } else if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
        lastNow = 0
      }
    }

    resize()
    render()
    const obs = new ResizeObserver(() => { resize(); if (!canAnimate()) render() })
    obs.observe(stage)
    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(([entry]) => {
          inView = entry?.isIntersecting ?? true
          syncLoop()
        }, { threshold: 0.05 })
      : null
    io?.observe(stage)
    const onVisibility = () => {
      pageVisible = !document.hidden
      syncLoop()
    }
    document.addEventListener('visibilitychange', onVisibility)

    const findHit = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect()
      const mx = clientX - rect.left, my = clientY - rect.top
      let best: HitTarget | null = null, bestD = Infinity
      for (const hit of hitsRef.current) {
        const d = Math.hypot(mx - hit.x, my - hit.y)
        if (d <= hit.r && d < bestD) { best = hit; bestD = d }
      }
      return best
    }
    const onDown = (e: PointerEvent) => {
      dragRef.current = { active: true, moved: false, lx: e.clientX, ly: e.clientY }
      canvas.setPointerCapture(e.pointerId)
    }
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current
      if (d.active) {
        const dx = e.clientX - d.lx, dy = e.clientY - d.ly
        if (Math.hypot(dx, dy) > 2) d.moved = true
        d.lx = e.clientX; d.ly = e.clientY
        camRef.current.tyaw += dx * 0.0085
        camRef.current.tpitch = clamp(camRef.current.tpitch + dy * 0.006, 0.16, 1.12)
        redrawOnce()
        return
      }
      const hit = findHit(e.clientX, e.clientY)
      const nextId = hit?.id ?? null
      if (nextId !== hoverIdRef.current) {
        hoverIdRef.current = nextId
        setHovered(hit)
        canvas.style.cursor = hit ? 'pointer' : 'grab'
        redrawOnce()
      }
    }
    const onUp = (e: PointerEvent) => {
      const d = dragRef.current
      d.active = false
      if (!d.moved) {
        const hit = findHit(e.clientX, e.clientY)
        if (hit?.link) { location.hash = link; return }
        if (hit) {
          if (lockedIdRef.current === hit.id) {
            lockedIdRef.current = null
            setLockedId(null)
          } else {
            lockedIdRef.current = hit.id
            setLockedId(hit.id)
            camRef.current.tyaw = -Math.atan2(hit.wx, hit.wz) - 0.35
          }
          setHovered(hit)
          redrawOnce()
        } else {
          lockedIdRef.current = null
          setLockedId(null)
          setHovered(null)
          redrawOnce()
        }
      }
    }
    const onLeave = (e?: PointerEvent) => {
      if (e && canvas.hasPointerCapture?.(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
      dragRef.current.active = false
      hoverIdRef.current = null
      setHovered(null)
      canvas.style.cursor = 'grab'
      redrawOnce()
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      camRef.current.tzoom = clamp(camRef.current.tzoom - e.deltaY * 0.0008, 0.72, 1.48)
      redrawOnce()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); camRef.current.tyaw -= 0.18; redrawOnce() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); camRef.current.tyaw += 0.18; redrawOnce() }
      else if (e.key === 'ArrowUp') { e.preventDefault(); camRef.current.tpitch = clamp(camRef.current.tpitch + 0.1, 0.16, 1.12); redrawOnce() }
      else if (e.key === 'ArrowDown') { e.preventDefault(); camRef.current.tpitch = clamp(camRef.current.tpitch - 0.1, 0.16, 1.12); redrawOnce() }
      else if (e.key === 'r' || e.key === 'R') { resetView(); redrawOnce() }
    }

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onLeave)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('keydown', onKey)
    return () => {
      disposed = true
      cancelAnimationFrame(raf)
      obs.disconnect()
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onLeave)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('keydown', onKey)
    }
  }, [link, mode, model, paused])

  const activeTarget = hovered ?? (lockedId ? hitsRef.current.find(h => h.id === lockedId) ?? null : null)

  return <section className="panel surface twin-panel" aria-labelledby={titleId}>
    <div className="panel-heading twin-head">
      <h2 id={titleId}>智慧固废 3D 决策中枢</h2>
      <div className="twin-modes" role="group" aria-label="3D 视图模式">
        {MODES.map(m => <button key={m.id} type="button" aria-pressed={mode === m.id}
          onClick={() => setMode(m.id)}>{m.label}</button>)}
      </div>
    </div>
    <div className="twin-stage" ref={stageRef}>
      <canvas ref={canvasRef} tabIndex={0} role="img"
        aria-label={`智慧固废 3D 决策中枢交互视图，总重量 ${model.hasTotal ? fmt(model.total, 1) + ' kg' : '暂无'}，付费处置 ${pct(model.paidShare, 1)}，变卖回收 ${pct(model.recShare, 1)}。支持拖曳旋转、滚轮缩放、点击锁定聚焦与方向键操作。`} />
      <div className="twin-tools">
        <button type="button" className="twin-btn" onClick={() => setPaused(v => !v)}>{paused ? '开启巡航' : '暂停巡航'}</button>
        <button type="button" className="twin-btn" onClick={resetView}>重置视角</button>
      </div>
      {activeTarget && <div className="twin-card" role="status" aria-live="polite">
        <b>{activeTarget.label}{activeTarget.link ? ' · 点击下钻产线' : lockedId === activeTarget.id ? ' · 已锁定聚焦' : ''}</b>
        <div><span>重量占比</span><strong>{fmt(activeTarget.weightKg, 1)} kg · {pct(activeTarget.sharePct, 1)}</strong></div>
        {activeTarget.paidKg !== undefined && <div><span>付费 / 回收</span><strong>{fmt(activeTarget.paidKg, 1)} / {fmt(activeTarget.recoveryKg, 1)} kg</strong></div>}
      </div>}
    </div>
    <div className="twin-foot">
      <span className="twin-pill paid">付费 {pct(model.paidShare, 1)}</span>
      <span className="twin-pill rec">回收 {pct(model.recShare, 1)}</span>
      {model.chips && <a className="twin-pill lever" href={link}>首要痛点 {model.chips.label} {pct(model.chips.sharePct, 1)} ›</a>}
      <span className="twin-hint">拖曳360° · 点击锁定</span>
    </div>
  </section>
}
