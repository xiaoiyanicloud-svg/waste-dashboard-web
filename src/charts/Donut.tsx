import { useId, useState } from 'react'
import { shifts } from '../types/waste.ts'
import type { Breakdown } from '../types/waste.ts'
import { colorFor, pct, shiftColors } from '../utils/format.ts'
import { useBoard } from '../components/BoardContext.tsx'
import { Empty, Mark } from '../components/Panel.tsx'

const ringPalettes = {
  inspection: ['#eb8a3e', '#3b94ff', '#20dca0', '#928bf5', '#e06c88', '#f4bd41'],
  vs: ['#eb8a3e', '#1e88ff'],
  loss: ['#eb8a3e', '#1e88ff', '#20dca0', '#928bf5', '#f4bd41'],
  shift: shiftColors
}

export function Donut({ data, variant }: { data: Breakdown | null; variant: keyof typeof ringPalettes }) {
  const { demo } = useBoard()
  const [hover, setHover] = useState<number | null>(null)
  const wellId = 'well' + useId().replace(/:/g, '')
  const shift = variant === 'shift', loss = variant === 'loss'
  const illustrative = demo && !data && (loss || shift)
  if (!data?.length && !illustrative) return <Empty />
  const missingShift = demo && shift && data?.length === 1 && data[0].sharePct === null
  const items: Breakdown = data ?? (shift ? shifts.map(label => ({ id: label, label, sharePct: null })) : [])
  const values = illustrative ? (shift ? [33.81, 22.16, 44.03] : [65, 35]) : items.map(r => r.sharePct ?? 0)
  const colors = ringPalettes[variant]
  const sum = values.reduce((a, b) => a + b, 0)
  const valid = sum > 0 && (illustrative || items.every(v => v.sharePct !== null))
  let offset = 0
  const middle = illustrative ? (shift ? '比例示意' : 'Other loss') : variant === 'inspection' ? '废薯片' : shift ? '班次分布' : loss ? 'Other loss' : ''
  const highlighted = hover === null ? undefined : items[hover]
  return <div className={'donut ' + variant + (illustrative ? ' illustrative' : '') + (items.length > 6 ? ' many' : '')}>
    <div className="ring-wrap">
      <svg className="ring" aria-hidden="true" viewBox="0 0 220 220">
        <defs>
          <radialGradient id={wellId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#122a52" stopOpacity=".46" />
            <stop offset="72%" stopColor="#071326" stopOpacity=".22" />
            <stop offset="100%" stopColor="#030914" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="110" cy="110" r="103" fill="none" stroke="rgba(148,197,255,.20)" strokeWidth="1.5" strokeDasharray="1 5" />
        <circle cx="110" cy="110" r="68" fill={'url(#' + wellId + ')'} stroke="rgba(148,197,255,.14)" strokeWidth="1" />
        <circle cx="110" cy="110" r="88" fill="none" stroke="rgba(148,197,255,.09)" strokeWidth="23" />
        {valid && values.map((v, i) => {
          const length = v * 100 / sum
          const gap = length >= 100 ? 0 : Math.min(.55, length * .16)
          const start = offset + gap / 2
          offset += length
          return <circle key={i} transform="rotate(-90 110 110)" cx="110" cy="110" r="88" pathLength="100"
            fill="none" strokeWidth={hover === i ? 27 : 23} stroke={colorFor(items[i]?.label ?? '', i, colors)}
            opacity={hover == null || hover === i ? 1 : .38} strokeDasharray={(length - gap) + ' ' + (100 - length + gap)}
            strokeDashoffset={-start} onPointerEnter={() => { if (!illustrative) setHover(i) }} onPointerLeave={() => setHover(null)} />
        })}
      </svg>
      <div className="ring-center">
        {highlighted && !illustrative ? <><strong>{pct(highlighted.sharePct)}</strong><small>{highlighted.label}</small></>
          : <><strong>{valid ? middle : missingShift ? items[0].label : '—'}</strong>{illustrative && loss && <small>示意 · 分类待确认</small>}{missingShift && <small>占比待确认</small>}</>}
      </div>
    </div>
    {items.length > 0 && <div className="donut-labels">
      <ul>
        {items.map((item, i) => <li key={item.id} className={hover === i ? 'hovered' : ''}
          onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
          <Mark color={colorFor(item.label, i, colors)} />
          <span title={item.label}>{item.label}</span>
          <strong>{pct(item.sharePct)}</strong>
        </li>)}
      </ul>
      {(illustrative || missingShift) && shift && <p className="chart-note">原图使用早、中、晚班，与甲、乙、丙的对应关系待确认</p>}
    </div>}
  </div>
}
