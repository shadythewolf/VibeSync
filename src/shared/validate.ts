/** Small coercion helpers shared by the settings and look validators. Never throw. */

export const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

export function num(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  if (!Number.isFinite(n)) return def
  return Math.min(max, Math.max(min, n))
}

export function int(v: unknown, def: number, min: number, max: number): number {
  return Math.round(num(v, def, min, max))
}

export function bool(v: unknown, def: boolean): boolean {
  return typeof v === 'boolean' ? v : def
}

export function oneOf<T extends string | number>(v: unknown, def: T, allowed: readonly T[]): T {
  return (allowed as readonly unknown[]).includes(v) ? (v as T) : def
}

const HEX_COLOR = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/
export function normalizeHexColor(v: unknown, def: string): string {
  if (typeof v !== 'string') return def
  const s = v.trim()
  if (!HEX_COLOR.test(s)) return def
  if (s.length === 4) {
    return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase()
  }
  return s.toUpperCase()
}

export function isValidHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX_COLOR.test(v.trim())
}
