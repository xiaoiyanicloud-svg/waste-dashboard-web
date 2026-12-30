export type Mode = 'factory' | 'value' | 'matrix'
export type Vec3 = [number, number, number]
export type Projected = { x: number; y: number; z: number; s: number }

export type HitTarget = {
  id: string
  label: string
  x: number
  y: number
  r: number
  wx: number
  wz: number
  weightKg: number
  paidKg?: number
  recoveryKg?: number
  sharePct: number
  topCat?: string
  kind: 'dept' | 'paid' | 'recovery'
  link?: boolean
}

export type Camera = {
  yaw: number
  pitch: number
  zoom: number
  tyaw: number
  tpitch: number
  tzoom: number
}

export type FaceItem = { z: number; draw: () => void }

export type TwinDept = {
  id: string
  label: string
  weightKg: number
  paidKg: number
  recoveryKg: number
  sharePct: number
  recRate: number
  topCat: string
}

export type TwinCategory = {
  id: string
  label: string
  weightKg: number
  kind: 'paid' | 'recovery'
  sharePct: number
  link: boolean
}

export type TwinModel = {
  hasTotal: boolean
  total: number
  paidKg: number
  recKg: number
  paidShare: number
  recShare: number
  depts: TwinDept[]
  cats: TwinCategory[]
  chips: TwinCategory | undefined
  chipsPaidShare: number
  dailyValues: number[]
  avg7d: number
}

export type TwinLabel = {
  x: number
  y: number
  text: string
  sub?: string
  color: string
  active: boolean
  z: number
  anchorY: number
}
