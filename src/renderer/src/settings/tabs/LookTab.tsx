/**
 * Look tab: the preset bar stays pinned on top, one section of the look is shown below it.
 */
import type { ReactElement } from 'react'
import { SegmentedControl } from '@renderer/components/ui/SegmentedControl'
import { LOOK_SECTIONS, useUiStore, type LookSection } from '@renderer/store/uiStore'
import { ColorsSection } from '../look/ColorsSection'
import { BarsSection, EffectsSection, LyricsSection, MotionSection, OverlaySection } from '../look/LookSections'
import { PresetBar } from '../look/PresetBar'

const SECTIONS: Record<LookSection, { label: string; component: () => ReactElement }> = {
  bars: { label: 'Bars', component: BarsSection },
  colors: { label: 'Colors', component: ColorsSection },
  effects: { label: 'Effects', component: EffectsSection },
  motion: { label: 'Motion', component: MotionSection },
  overlay: { label: 'Overlay', component: OverlaySection },
  lyrics: { label: 'Lyrics', component: LyricsSection }
}

export function LookTab(): ReactElement {
  const section = useUiStore((s) => s.lookSection)
  const setSection = useUiStore((s) => s.setLookSection)
  const Active = SECTIONS[section].component
  return (
    <>
      <div className="look-head">
        <PresetBar />
        <SegmentedControl<LookSection>
          label="Look section"
          value={section}
          options={LOOK_SECTIONS.map((s) => ({ value: s, label: SECTIONS[s].label, 'data-testid': `look-section-${s}` }))}
          onChange={setSection}
          size="sm"
          block
        />
      </div>
      <Active />
    </>
  )
}

export default LookTab
