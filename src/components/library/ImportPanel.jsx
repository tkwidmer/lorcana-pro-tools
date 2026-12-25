import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { parseSnapshot } from '../../lib/gameSnapshot'
import { saveGame } from '../../lib/scoutedGames'
import { GameView } from '../GameView'
import { Button } from '../ui/Button'
import { Textarea } from '../ui/Field'

// Loads a shared game snapshot (a dropped or chosen .json file, or pasted
// JSON), previews it and saves it to the scouted games.
export function ImportPanel() {
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const fileRef = useRef(null)

  const loadText = (text) => {
    setError(null)
    setSaved(false)
    try { setSnapshot(parseSnapshot(text)) }
    catch (e) { setSnapshot(null); setError(e.message) }
  }

  const handleFile = (file) => {
    if (!file) return
    file.text().then(loadText).catch(e => setError(e.message))
  }

  const handlePaste = (e) => {
    const text = e.clipboardData.getData('text')
    if (text) { e.preventDefault(); loadText(text) }
  }

  const handleSave = () => {
    if (!snapshot) return
    const uuid = snapshot.uuid ?? `imported-${Date.now()}`
    saveGame(uuid, snapshot.game).then(() => setSaved(true))
  }

  return (
    <details className="mb-6 border border-gray-200 rounded-lg">
      <summary className="px-4 py-3 text-sm font-medium text-gray-700 cursor-pointer select-none hover:bg-gray-50 rounded-lg">
        Import a shared game snapshot
      </summary>
      <div className="px-4 pb-4 pt-2 border-t border-gray-100">
        {!snapshot ? (
          <div
            className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center hover:border-gray-500 transition-colors"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); handleFile(e.dataTransfer.files[0]) }}
          >
            <div className="text-sm text-gray-600 mb-3">
              Drop a <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">.json</code> snapshot here or paste JSON below.
            </div>
            <Button variant="primary" onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
            <input ref={fileRef} type="file" accept=".json,application/json"
              onChange={(e) => handleFile(e.target.files[0])} className="hidden" />
            <Textarea
              placeholder="Or paste JSON here…"
              onPaste={handlePaste}
              onChange={(e) => e.target.value && loadText(e.target.value)}
              className="block mt-4 w-full h-24 text-xs font-mono"
            />
            {error && (
              <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded p-3">{error}</div>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-4 text-sm">
              <span className="text-gray-500">Imported snapshot</span>
              {snapshot.exportedAt && (
                <span className="text-gray-400 text-xs">exported {new Date(snapshot.exportedAt).toLocaleString()}</span>
              )}
              <button onClick={() => { setSnapshot(null); setSaved(false) }}
                className="text-xs text-gray-500 hover:text-gray-900 underline ml-auto">
                Load different file
              </button>
              <Button variant="primary" size="sm" onClick={handleSave} disabled={saved}>
                {saved ? 'Saved' : 'Save to history'}
              </Button>
              {saved && snapshot.uuid && (
                <Link to={`/scouting/game/${snapshot.uuid}`} className="text-xs text-forge-ink font-medium hover:underline">
                  View →
                </Link>
              )}
            </div>
            <GameView game={snapshot.game}
              lastUpdated={snapshot.exportedAt ? new Date(snapshot.exportedAt) : null}
              uuid={snapshot.uuid} />
          </>
        )}
      </div>
    </details>
  )
}
