import { VALID_INKS } from '../../lib/inkColors'
import { BUCKET_ORDER, buildBuckets, matchDeckList } from '../../lib/decklistShared'
import { MAX_GAME_WINS, deckInks, featuredPhase } from '../../lib/streamOverlay'
import { decklistStatus, slotTogglePatch } from '../../lib/streamPanel'
import { InkIcon } from '../InkIcons'
import { Card } from '../ui/Card'
import { Input, Textarea } from '../ui/Field'
import { Labeled, Kbd, Counter, ShowOnStreamButton } from './PanelFields'

// One side of the table in the panel: name, record, inks, decklist, featured
// card and the score. `write` takes a column patch; `adjust(field, delta)` is
// the atomic score tap.
export function PlayerEditor({ row, player, side, cardIndex, now, write, adjust }) {
  const setPlayer = (key, value) => write({ [`p${side}_${key}`]: value })
  return (
    <Card title={`Player ${side} (${side === 1 ? 'left' : 'right'})`} className="p-5 space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="Name">
          <Input value={player.name} onChange={e => setPlayer('name', e.target.value)} className="w-full" />
        </Labeled>
        <Labeled label="Record">
          <Input value={player.record} onChange={e => setPlayer('record', e.target.value)} className="w-full" placeholder="5-0-2" />
        </Labeled>
      </div>

      <Labeled label="Deck inks">
        <div className="flex gap-2">
          {VALID_INKS.map(ink => {
            const on = player.inks.includes(ink)
            return (
              <button
                key={ink} type="button" title={ink} aria-pressed={on}
                onClick={() => setPlayer('inks', on ? player.inks.filter(x => x !== ink) : [...player.inks, ink].slice(-2))}
                className={`rounded border-2 p-1 transition-opacity ${on ? 'border-forge opacity-100' : 'border-transparent opacity-35 hover:opacity-70'}`}
              >
                <InkIcon color={ink} size={32} />
              </button>
            )
          })}
        </div>
      </Labeled>

      <DecklistField
        text={player.decklist} cardIndex={cardIndex} shown={row.deck_shown === side}
        onChange={text => {
          const inks = deckInks(matchDeckList(text, cardIndex))
          write({ [`p${side}_decklist`]: text, ...(inks.length ? { [`p${side}_inks`]: inks } : {}) })
        }}
        onToggleShow={() => write(slotTogglePatch(row, 'deck_shown', side))}
      />

      {row.featured_cards !== 'off' && (
        <FeaturedPicker
          player={player} cardIndex={cardIndex}
          onStream={featuredPhase(row.featured_cards, player.featured, player.featuredAt, now) !== 'hidden'}
          onPick={name => write({ [`p${side}_featured`]: name, [`p${side}_featured_at`]: name ? new Date().toISOString() : null })}
        />
      )}

      <div className="grid grid-cols-2 gap-3">
        <Counter label="Lore" value={player.lore} onChange={d => adjust('lore', d)} />
        <Counter label={`Game wins (of ${MAX_GAME_WINS})`} value={player.gameWins} onChange={d => adjust('game_wins', d)} />
      </div>
    </Card>
  )
}

// A side's decklist: pasted "4 Card Name" lines, matched against the card
// database to report what matched and to set that side's inks on paste.
// "Show on stream" lays the deck over the gameplay cam on the live overlay.
function DecklistField({ text, cardIndex, shown, onChange, onToggleShow }) {
  const { hasCards, line } = decklistStatus(text, cardIndex)
  return (
    <Labeled label="Decklist (paste “4 Card Name” lines; sets the inks)">
      <Textarea value={text} onChange={e => onChange(e.target.value)} rows={4} className="w-full font-mono text-xs" placeholder={'4 Elsa - Spirit of Winter\n3 Let It Go\n…'} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-500">{line}</span>
        <ShowOnStreamButton shown={shown} disabled={!hasCards} onClick={onToggleShow} />
      </div>
    </Labeled>
  )
}

// A side's matched deck as small tiles, characters first then by cost.
// Clicking a tile puts that card on stream in the player's side column, or
// shows it again after it faded; clicking the card that's on stream takes it
// off. `onStream` says whether the featured card is showing right now.
function FeaturedPicker({ player, cardIndex, onStream, onPick }) {
  const buckets = buildBuckets(matchDeckList(player.decklist, cardIndex))
  const entries = BUCKET_ORDER.flatMap(type => buckets[type])
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Featured card</span>
        {entries.length > 0 && <span className="text-xs text-gray-500">Click to show beside {player.name || 'this player'} · click again to hide · <Kbd>X</Kbd> hides both</span>}
      </div>
      {entries.length === 0
        ? <p className="text-xs text-gray-500">Paste a decklist to feature its cards.</p>
        : (
          <div className="flex flex-wrap gap-1.5">
            {entries.map(({ key, name, card }) => {
              const showing = onStream && name === player.featured
              return (
                <button
                  key={key} type="button" title={name} aria-pressed={showing}
                  onClick={() => onPick(showing ? '' : name)}
                  className={`w-14 rounded border-[3px] ${showing ? 'border-forge' : 'border-transparent hover:border-gray-300'}`}
                >
                  <img src={card.images.thumbnail} alt={name} className="block w-full rounded-sm" loading="lazy" />
                </button>
              )
            })}
          </div>
        )}
    </div>
  )
}
