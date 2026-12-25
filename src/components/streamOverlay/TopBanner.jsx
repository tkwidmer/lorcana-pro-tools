import { timerRemainingMs } from '../../lib/streamOverlay'
import { Clock } from './ViewChrome'

// The live frame's top banner: event and up to two sponsor logos, the round
// (the winner and score once the match is decided), the round clock and the
// banner note.
export function TopBanner({ state, now, winner }) {
  const remaining = timerRemainingMs(state, now)
  const result = winner === null ? null : `${state.players[winner].name} ${state.players[winner].gameWins}-${state.players[1 - winner].gameWins}`
  return (
    // The banner's own fill: rebinding --fill / --on-fill here restyles it alone.
    <div
      className="absolute top-0 left-1/2 -translate-x-1/2 flex flex-col items-center px-8 py-3 bg-(--fill) text-(--on-fill) border-x-4 border-b-4 border-(--accent) rounded-b-lg"
      style={{ '--fill': state.theme.banner, '--on-fill': state.theme.bannerText }}
    >
      <div className="flex items-center gap-8">
        {state.eventLogoUrl
          ? <img src={state.eventLogoUrl} alt={state.eventName} className="h-16 object-contain" />
          : <div className="text-3xl uppercase tracking-wide">{state.eventName || '\u00A0'}</div>}
        {state.sponsorLogoUrl && <img src={state.sponsorLogoUrl} alt="" className="h-16 object-contain -ml-4" />}
        {state.sponsor2LogoUrl && <img src={state.sponsor2LogoUrl} alt="" className="h-16 object-contain -ml-4" />}
        {result ? <Stat label="Winner" value={result} /> : <Stat label="Round" value={state.round || '—'} />}
        <Stat label="Time" value={<Clock ms={remaining} />} warn={state.timerEndsAt !== null && remaining < 5 * 60 * 1000} />
      </div>
      {state.note && <div className="mt-2 text-xl uppercase tracking-[0.3em] text-(--on-fill)/70 max-w-[1100px] truncate">{state.note}</div>}
    </div>
  )
}

function Stat({ label, value, warn = false }) {
  return (
    <div className="text-center">
      <div className="text-sm uppercase tracking-[0.3em] text-(--on-fill)/60">{label}</div>
      <div className={`text-4xl leading-tight tabular-nums ${warn ? 'text-red-400' : ''}`}>{value}</div>
    </div>
  )
}
