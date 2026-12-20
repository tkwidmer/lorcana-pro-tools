import { useCallback, useEffect, useState } from 'react'
import { Card } from './ui/Card'
import { Button } from './ui/Button'
import { Input } from './ui/Field'
import { useAuth } from '../hooks/useAuth'
import { loadScoutingTeam, createScoutingTeam, leaveScoutingTeam, resetScoutingInvite } from '../lib/scoutedInksStore'

// Settings: the signed-in user's scouting team (Tournament Lookup's ink
// scouting). Members see each other's scouted inks; one invite link per team,
// which any member can reset; a member removes only themselves.
export function ScoutingTeamCard() {
  const { user } = useAuth()
  const [team, setTeam] = useState(undefined) // undefined: loading; null: none
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)
  const fail = (err) => setError(err.message)
  const reload = useCallback(() => loadScoutingTeam().then(setTeam).catch(fail), [])
  useEffect(() => { if (user) reload() }, [user, reload])
  const run = (action) => () => action().then(() => { setCopied(false); return reload() }).catch(fail)
  const url = team && `${window.location.origin}/scouting/join/${team.token}`

  return (
    <Card className="p-6" title="Scouting team" description="On Tournament Lookup you can record a player's inks when Play Hub shows none. Everyone in your scouting team sees the inks each of you scouts.">
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {!user ? <p className="text-sm text-gray-500">Log in to start or join a scouting team.</p>
        : team === undefined ? <p className="text-sm text-gray-500">Loading…</p>
          : team === null ? <Button variant="primary" onClick={run(createScoutingTeam)}>Start a scouting team</Button>
            : (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-gray-400 mb-1">Members</p>
                  <ul className="text-sm text-gray-900">
                    {team.members.map((m) => <li key={m.id}>{m.name}{m.id === user.id && <span className="text-gray-400"> (you)</span>}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="text-xs text-gray-400 mb-1">Invite link: anyone signed in who opens it can join</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input readOnly value={url} onFocus={(e) => e.target.select()} className="flex-1 min-w-48" />
                    <Button variant="primary" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy link'}</Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={run(resetScoutingInvite)}>Reset link</Button>
                  <Button variant="danger" onClick={run(leaveScoutingTeam)}>Leave team</Button>
                </div>
              </div>
            )}
    </Card>
  )
}
