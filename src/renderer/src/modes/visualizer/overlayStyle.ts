/** Overlay font, scale and placement derived from the Look's overlay options. */
import type { LookOverlay, OverlayFont, TrackInfoPosition } from '@shared/look'

export const OVERLAY_FONTS: Record<OverlayFont, string> = {
  default: 'var(--font)',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", "Quicksand", var(--font)',
  serif: 'ui-serif, Georgia, "Noto Serif", "DejaVu Serif", serif',
  mono: 'var(--font-mono)'
}

export function overlayCssVars(o: LookOverlay): Record<'--overlay-font' | '--overlay-scale', string> {
  return { '--overlay-font': OVERLAY_FONTS[o.font], '--overlay-scale': String(o.uiScale) }
}

/** Up next sits bottom-right unless the track info took that corner. */
export function upNextSide(pos: TrackInfoPosition): 'left' | 'right' {
  return pos === 'right' ? 'left' : 'right'
}
