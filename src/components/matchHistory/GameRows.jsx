import { useState } from 'react'
import { formatGameDate, isSealedGame, seriesSummary } from '../../lib/matchHistory'
import { ImportGamelogButton } from './ImportGamelogButton'
import { Inks } from './Inks'

// Phones: a game is a two-line card. Line 1 is result, opponent and score,
// line 2 the date, both decks' inks and the MMR change. Desktop keeps the table.
const ROW_PHONE = 'max-sm:[&>td]:p-0 max-sm:grid max-sm:grid-cols-[1rem_7rem_auto_auto_minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-x-1.5 max-sm:gap-y-1 max-sm:pr-2 max-sm:py-2'
const AT = {
  check: 'max-sm:col-start-1 max-sm:row-start-1',
  result: 'max-sm:col-start-2 max-sm:row-start-1',
  opponent: 'max-sm:col-start-3 max-sm:col-span-3 max-sm:row-start-1 max-sm:truncate',
  score: 'max-sm:col-start-6 max-sm:row-start-1',
  date: 'max-sm:col-start-2 max-sm:row-start-2 max-sm:text-xs',
  mine: 'max-sm:col-start-3 max-sm:row-start-2',
  theirs: 'max-sm:col-start-4 max-sm:row-start-2',
  mmr: 'max-sm:col-start-6 max-sm:row-start-2 max-sm:text-right',
}

export const CHECKBOX = 'rounded border-gray-300 text-gray-900 focus:ring-gray-400 cursor-pointer'
const BADGE = 'inline-block text-xs font-semibold px-2 py-0.5 rounded'
const WIN = 'bg-green-100 text-green-800'
const LOSS = 'bg-red-100 text-red-800'
const DASH = <span className="text-gray-400">—</span>

function ResultBadge({ result }) {
  if (!result) return DASH
  const lower = result.toLowerCase()
  if (lower === 'win') return <span className={`${BADGE} ${WIN}`}>Win</span>
  if (lower === 'loss') return <span className={`${BADGE} ${LOSS}`}>Loss</span>
  return <span className={`${BADGE} bg-gray-100 text-gray-600`}>Draw</span>
}

function MmrDelta({ delta }) {
  if (delta == null) return DASH
  if (delta > 0) return <span className="text-green-600 font-medium">+{delta}</span>
  if (delta < 0) return <span className="text-red-600 font-medium">{delta}</span>
  return <span className="text-gray-500">0</span>
}

function MatchSeriesBadge({ wins, losses }) {
  const matchWon = wins > losses
  return (
    <div className="flex items-center gap-1.5">
      <span className={`${BADGE} ${matchWon ? WIN : LOSS}`}>
        {matchWon ? 'Win' : 'Loss'}
      </span>
      <span className="text-xs text-gray-400">{wins}–{losses}</span>
    </div>
  )
}

// The "Your Colors" and "Opp Colors" cells, the same on a game and a series row.
function DeckCells({ game, sealed, deckName }) {
  return (
    <>
      <td className={`py-3 px-3 ${AT.mine}`}>
        {sealed ? <span className="text-gray-400 text-sm">Sealed</span> : (
          <div className="flex flex-col gap-0.5">
            <Inks colors={game?.your_deck_colors} />
            {deckName && <span className="text-xs text-gray-400 leading-tight max-w-[120px] truncate">{deckName}</span>}
          </div>
        )}
      </td>
      <td className={`py-3 px-3 ${AT.theirs}`}>
        {!sealed && game?.opp_deck_colors ? <Inks colors={game.opp_deck_colors} /> : DASH}
      </td>
    </>
  )
}

// One game. `indent` and `gameLabel` are for a game inside an expanded series.
export function GameRow({ game, selected, onToggle, indent = false, gameLabel = null, deckName = null }) {
  const id = game.game_id
  return (
    <tr
      className={`${ROW_PHONE} ${indent ? 'max-sm:pl-6' : 'max-sm:pl-2'} border-b border-gray-100 hover:bg-gray-50 transition-colors ${selected ? 'bg-forge-soft hover:bg-forge-soft' : ''} ${indent ? 'opacity-90' : ''}`}
      onClick={() => onToggle([id])}
    >
      <td className={`py-3 pr-1 ${indent ? 'pl-7' : 'pl-3'} ${AT.check}`} onClick={e => e.stopPropagation()}>
        <input type="checkbox" checked={selected} onChange={() => onToggle([id])} className={CHECKBOX} />
      </td>
      <td className={`py-3 px-3 text-sm text-gray-600 whitespace-nowrap ${AT.date}`}>
        {indent ? (
          <span className="text-xs text-gray-400">{formatGameDate(game.started_at)}</span>
        ) : formatGameDate(game.started_at)}
      </td>
      <td className="py-3 px-3 text-sm text-gray-700 hidden sm:table-cell max-w-[120px] truncate">
        {gameLabel ? <span className="text-xs text-gray-500 font-medium">{gameLabel}</span> : (game.queue_name ?? '—')}
      </td>
      <td className={`py-3 px-3 ${AT.result}`}>
        <ResultBadge result={game.result} />
      </td>
      <DeckCells game={game} sealed={isSealedGame(game)} deckName={deckName} />
      <td className={`py-3 px-3 text-sm text-gray-700 font-medium ${AT.opponent}`}>
        {indent ? DASH : (game.opp_display_name ?? '—')}
      </td>
      <td className={`py-3 px-3 text-sm text-gray-700 whitespace-nowrap ${AT.score}`}>
        {game.your_lore ?? '?'} – {game.opp_lore ?? '?'}
      </td>
      <td className={`py-3 px-3 text-sm text-center ${AT.mmr}`}>
        {indent ? DASH : <MmrDelta delta={game.mmr_delta} />}
      </td>
      <td className="py-3 px-3 hidden sm:table-cell" onClick={e => e.stopPropagation()}>
        <ImportGamelogButton game={game} />
      </td>
    </tr>
  )
}

// A Bo3 series as one row that expands to its games.
export function MatchGroup({ games, selected, onToggle, deckName = null }) {
  const [expanded, setExpanded] = useState(false)
  const { sorted, wins, losses, mmrDelta, gameIds } = seriesSummary(games)
  const first = games[0]
  const allSel = gameIds.every(id => selected.has(id))
  const someSel = gameIds.some(id => selected.has(id)) && !allSel

  return (
    <>
      <tr
        className={`${ROW_PHONE} max-sm:pl-2 border-b border-gray-200 bg-gray-50/70 hover:bg-gray-100 transition-colors cursor-pointer`}
        onClick={() => setExpanded(e => !e)}
      >
        <td className={`py-3 pl-3 pr-1 ${AT.check}`} onClick={e => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={allSel}
            ref={el => { if (el) el.indeterminate = someSel }}
            onChange={() => onToggle(gameIds)}
            className={CHECKBOX}
          />
        </td>
        <td className={`py-3 px-3 text-sm text-gray-600 whitespace-nowrap ${AT.date}`}>
          {formatGameDate(sorted[0]?.started_at)}
        </td>
        <td className="py-3 px-3 text-sm text-gray-700 hidden sm:table-cell max-w-[120px] truncate">
          <span className="flex items-center gap-1.5">
            <span className="truncate">{first?.queue_name ?? 'BO3'}</span>
            <svg className={`w-3 h-3 text-gray-400 flex-shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </span>
        </td>
        <td className={`py-3 px-3 ${AT.result}`}>
          <MatchSeriesBadge wins={wins} losses={losses} />
        </td>
        <DeckCells game={first} sealed={first?.queue_id?.toLowerCase().includes('sealed')} deckName={deckName} />
        <td className={`py-3 px-3 text-sm text-gray-700 font-medium ${AT.opponent}`}>
          {first?.opp_display_name ?? '—'}
        </td>
        <td className={`py-3 px-3 text-sm text-gray-500 whitespace-nowrap font-medium ${AT.score}`}>
          {wins}–{losses}
        </td>
        <td className={`py-3 px-3 text-sm text-center ${AT.mmr}`}>
          <MmrDelta delta={mmrDelta} />
        </td>
        <td className="py-3 px-3 hidden sm:table-cell" />
      </tr>
      {expanded && sorted.map((game, i) => (
        <GameRow
          key={game.game_id}
          game={game}
          selected={selected.has(game.game_id)}
          onToggle={onToggle}
          indent
          gameLabel={`Game ${game.match_game_number ?? i + 1}`}
          deckName={deckName}
        />
      ))}
    </>
  )
}
