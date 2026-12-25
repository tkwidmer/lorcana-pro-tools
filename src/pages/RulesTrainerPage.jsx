import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getDocuments, getDocument, getVersions, getPreviousVersionMeta, getChapters, loadVersion, loadVersionDiff } from '../lib/rules'
import {
  buildCards, shuffle, cardOptions, emptyProgress, dueCards, answer, nextRound, progressCounts,
} from '../lib/rules/trainer'
import { useToolUsed } from '../hooks/useToolUsed'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Select } from '../components/ui/Field'
import { Badge } from '../components/ui/Badge'
import { WordDiff } from './RulesChangesPage'

// One key: { '<doc slug>:<version>': progress } (see trainer.js for progress).
const STORAGE_KEY = 'lorcana_rules_trainer'

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}
  } catch {
    return {}
  }
}

// Only documents with an earlier version have changes to drill.
const DOCS = getDocuments().filter(doc => getVersions(doc.slug).length > 1)

function Option({ option, index, shown, onPick }) {
  const picked = shown?.picked === index
  let tone = 'border-gray-300 hover:border-gray-900'
  if (shown) tone = option.isCurrent ? 'border-green-600 bg-green-50' : picked ? 'border-red-500 bg-red-50' : 'border-gray-200 opacity-60'
  return (
    <button
      type="button"
      disabled={Boolean(shown)}
      onClick={() => onPick(index)}
      className={`flex flex-col w-full h-full text-left bg-white border-2 rounded-lg p-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900 ${tone}`}
    >
      <span className="flex items-center gap-2 mb-2">
        <span className="font-display text-sm uppercase tracking-wider text-gray-500">Wording {index + 1}</span>
        {shown && option.isCurrent && <Badge tone="neutral" className="bg-green-100 text-green-800">Current</Badge>}
        {shown && !option.isCurrent && <Badge tone="neutral">Old</Badge>}
        {picked && <span className="text-xs text-gray-500">Your pick</span>}
      </span>
      <span className="block text-sm text-gray-900 leading-relaxed whitespace-pre-line break-words">{option.text}</span>
    </button>
  )
}

// Keyed by document and update, so switching either starts from a fresh load.
function Drill({ doc, version, previous }) {
  const deckKey = `${doc.slug}:${version.version}`
  const [data, setData] = useState(null) // { cards, dropped, chapters }
  const [progress, setProgress] = useState(() => readStore()[deckKey] || emptyProgress())
  const [shown, setShown] = useState(null) // { id, picked }: the card just answered

  useEffect(() => {
    let cancelled = false
    Promise.all([loadVersionDiff(doc.slug, version.version), loadVersion(doc.slug, version.version)]).then(([diff, full]) => {
      if (cancelled) return
      const cards = buildCards(diff)
      setData({ cards, dropped: diff.changed.length - cards.length, chapters: getChapters(full) })
    })
    return () => {
      cancelled = true
    }
  }, [doc.slug, version.version])

  const save = next => {
    setProgress(next)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readStore(), [deckKey]: next }))
  }

  const cards = data?.cards || []
  // The round's order is fixed by the seed, so a reload resumes where it was.
  const order = shuffle(cards, `${deckKey}:${progress.round}`)
  const card = shown ? cards.find(c => c.id === shown.id) : dueCards(order, progress)[0]
  const options = card ? cardOptions(card, `${deckKey}:${progress.round}`) : []
  const counts = progressCounts(cards, progress)

  const pick = index => {
    if (!card || shown || !options[index]) return
    setShown({ id: card.id, picked: index })
    save(answer(progress, card.id, options[index].isCurrent))
  }

  // 1 and 2 pick a wording; Enter works on the focused Next button.
  useEffect(() => {
    const onKey = e => {
      if (e.target.closest('input, select, textarea') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === '1' || e.key === '2') pick(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  useToolUsed('/rules/trainer', 'card_answered', counts.answered > 0)

  if (!data) return <p className="text-gray-400 text-sm">Loading…</p>

  if (!cards.length) {
    return (
      <p className="text-sm text-gray-500">
        {version.label} changed no rule wording worth a card. Pick another update.
      </p>
    )
  }

  const chapter = card && data.chapters.find(c => card.id === c.id || card.id.startsWith(`${c.id}.`))
  const right = shown && options[shown.picked].isCurrent

  return (
    <div className="max-w-5xl">
      <p className="text-sm text-gray-500 mb-4">
        Round {progress.round + 1} · {counts.answered} of {counts.answered + dueCards(cards, progress).length} answered
        {' · '}{counts.learned} of {cards.length} cards learned
        {data.dropped > 0 && ` · ${data.dropped} trivial ${data.dropped === 1 ? 'change' : 'changes'} skipped`}
      </p>

      {card ? (
        <Card className="p-4 sm:p-6">
          <p className="font-mono text-sm text-gray-400 mb-1">{doc.name} · {card.id}</p>
          <h2 className="font-display text-xl uppercase tracking-wide text-gray-900 mb-4">
            Which wording is current in {version.label}?
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {options.map((option, i) => (
              <Option key={i} option={option} index={i} shown={shown} onPick={pick} />
            ))}
          </div>
          {!shown && <p className="hidden md:block text-xs text-gray-400 mt-3">Press 1 or 2 to answer.</p>}

          {shown && (
            <div className="mt-6" aria-live="polite">
              <p className={`font-display text-lg uppercase tracking-wide mb-2 ${right ? 'text-green-700' : 'text-red-700'}`}>
                {right ? 'Correct' : 'Not quite: this card comes back next round'}
              </p>
              <p className="text-xs text-gray-500 mb-2">
                What changed from {previous.label}: removed words are struck through, added words highlighted.
              </p>
              <p className="text-sm leading-relaxed whitespace-pre-line break-words border border-gray-200 rounded-lg p-4 mb-4">
                <WordDiff oldText={card.oldText} newText={card.newText} />
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Button key={card.id} variant="primary" autoFocus onClick={() => setShown(null)}>Next</Button>
                {chapter && (
                  <Link
                    to={`/rules/${doc.slug}/${chapter.slug}?v=${version.version}#rule-${card.id}`}
                    className="text-sm font-medium text-forge-ink hover:underline"
                  >
                    Read {card.id} in {doc.name} →
                  </Link>
                )}
              </div>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-4 sm:p-6" title={`Round ${progress.round + 1} complete`}>
          <p className="text-sm text-gray-700 mb-4">
            {counts.answered - counts.missed} of {counts.answered} right.{' '}
            {counts.missed > 0
              ? `The ${counts.missed} you missed come back next round; cards you know wait longer.`
              : 'Cards you know wait longer before they come back.'}
          </p>
          <Button variant="primary" autoFocus onClick={() => save(nextRound(cards, progress))}>Next round</Button>
        </Card>
      )}

      <div className="mt-6">
        <Button variant="quiet" size="sm" onClick={() => { setShown(null); save(emptyProgress()) }}>
          Reset progress for this update
        </Button>
      </div>
    </div>
  )
}

export function RulesTrainerPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const doc = DOCS.find(d => d.slug === searchParams.get('doc')) || getDocument('comprehensive-rules')
  const updates = getVersions(doc.slug).slice(0, -1) // the first release has nothing before it
  const version = updates.find(v => v.version === searchParams.get('v')) || updates[0]

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Rules Trainer"
        description="Drill what a rules update changed: pick the wording that is current, and the cards you miss come back sooner."
        actions={<Button to={`/rules/${doc.slug}/changes?v=${version.version}`} variant="quiet" size="sm">All changes</Button>}
      />

      <div className="flex flex-wrap gap-4 mb-6">
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
          Document
          <Select value={doc.slug} onChange={e => setSearchParams({ doc: e.target.value }, { replace: true })}>
            {DOCS.map(d => <option key={d.slug} value={d.slug}>{d.name}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wider text-gray-500">
          Update
          <Select value={version.version} onChange={e => setSearchParams({ doc: doc.slug, v: e.target.value }, { replace: true })}>
            {updates.map(v => <option key={v.version} value={v.version}>{v.label}</option>)}
          </Select>
        </label>
      </div>

      <Drill
        key={`${doc.slug}:${version.version}`}
        doc={doc}
        version={version}
        previous={getPreviousVersionMeta(doc.slug, version.version)}
      />
    </div>
  )
}
