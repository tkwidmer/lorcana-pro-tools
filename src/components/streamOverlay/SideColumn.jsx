import { useState } from 'react'
import { InkIcon } from '../InkIcons'
import { MAX_GAME_WINS, WINNING_LORE, FEATURED_FADE_MS, nameSizeClass } from '../../lib/streamOverlay'
import { SIDE_WIDTH, CAM_HEIGHT } from '../../lib/streamView'
import { WinnerRibbon, BrandLockup } from './ViewChrome'

// Name size classes, big → small, with the character budget each fits in
// Oswald caps at the column's width; beyond the last it still truncates.
const COLUMN_NAME_SIZES = [['text-4xl', 13], ['text-3xl', 17], ['text-2xl', 22], ['text-xl', 27]]

// One player's opaque side column on the live frame: the cam cutout, name,
// record, inks, game-win pips, the featured card, the winner slot and the lore.
export function SideColumn({ player, side, isWinner, showLore, showCam, featured }) {
  return (
    <div
      className={`absolute top-0 bottom-0 flex flex-col ${side === 'left' ? 'left-0 border-r-4' : 'right-0 border-l-4'} border-(--accent)`}
      style={{ width: SIDE_WIDTH }}
    >
      {/* Transparent square cutout: place this player's camera behind it in OBS. The
          dark fill starts below it, so nothing paints over the cam. */}
      {showCam && <div className="w-full border-b-4 border-(--accent)" style={{ height: CAM_HEIGHT }} />}

      <div className="flex-1 min-h-0 w-full bg-(--fill) flex flex-col items-center">
      <div className="mt-6 px-4 w-full text-center">
        {/* Fixed-height line so a shrunken name doesn't move what's below it. */}
        <div className={`h-10 flex items-center justify-center uppercase tracking-wide leading-tight ${nameSizeClass(player.name, COLUMN_NAME_SIZES)}`}>
          <span className="truncate">{player.name || '\u00A0'}</span>
        </div>
        <div className="mt-1 text-2xl text-(--on-fill)/70 tracking-widest">{player.record || '\u00A0'}</div>
      </div>

      <div className="mt-5 flex gap-3">
        {player.inks.map(ink => <InkIcon key={ink} color={ink} size={56} />)}
      </div>

      <div className="mt-5 flex gap-3" aria-label={`${player.gameWins} game wins`}>
        {Array.from({ length: MAX_GAME_WINS }, (_, i) => (
          <svg key={i} viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
            <path
              d="M12 2l10 10-10 10L2 12z"
              className={i < player.gameWins ? 'fill-(--accent) stroke-(--accent)' : 'fill-transparent stroke-(--on-fill)/60'}
              strokeWidth="2"
            />
          </svg>
        ))}
      </div>

      {/* The featured card takes the free height between the pips and the
          winner slot, so the lore display decides its size: small beside the
          big lore number, larger with the lore track. */}
      {featured && <FeaturedCard key={featured.key} card={featured.card} fading={featured.phase === 'fading'} />}

      {/* Fixed-height slot just above the lore, so the lore block never moves
          and both columns stay aligned whether or not there's a winner. */}
      <div className="mt-auto h-10 flex items-center justify-center">
        {isWinner && <WinnerRibbon />}
      </div>

      {showLore && (
        <div className="mt-2 text-center">
          <div className="text-base uppercase tracking-[0.3em] text-(--on-fill)/60">Lore</div>
          <div className={`text-[9rem] leading-none text-(--accent) tabular-nums ${player.lore >= WINNING_LORE ? 'animate-pulse' : ''}`}>{player.lore}</div>
        </div>
      )}

      {/* Brand lockup, bottom-right like the reference streams. */}
      <div className="mt-6 mb-5 h-8 flex items-center justify-center gap-2">
        {side === 'right' && <BrandLockup />}
      </div>
      </div>
    </div>
  )
}

// Fades in once the full-size image has loaded (so it never paints half
// loaded on stream) and out over its last FEATURED_FADE_MS.
function FeaturedCard({ card, fading }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="flex-1 min-h-0 w-full flex items-center justify-center px-5 pt-5">
      <img
        src={card.images.full} alt={card.fullName} onLoad={() => setLoaded(true)}
        className={`max-w-full max-h-full rounded-xl border-[3px] border-(--accent) transition-opacity ${loaded && !fading ? 'opacity-100' : 'opacity-0'}`}
        style={{ transitionDuration: `${FEATURED_FADE_MS}ms` }}
      />
    </div>
  )
}
