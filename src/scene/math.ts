import type { Mode, Projected, Vec3 } from './types.ts'

export const MODES: { id: Mode; label: string }[] = [
  { id: 'factory', label: '全域孪生' },
  { id: 'value', label: '价值博弈' },
  { id: 'matrix', label: '12类废料' }
]

export const C = {
  paidTop: [255, 208, 130] as const,
  paidSide: [232, 118, 42] as const,
  paidDark: [104, 40, 14] as const,
  recTop: [148, 255, 224] as const,
  recSide: [20, 212, 156] as const,
  recDark: [6, 84, 66] as const,
  cyan: [41, 208, 255] as const,
  blue: [18, 112, 240] as const,
  blueMid: [16, 68, 146] as const,
  blueDark: [6, 26, 68] as const,
  gold: [248, 196, 68] as const,
  ice: [186, 232, 255] as const
}

export const rgba = (rgb: readonly [number, number, number], a: number) =>
  `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// Deterministic floating 3D starfield / ambient cyber motes
export const MOTES: { x: number; y: number; z: number; size: number; speed: number; hue: 0 | 1 | 2 }[] =
  Array.from({ length: 64 }, (_, i) => {
    const a = i * 2.399963
    const r = 1.65 + ((i * 37) % 100) / 36
    return {
      x: Math.cos(a) * r,
      y: 0.24 + ((i * 53) % 100) / 32,
      z: Math.sin(a) * r,
      size: 0.7 + ((i * 19) % 10) * 0.14,
      speed: 0.12 + ((i * 29) % 10) * 0.025,
      hue: (i % 5 === 0 ? 2 : i % 3 === 0 ? 1 : 0) as 0 | 1 | 2
    }
  })

// Regular octahedron vertices & edges (inner core + rooftop diamond beacons)
export const OCTA_V: Vec3[] = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]
]
export const OCTA_E: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1]
]

// Golden-ratio icosahedron (12 vertices normalized to unit sphere, 30 edges)
const PHI = (1 + Math.sqrt(5)) / 2
const NORM_ICO = Math.hypot(1, PHI)
export const ICO_V: Vec3[] = ([
  [0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI],
  [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0],
  [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]
] as Vec3[]).map(([x, y, z]) => [x / NORM_ICO, y / NORM_ICO, z / NORM_ICO])

export const ICO_E: [number, number][] = (() => {
  const edges: [number, number][] = []
  for (let i = 0; i < ICO_V.length; i++) {
    for (let j = i + 1; j < ICO_V.length; j++) {
      const d = Math.hypot(ICO_V[i][0] - ICO_V[j][0], ICO_V[i][1] - ICO_V[j][1], ICO_V[i][2] - ICO_V[j][2])
      if (d < 1.15) edges.push([i, j])
    }
  }
  return edges
})()

export const FACTORY_COORDS: [number, number][] = [[-1.68, -0.98], [1.68, -0.98], [1.52, 1.08], [-1.52, 1.08]]
export const FACTORY_SHELLS: [number, number][] = [[0.38, 0.30], [0.34, 0.30], [0.46, 0.34], [0.48, 0.28]]

export function project(v: Vec3, yaw: number, pitch: number, cx: number, cy: number, scale: number, fov: number): Projected {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  const x1 = v[0] * cyaw - v[2] * syaw
  const z1 = v[0] * syaw + v[2] * cyaw
  const y2 = v[1] * cp - z1 * sp
  const z2 = v[1] * sp + z1 * cp
  const s = fov / Math.max(1.2, fov + z2)
  return { x: cx + x1 * scale * s, y: cy - y2 * scale * s, z: z2, s }
}

export function bezier3(p0: Vec3, p1: Vec3, p2: Vec3, t: number): Vec3 {
  const u = 1 - t
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    u * u * p0[2] + 2 * u * t * p1[2] + t * t * p2[2]
  ]
}
