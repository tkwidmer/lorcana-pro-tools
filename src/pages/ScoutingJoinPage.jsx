import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { loadScoutingInvite, loadScoutingTeam, joinScoutingTeam } from '../lib/scoutedInksStore'

// A scouting team's invite link (/scouting/join/:token): shows who is in the
// team and, signed in, joins it on confirmation. Joining leaves any other team.
export function ScoutingJoinPage() {
  const { token } = useParams()
  const { user, isLoading } = useAuth()
  const [invite, setInvite] = useState(undefined) // undefined: loading; null: unknown link
  const [mine, setMine] = useState(null)
  const [joined, setJoined] = useState(false)
  const [error, setError] = useState(null)
  const fail = (err) => setError(err.message)
  useEffect(() => { loadScoutingInvite(token).then(setInvite).catch(fail) }, [token])
  useEffect(() => { if (user) loadScoutingTeam().then(setMine).catch(fail) }, [user])

  const names = invite?.members.map((m) => m.name).join(', ')
  const already = joined || Boolean(user && invite?.members.some((m) => m.id === user.id))
  return (
    <div className="w-full px-6 py-8">
      <PageHeader title="Join a scouting team" description="Members of a scouting team see the inks each of them scouts on Tournament Lookup." />
      <div className="max-w-xl space-y-4 text-sm text-gray-700">
        {error && <p className="text-red-600">{error}</p>}
        {invite === undefined || isLoading ? <p className="text-gray-500">Loading…</p>
          : invite === null ? <p>This invite link no longer works. Ask a team member for the current one.</p>
            : already ? <p>You are in this scouting team with {names}. <Link to="/tournament-lookup" className="text-forge-ink hover:underline">Open Tournament Lookup →</Link></p>
              : !user ? <p>This team: {names}. <Link to="/login" className="text-forge-ink hover:underline">Log in</Link>, then open this link again to join.</p>
                : (
                  <>
                    <p>Join this scouting team? You and its members ({names}) will see the inks each of you scouts.</p>
                    {mine && <p className="text-amber-700">You will leave your current scouting team.</p>}
                    <Button variant="primary" onClick={() => joinScoutingTeam(token).then(() => loadScoutingInvite(token)).then((i) => { setInvite(i); setJoined(true) }).catch(fail)}>Join team</Button>
                  </>
                )}
      </div>
    </div>
  )
}
