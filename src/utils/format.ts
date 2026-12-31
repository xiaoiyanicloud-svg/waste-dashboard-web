import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { shifts } from '../types/waste.ts'

export const palette = ['#29c7ff', '#20dca0', '#f4bd41', '#928bf5', '#e36a84', '#3b94ff', '#8ccf72', '#cf7eb5', '#6ca0dc', '#2cc2b2', '#e89254', '#7e8ee0']
export const shiftColors = ['#29c7ff', '#20dca0', '#f4bd41']

export function colorFor(label: string, i: number, colors: string[] = palette) {
  const ix = shifts.findIndex(s => s === label)
  return ix >= 0 ? shiftColors[ix] : colors[i % colors.length]
}

const formats = new Map<number, Intl.NumberFormat>()
const beijingDateTimeFormat = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false
})

export function formatBeijingTime(iso: string) {
  return beijingDateTimeFormat.format(new Date(iso))
}

export function fmt(val: number | null | undefined, digits = 1) {
  if (val == null || !Number.isFinite(val)) return '—'
  const format = formats.get(digits) ?? new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
  formats.set(digits, format)
  return format.format(val)
}

export const compact = (n: number | null, digits = 2) => n == null ? '—' : fmt(n, digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
export const pct = (n: number | null, digits = 2) => n == null ? '—' : fmt(n, digits) + '%'
export const short = (s: string, len: number) => s.length > len ? s.slice(0, Math.max(1, len - 1)) + '…' : s
export const cssVars = (values: Record<string, string | number>) => values as CSSProperties

export function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => {
      const width = el.clientWidth, height = el.clientHeight
      setSize(prev => prev.width === width && prev.height === height ? prev : { width, height })
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}
