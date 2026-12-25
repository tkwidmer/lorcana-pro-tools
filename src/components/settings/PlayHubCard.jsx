import { useEffect, useState } from 'react'
import { useRphLink } from '../../hooks/useRphLink'
import { searchTournamentPlayers } from '../../lib/tournamentHistoryApi'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Field'

// Link the Play Hub player you are: search the Tournament History archive by
// name and pick yourself. Unverified: it only decides whose standing the
// tournament pages put first.
export function PlayHubCard() {
  const { signedIn, link, save, clear } = useRphLink()
  const [name, setName] = useState('')
  const [found, setFound] = useState([])
  const [error, setError] = useState(null)
  const fail = (err) => setError(err.message)
  const q = name.trim()

  useEffect(() => {
    if (q.length < 3) return
    const t = setTimeout(() => searchTournamentPlayers(q).then((r) => setFound(r.players)).catch(fail), 300)
    return () => clearTimeout(t)
  }, [q])

  return (
    <Card className="p-6" title="Play Hub account" description="Link the player you are on Ravensburger Play Hub. Tournament Lookup and the DLC Hub then put your standing, tiebreakers and cut outlook at the top of any event you are in.">
      {!signedIn ? (
        <p className="text-sm text-gray-500">Sign in to link your Play Hub player.</p>
      ) : link ? (
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm">
            <div className="font-medium text-gray-900">{link.name}</div>
            <div className="text-xs text-gray-500">Play Hub player #{link.playerId}</div>
          </div>
          <Button size="sm" onClick={() => clear().catch(fail)}>Unlink</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Input className="w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="Search your Play Hub name…" aria-label="Search your Play Hub name" />
          {q.length >= 3 && found.length > 0 && (
            <ul className="divide-y divide-gray-100 border border-gray-200 rounded max-h-72 overflow-y-auto">
              {found.map((p) => (
                <li key={p.playerId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span>
                    <span className="text-gray-900">{p.playerName}</span>
                    {p.lastSeenEventName && <span className="block text-xs text-gray-500">Last seen: {p.lastSeenEventName}</span>}
                  </span>
                  <Button size="sm" variant="primary" onClick={() => save(p.playerId, p.playerName).catch(fail)}>This is me</Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-gray-500">Searches players in the Tournament History archive (the majors).</p>
        </div>
      )}
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
    </Card>
  )
}
