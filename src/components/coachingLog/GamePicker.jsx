import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { flagKey } from '../../lib/reviewFlags'
import { loadFlags } from '../../lib/reviewFlagsStore'
import { canAttach, gameFromFlag } from '../../lib/coachingLog'
import { Button } from '../ui/Button'
import { InkIcons } from '../InkIcons'

// One attached or attachable game: result, opponent and the flag's note.
function GameLine({ game }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
        {game.opp_name ? (
          <>
            <span className={game.result === 'win' ? 'text-green-700' : 'text-red-700'}>{game.result}</span>
            <span>vs {game.opp_name}</span>
            <InkIcons colors={game.opp_colors} size={16} />
          </>
        ) : (
          <span>{game.kind === 'game' ? 'Game' : 'Replay'}</span>
        )}
        <span className="text-xs font-normal text-gray-500">Flagged {new Date(game.created_at).toLocaleDateString()}</span>
      </div>
      {game.note && <p className="text-sm text-gray-600 truncate">{game.note}</p>}
    </div>
  )
}

const ROWS = 'divide-y divide-gray-200 border border-gray-200 rounded bg-white'
const ROW = 'flex items-center gap-3 px-3 py-2'

// The session form's Games reviewed: the games attached to the session and,
// once opened, the Review Queue's other games to add. Adding copies the flag
// onto the session (coachingLog.js gameFromFlag).
export function GamePicker({ games, onChange }) {
  const [flags, setFlags] = useState(null) // null until the picker is opened
  const [open, setOpen] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open) return
    loadFlags().then(setFlags).catch(err => setError(err.message))
  }, [open])

  const attached = new Set(games.map(flagKey))
  const others = (flags ?? []).filter(f => !attached.has(flagKey(f))).sort((a, b) => b.created_at.localeCompare(a.created_at))

  return (
    <div className="space-y-2">
      {games.length > 0 && (
        <ul className={ROWS}>
          {games.map(g => (
            <li key={flagKey(g)} className={ROW}>
              <GameLine game={g} />
              <Button size="sm" variant="danger" onClick={() => onChange(games.filter(x => flagKey(x) !== flagKey(g)))}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {!open && <Button size="sm" onClick={() => setOpen(true)}>Add games from Review Queue</Button>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {open && flags && others.length === 0 && (
        <p className="text-sm text-gray-600">
          {flags.length === 0 ? 'Your Review Queue is empty.' : 'Every game in your Review Queue is on this session.'} Flag games with the <Link to="/extension" className="underline">InkbornForge extension</Link>.
        </p>
      )}
      {open && others.length > 0 && (
        <ul className={ROWS} aria-label="Games in your Review Queue">
          {others.map(f => (
            <li key={flagKey(f)} className={`${ROW} ${canAttach(f) ? '' : 'opacity-60'}`}>
              <GameLine game={f} />
              {canAttach(f)
                ? <Button size="sm" onClick={() => onChange([...games, gameFromFlag(f)])}>Add</Button>
                : <span className="text-xs text-gray-500">No replay yet. Open the <Link to="/review" className="underline">Review Queue</Link> to find it.</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
