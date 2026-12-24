import { useState } from 'react'
import { getEffectiveType } from '../../lib/coconutCardFilters'
import { generateCoconutDecklistText, parseCoconutDecklist, importOutcome } from '../../lib/coconutDecklistText'
import { Button } from '../ui/Button'
import { Modal } from './Modal'

const COPY_LABEL = { copied: '✓ Copied', error: 'Failed' }

// The deck as duels.ink-compatible text: copy it out, or paste a list and
// import it over this deck.
export function DecklistModal({ deck, coconutCard, cardsByFullName, onImport, onClose }) {
  const [text, setText] = useState(() => generateCoconutDecklistText(deck, coconutCard))
  const [copyStatus, setCopyStatus] = useState(null) // null | 'copied' | 'error'
  const [importResult, setImportResult] = useState(null) // null | { ok, message }

  function flashCopy(next) {
    setCopyStatus(next)
    setTimeout(() => setCopyStatus(null), 2000)
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      flashCopy('copied')
    } catch {
      flashCopy('error')
    }
  }

  function handleImport() {
    const result = parseCoconutDecklist(text, cardsByFullName, getEffectiveType)
    const outcome = importOutcome(result)
    if (outcome.ok) onImport(result)
    setImportResult(outcome)
  }

  return (
    <Modal
      title="Copy / Import Decklist"
      maxWidthClass="sm:max-w-lg"
      onClose={onClose}
      footerClassName="flex-wrap gap-2 justify-end"
      footer={<>
        <button
          onClick={handleCopy}
          className="px-3 py-1.5 text-xs font-medium rounded border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 transition-colors"
        >
          {COPY_LABEL[copyStatus] ?? 'Copy to Clipboard'}
        </button>
        <Button variant="primary" size="sm" onClick={handleImport}>
          Import
        </Button>
      </>}
    >
      <div className="overflow-y-auto p-4 space-y-3">
        <p className="text-xs text-gray-500">
          Copy this deck as text to share it, or paste a decklist below and click Import to load it into this deck.
        </p>
        <textarea
          value={text}
          onChange={e => { setText(e.target.value); setImportResult(null) }}
          rows={14}
          className="w-full border border-gray-300 rounded px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-gray-500"
          spellCheck={false}
        />
        {importResult && (
          <p className={`text-xs rounded px-3 py-2 border ${
            importResult.ok ? 'bg-green-50 text-green-800 border-green-200' : 'bg-red-50 text-red-700 border-red-200'
          }`}>
            {importResult.message}
          </p>
        )}
      </div>
    </Modal>
  )
}
