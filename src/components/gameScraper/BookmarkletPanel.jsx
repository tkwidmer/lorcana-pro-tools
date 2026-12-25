import { useState } from 'react'
import { makeBookmarkletCode, makeGenericBookmarkletCode } from '../../lib/scraperBookmarklet'

function CopyableCode({ code, copied, onCopy, buttonClassName }) {
  return (
    <div className="flex items-start gap-2">
      <code className="flex-1 block text-xs bg-gray-100 border border-gray-200 rounded p-2 font-mono break-all select-all">
        {code}
      </code>
      <button
        onClick={onCopy}
        className={`flex-shrink-0 text-xs ${buttonClassName} px-3 py-1.5 rounded font-medium transition-colors`}
      >
        {copied ? 'Copied!' : 'Copy'}
      </button>
    </div>
  )
}

// The Game Scraper's fallback for browsers without the extension: the generic bookmarklet and,
// on request, one pre-filled with the selected game's uuid.
export function BookmarkletPanel({ uuid }) {
  const [copied, setCopied] = useState(false)
  const [genericCopied, setGenericCopied] = useState(false)
  const [showSpecific, setShowSpecific] = useState(false)
  const [newTab, setNewTab] = useState(true)
  const origin = window.location.origin
  const specificCode = makeBookmarkletCode(uuid, origin)
  const genericCode = makeGenericBookmarkletCode(origin, newTab)

  const copy = (code, setType) => {
    navigator.clipboard.writeText(code).then(() => {
      setType(true)
      setTimeout(() => setType(false), 2000)
    })
  }

  return (
    <details className="mt-2">
      <summary className="text-xs font-medium text-red-700 cursor-pointer select-none">Bookmarklet (run on the duels.ink page)</summary>
      <div className="mt-2 space-y-3">
        <p className="text-xs text-gray-600">
          <strong>One-time setup:</strong> Copy the code below and save it as a bookmark (right-click bookmarks bar → Add page, then paste as the URL).<br /><br />
          <strong>Each game:</strong><br />
          1. Go to any duels.ink page (home, profile, lobby: anywhere <em>except</em> the spectate page).<br />
          2. Click the bookmark. You'll see <code>[Lorcana] Ready!</code> in the browser console.<br />
          3. Navigate to the spectate URL.<br />
          4. The tool opens automatically in a new tab as soon as the game data arrives.
        </p>

        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-semibold text-gray-700">Generic Bookmarklet (works for any game)</div>
            <label className="flex items-center gap-1.5 text-xs text-gray-500 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newTab}
                onChange={e => setNewTab(e.target.checked)}
                className="rounded"
              />
              Open in new tab
              <span className="text-gray-400">(uncheck for mobile)</span>
            </label>
          </div>
          <CopyableCode code={genericCode} copied={genericCopied} onCopy={() => copy(genericCode, setGenericCopied)} buttonClassName="bg-green-200 hover:bg-green-300 text-green-700" />
        </div>

        <button
          onClick={() => setShowSpecific(!showSpecific)}
          className="text-xs text-gray-500 hover:text-gray-700 underline"
        >
          {showSpecific ? 'Hide' : 'Show'} game-specific bookmarklet
        </button>

        {showSpecific && uuid && (
          <div>
            <div className="text-xs font-semibold text-gray-700 mb-1">Game-Specific Bookmarklet</div>
            <p className="text-xs text-gray-500 mb-2">Pre-filled with this game's UUID. Need a new one for each game.</p>
            <CopyableCode code={specificCode} copied={copied} onCopy={() => copy(specificCode, setCopied)} buttonClassName="bg-gray-200 hover:bg-gray-300 text-gray-700" />
          </div>
        )}
      </div>
    </details>
  )
}
