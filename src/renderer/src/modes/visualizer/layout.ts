/**
 * Bar layout for the visualizer: where the baseline sits, how tall the tallest bar may be,
 * and how wide each bar slot is. Pure so it can be tested; recomputed only when the size or
 * a layout-relevant Look value changes.
 */
import type { LookBars } from '@shared/look'

/** Empty space kept above the tallest possible bar (title bar is 40 px in fullscreen). */
export const TOP_CLEARANCE = 64

export interface BarLayout {
  /** Space reserved for the maximum horizontal bass zoom. */
  inset: number
  /** Width of one bar slot; when mirrored, half the canvas is divided by barCount. */
  slot: number
  barW: number
  /** Left padding inside a slot so the bar is centred. */
  pad: number
  /** Peak-cap height. */
  capH: number
  /** y of the bar baseline (CSS px). */
  baseY: number
  maxBarH: number
  /** y of the tallest possible bar top. */
  top: number
  /** Height of the reflection below the baseline (0 when off). */
  reflH: number
}

/**
 * @param n number of bars actually drawn (the analysis frame's bar count); defaults to bars.barCount.
 */
export function computeBarLayout(w: number, h: number, bars: LookBars, beatZoom: number, n: number = bars.barCount): BarLayout {
  const maxZoom = 1 + Math.max(0, beatZoom)
  const inset = (w - w / maxZoom) * 0.5 + Math.min(4, w * 0.01)
  const usableWidth = Math.max(1, w - 2 * inset)
  const span = bars.mirror ? usableWidth * 0.5 : usableWidth
  const slot = n > 0 ? span / n : span
  const barW = Math.max(1, slot * bars.barWidth - bars.barSpacing)
  const pad = (slot - barW) * 0.5
  const capH = Math.max(2, Math.min(4, Math.round(barW * 0.3)))

  const baseY = Math.round(h * (bars.reflection ? 0.8 : 0.9))
  // The tallest bar, its peak cap and the bass zoom (scaled around the baseline) must all
  // stay below the clearance: in fullscreen the title bar floats over the top of the stage.
  const clearance = Math.max(TOP_CLEARANCE, Math.round(h * 0.08))
  const fit = Math.floor((baseY - clearance) / maxZoom) - capH - 2
  const maxBarH = Math.max(1, Math.min(Math.round(h * bars.height), fit))
  const top = baseY - maxBarH
  const reflH = bars.reflection ? Math.max(0, Math.min(h - baseY, Math.round(maxBarH * 0.45))) : 0
  return { inset, slot, barW, pad, capH, baseY, maxBarH, top, reflH }
}
