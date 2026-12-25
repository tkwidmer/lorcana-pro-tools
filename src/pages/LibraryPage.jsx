import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getAllGames, deleteGame, clearAllGames } from '../lib/scoutedGames'
import { getAllGamelogs } from '../lib/gamelogHistory'
import { PageHeader } from '../components/ui/PageHeader'
import { Tabs, Tab } from '../components/ui/Tabs'
import { HistoryTab } from '../components/library/HistoryTab'
import { ImportPanel } from '../components/library/ImportPanel'
import { PlayersTab } from '../components/library/PlayersTab'

export function LibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [records, setRecords] = useState([])
  const [gamelogs, setGamelogs] = useState([])
  const [loading, setLoading] = useState(true)
  const activeTab = searchParams.get('tab') ?? 'history'

  const setTab = (tab) => setSearchParams({ tab }, { replace: true })

  const reload = () => {
    setLoading(true)
    Promise.all([getAllGames(), getAllGamelogs()]).then(([rs, logs]) => {
      setRecords(rs)
      setGamelogs(logs)
      setLoading(false)
    })
  }

  useEffect(() => { reload() }, []) // eslint-disable-line react-hooks/set-state-in-effect

  const handleDelete = (uuid, e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm('Delete this game from history?')) return
    deleteGame(uuid).then(reload)
  }

  const handleClearAll = () => {
    if (!confirm(`Delete all ${records.length} saved games? This cannot be undone.`)) return
    clearAllGames().then(reload)
  }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Scouting Library"
        description="Your saved games, player stats, and imported snapshots."
      />

      <ImportPanel />

      <Tabs className="mb-6">
        {['history', 'players'].map(tab => (
          <Tab key={tab} active={activeTab === tab} onClick={() => setTab(tab)}>
            {tab === 'history' ? `History${records.length ? ` (${records.length})` : ''}` : 'Players'}
          </Tab>
        ))}
      </Tabs>

      {loading ? (
        <div className="text-center py-12 text-gray-400 text-sm">Loading…</div>
      ) : activeTab === 'history' ? (
        <HistoryTab records={records} onDelete={handleDelete} onClearAll={handleClearAll} />
      ) : (
        <PlayersTab records={records} gamelogs={gamelogs} />
      )}
    </div>
  )
}
