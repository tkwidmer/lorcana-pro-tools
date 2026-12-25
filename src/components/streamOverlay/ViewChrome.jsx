import { formatClock } from '../../lib/streamOverlay'

// Small pieces the OBS view's live frame and its break screen share. All of
// them read the frame's theme variables (--fill, --accent, --on-fill).

// Oswald has no tabular figures (`tabular-nums` does nothing to it), so each
// digit gets a cell as wide as its widest, the 0: a ticking clock keeps its width.
export function Clock({ ms }) {
  return [...formatClock(ms)].map((ch, i) => (
    ch === ':' ? ch : <span key={i} className="inline-block w-[1ch] text-center">{ch}</span>
  ))
}

export function WinnerRibbon() {
  return <div className="px-5 py-1 bg-(--accent) text-(--fill) text-xl uppercase tracking-[0.35em]">Winner</div>
}

// Mirrors Nav's lockup; the caller places it.
export function BrandLockup() {
  return (
    <>
      <img src="/inkborn_forge_mark_64.png" alt="" className="h-8 w-8 rounded-sm" />
      <span className="text-xl uppercase tracking-[0.12em]">InkbornForge</span>
    </>
  )
}

// The box every panel over the gameplay cam is drawn in: between the side
// columns (`edge` in from each side, see camPanelEdge), below the top banner,
// 40px above the frame's bottom edge. A column unless `row`.
export function CamPanel({ edge, row = false, children }) {
  return (
    <div className={`absolute flex ${row ? '' : 'flex-col '}bg-(--fill)/95 border-4 border-(--accent) rounded-lg overflow-hidden`} style={{ left: edge, right: edge, top: 170, bottom: 40 }}>
      {children}
    </div>
  )
}

export function CamPanelHeading({ title, sub }) {
  return (
    <div className="pt-6 text-center">
      <span className="text-2xl uppercase tracking-[0.4em] text-(--on-fill)/60">{title}</span>
      {sub && <span className="ml-6 text-2xl uppercase tracking-wide text-(--accent)">{sub}</span>}
    </div>
  )
}

// The break screen's heading: what it is showing, a caption, the banner note.
export function BreakHeading({ title, sub, note }) {
  return (
    <div className="text-center">
      <div className="text-2xl uppercase tracking-[0.4em] text-(--on-fill)/60">{title}</div>
      {sub && <div className="mt-1 text-3xl uppercase tracking-wide text-(--accent)">{sub}</div>}
      {note && <div className="mt-2 text-2xl uppercase tracking-[0.3em] text-(--on-fill)/70">{note}</div>}
    </div>
  )
}
