import { useId, useState } from 'react'
import type { Matrix } from '../types/waste.ts'
import { colorFor, compact, fmt, short, useSize } from '../utils/format.ts'
import { Legend } from '../components/Legend.tsx'
import { Empty, Mark } from '../components/Panel.tsx'
import { evenlySpaced, range, segments } from './geometry.ts'

export type ChartStyle = 'stack' | 'series' | 'daily' | 'pae' | 'overweight'
type Props = { data: Matrix; kind: ChartStyle; label: string; colors?: string[] | undefined }

const dateLabel = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) ? s.slice(5).replace('-', '/') : s

export function LineBarChart(props: Props) {
  const { data, kind, colors } = props
  if (!data.labels.length || !data.series.some(s => s.values.some(v => v != null))) return <Empty />
  return <>
    {(kind === 'stack' || kind === 'series') && <Legend items={data.series} colors={colors} />}
    <Plot {...props} />
  </>
}

function Plot({ data, kind, colors, label }: Props) {
  const { ref, width: w, height: h } = useSize()
  const [cursor, setCursor] = useState<number | null>(null)
  const tooltipId = useId()
  const gradientId = 'wash' + tooltipId.replace(/:/g, '')
  const glowId = 'glow' + tooltipId.replace(/:/g, '')
  const { labels, series, unit } = data
  const n = labels.length
  const stacked = kind === 'stack', grouped = stacked || kind === 'series'
  const percentage = kind === 'pae' || kind === 'overweight'
  const values = stacked ? labels.map((_, i) => series.reduce((s, r) => s + (r.values[i] ?? 0), 0))
    : series.flatMap(row => row.values.filter((v): v is number => v !== null))
  const max = Math.max(...values, 0), min = Math.min(...values)
  const baseFs = w >= 650 ? 15 : w >= 480 ? 14 : w >= 350 ? 12.5 : 11.5
  const fs = h < 135 ? Math.min(baseFs, 12) : baseFs
  const span = Math.max(.0001, max - min)
  const lower = percentage && span > .0001 ? Math.max(0, min - .23 * span) : 0
  const upper = percentage ? max + .15 * span : max
  const intervals = h < 135 ? 2 : h < 165 ? 3 : h < 210 ? 4 : 5
  const scale = range(lower, upper, intervals)
  const suffix = percentage ? '%' : ''
  const digits = scale.max < 1 ? 4 : scale.max < 10 ? 2 : 1
  const axisLabels = scale.values.map(v => compact(v, digits) + suffix)
  const left = Math.ceil(Math.max(...axisLabels.map(s => s.length)) * fs * .56) + 11
  const right = grouped ? 10 : Math.min(32, w * .08)
  const top = percentage ? 18 : 14
  const bottom = h - (fs + 15)
  const width = Math.max(1, w - left - right), height = Math.max(1, bottom - top)
  const step = width / Math.max(1, grouped ? n : n - 1)
  const X = (i: number) => n === 1 ? left + width / 2 : left + (i + (grouped ? .5 : 0)) * step
  const Y = (v: number) => bottom - (v - scale.min) * height / (scale.max - scale.min)
  const xCount = grouped ? Math.max(2, Math.floor(width / (fs * 5.3))) : Math.max(2, Math.min(7, Math.floor(width / 62)))
  const ticks = evenlySpaced(n, xCount)
  const index = cursor == null ? null : Math.min(cursor, n - 1)
  const active = index !== null
  const hoverX = active ? X(index) : 0
  const labelChars = Math.max(3, Math.floor((width / Math.max(1, ticks.length)) / (fs * .95)))
  function select(x: number) {
    const ix = Math.round((x - left) / step - (grouped ? .5 : 0))
    setCursor(Math.max(0, Math.min(n - 1, ix)))
  }
  const keyNames = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape']
  const barW = Math.min(78, Math.max(1, step * .52))
  const percentIndices = kind === 'pae' && n === 12 ? [0, 3, 4, 6, 7, 10] :
    kind === 'overweight' && n === 8 ? [0, 2, 5, 6] : evenlySpaced(n, Math.max(2, Math.floor(width / 82)))
  const fontWidth = fs * .62
  const notes: { x: number; y: number; txt: string; i: number }[] = []
  if (percentage) for (const i of percentIndices) {
    const value = series[0].values[i]
    if (value == null) continue
    const txt = fmt(value, 2) + '%'
    const half = txt.length * fontWidth / 2
    const x = Math.min(w - half - 1, Math.max(left + half, X(i)))
    let y = Y(value) + (Y(value) > bottom - height * .28 ? fs + 5 : -fs * .98)
    if (y > bottom + 1) y = Y(value) - fs
    if (!notes.some(p => Math.abs(x - p.x) < 2 * half + 5 && Math.abs(y - p.y) < fs + 3)) notes.push({ x, y, txt, i })
  }
  return <div className="plot" ref={ref} role="img" aria-label={label + '，使用左右方向键查看数据'}
    aria-describedby={active ? tooltipId : undefined} tabIndex={0}
    onPointerMove={e => select(e.clientX - e.currentTarget.getBoundingClientRect().left)}
    onPointerDown={e => select(e.clientX - e.currentTarget.getBoundingClientRect().left)}
    onPointerLeave={e => { if (e.pointerType !== 'touch') setCursor(null) }}
    onFocus={e => { if (e.target.matches(':focus-visible')) setCursor(0) }}
    onBlur={() => setCursor(null)}
    onKeyDown={e => {
      if (!keyNames.includes(e.key)) return
      e.preventDefault()
      if (e.key === 'Escape') setCursor(null)
      else if (e.key === 'Home') setCursor(0)
      else if (e.key === 'End') setCursor(n - 1)
      else setCursor(Math.max(0, Math.min(n - 1, (index ?? 0) + (e.key === 'ArrowRight' ? 1 : -1))))
    }}>
    {w > 1 && h > 1 && <svg width={w} height={h} aria-hidden="true" fontSize={fs}>
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={kind === 'daily' ? '#29c7ff' : '#3b94ff'} stopOpacity={kind === 'daily' ? .24 : .30} />
          <stop offset="58%" stopColor="#0a58d0" stopOpacity=".09" />
          <stop offset="100%" stopColor="#040a16" stopOpacity="0" />
        </linearGradient>
        <filter id={glowId} x="-20" y="-20" width={w + 40} height={h + 40} filterUnits="userSpaceOnUse">
          <feGaussianBlur stdDeviation="1.5" result="b" />
          <feComponentTransfer in="b" result="soft"><feFuncA type="linear" slope="0.48" /></feComponentTransfer>
          <feMerge><feMergeNode in="soft" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
        {stacked && series.map((r, j) => {
          const c = colorFor(r.label, j, colors)
          return <linearGradient key={r.id} id={gradientId + 's' + j} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={c} stopOpacity=".96" />
            <stop offset="100%" stopColor={c} stopOpacity=".62" />
          </linearGradient>
        })}
      </defs>
      {scale.values.map((v, i) => <g key={v}>
        <line x1={left} x2={w - right} y1={Y(v)} y2={Y(v)}
          stroke={i ? 'rgba(148,197,255,.11)' : 'rgba(148,197,255,.32)'}
          strokeDasharray={i ? '2 5' : undefined} />
        <text className="axis" x={left - 9} y={Y(v)} dy=".35em" textAnchor="end">{axisLabels[i]}</text>
      </g>)}
      {ticks.map(i => {
        const text = dateLabel(labels[i])
        const maxChars = /^[\d.\/%-]+$/.test(text) ? Math.max(5, labelChars) : labelChars
        const content = short(text, maxChars)
        const half = content.length * fs * (/^[\d.\/%-]+$/.test(content) ? .3 : .5) + 1
        return <text className="axis" key={i} x={Math.max(half, Math.min(w - half, X(i)))} y={h - 5} textAnchor="middle">{content}</text>
      })}
      {active && <line x1={hoverX} x2={hoverX} y1={top} y2={bottom} stroke="rgba(122,226,255,.68)" strokeDasharray="3 4" />}
      {stacked ? labels.map((_, i) => {
        let sum = 0
        const incomplete = series.some(r => r.values[i] === null)
        if (incomplete) return <text x={X(i)} y={bottom - 8} textAnchor="middle" key={i} fill="#85a7cd">—</text>
        return <g key={i} opacity={!active || index === i ? 1 : .52}>
          {series.map((r, j) => {
            const a = sum
            sum += r.values[i] ?? 0
            const yTop = Y(sum)
            const segH = Math.max(0, Y(a) - yTop - (series.length > 6 ? 0 : .9))
            return <g key={r.id}>
              <rect x={X(i) - barW / 2} y={yTop} width={barW}
                height={segH} rx={j === series.length - 1 ? 2.5 : 0} fill={'url(#' + gradientId + 's' + j + ')'} />
              {j === series.length - 1 && segH > 2 && <line x1={X(i) - barW / 2 + 1} x2={X(i) + barW / 2 - 1} y1={yTop + 0.75} y2={yTop + 0.75}
                stroke="rgba(240,248,255,.55)" strokeWidth="1.2" />}
            </g>
          })}
        </g>
      }) : series.map((row, j) => {
        const color = colorFor(row.label, j, colors)
        const fill = kind === 'daily' || kind === 'overweight'
        return <g key={row.id}>
          {segments(row.values).map(indices => {
            const pts = indices.map(i => X(i) + ',' + Y(row.values[i]!)).join(' ')
            const head = indices[0], last = indices[indices.length - 1]
            return <g key={head}>
              {fill && <polygon points={X(head) + ',' + bottom + ' ' + pts + ' ' + X(last) + ',' + bottom} fill={'url(#' + gradientId + ')'} />}
              <polyline points={pts} fill="none" stroke={color} strokeWidth={w > 460 ? 2.1 : 1.85}
                filter={'url(#' + glowId + ')'}
                strokeLinejoin="round" strokeLinecap="round" strokeDasharray={kind === 'pae' ? '6 4.5' : undefined} />
            </g>
          })}
          {row.values.map((v, i) => v === null || ((n > 60 || percentage) && i !== index && !notes.some(it => it.i === i) && n > 1 &&
            (row.values[i - 1] != null || row.values[i + 1] != null)) ? null :
            <circle key={i} cx={X(i)} cy={Y(v)} r={index === i ? 4.8 : grouped ? 3.6 : 2.1}
              strokeWidth={index === i ? 2.2 : grouped ? 2 : 1} stroke={index === i ? '#f4bd41' : color}
              fill={grouped || index === i ? '#071226' : color} />)}
        </g>
      })}
      {notes.map(note => <text key={note.i} className="point-text" x={note.x} y={note.y}
        textAnchor="middle" dy=".25em">{note.txt}</text>)}
    </svg>}
    {active && <div id={tooltipId} className="tooltip" role="tooltip" aria-live="polite"
      style={{ left: hoverX > w * .5 ? undefined : Math.min(hoverX + 13, w * .42), right: hoverX > w * .5 ? Math.min(w - hoverX + 13, w * .42) : undefined }}>
      <b>{labels[index]}</b>
      {series.map((row, j) => <div key={row.id}>
        <Mark color={colorFor(row.label, j, colors)} /><span>{row.label}</span>
        <strong>{compact(row.values[index], 4)}{row.values[index] != null && unit ? ' ' + unit : ''}</strong>
      </div>)}
    </div>}
  </div>
}
