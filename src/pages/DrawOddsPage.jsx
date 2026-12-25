import { useState, useMemo, useRef, useEffect } from 'react'
import { useCards } from '../hooks/useCards'
import { useToolUsed } from '../hooks/useToolUsed'
import { parseDeckList } from '../lib/parseDeckList'
import { buildKeywordAnalysis, buildDrawEffects, buildMulliganAdvice, buildCardIndex } from '../lib/cardAnalysis'
import {
  buildCardLookups, parseLegalityEntries, legalityResults, buildBrickability, buildCurveProbability,
  buildInkCurve, buildColorBalance, buildLoreDensity, buildQuestDeck, shiftLineNames,
} from '../lib/deckInsights'
import { loadSetting, saveSetting, loadDeckText, saveDeckText, nextId, encodeShareState, importShareLink } from '../lib/deckInsightsStore'
import { questPressureSim } from '../lib/questPressureSim'
import { simulateTargetedOdds } from '../lib/targetedOdds'
import { PageHeader } from '../components/ui/PageHeader'
import { CollapsibleSection } from '../components/deckInsights/CollapsibleSection'
import { DeckListInput } from '../components/deckInsights/DeckListInput'
import { LegalityPanel } from '../components/deckInsights/LegalityPanel'
import { InkCurveTile, CurveProbabilityTile, BrickabilityTile } from '../components/deckInsights/CurveTiles'
import { LoreDensityTile, QuestPressureTile, WinTurnTile } from '../components/deckInsights/LoreTiles'
import { ColorBalanceTile } from '../components/deckInsights/ColorBalanceTile'
import { DrawEffectsTile } from '../components/deckInsights/DrawEffectsTile'
import { KeywordAnalysisTile } from '../components/deckInsights/KeywordAnalysisTile'
import { MulliganAdvisor } from '../components/deckInsights/MulliganAdvisor'
import { SettingsPanel } from '../components/deckInsights/SettingsPanel'
import { ScrySources } from '../components/deckInsights/ScrySources'
import { CardGroup } from '../components/deckInsights/CardGroup'
import { JointProbability } from '../components/deckInsights/JointProbability'
import { Methodology } from '../components/deckInsights/Methodology'

const SAMPLE = `4 John Silver - Alien Pirate
2 Mother Knows Best
4 Develop Your Brain
4 Donald Duck - Perfect Gentleman
2 Improvise
4 Prince Phillip - Vanquisher of Foes
4 Clarabelle - Light on Her Hooves
4 Clarabelle - Clumsy Guest
4 You're Welcome
4 Tipo - Growing Son
4 Vision of the Future
4 Prince Phillip - Royal Explorer
1 Bend To My Will
4 Sail The Azurite Sea
3 Basil - Undercover Detective
4 Malicious, Mean, and Scary
4 Cinderella - Dream Come True`

// A saved list of items with ids (card groups, scry sources). `add` takes a function from
// the new id to the item; ids are never reused within a visit.
function useSavedList(name) {
  const [items, setItems] = useState(() => loadSetting(name, []))
  const nextItemId = useRef(nextId(items))
  function save(updater) {
    setItems(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveSetting(name, next)
      return next
    })
  }
  return {
    items,
    add: makeItem => { const id = nextItemId.current++; save(list => [...list, makeItem(id)]) },
    update: (id, patch) => save(list => list.map(item => (item.id === id ? { ...item, ...patch } : item))),
    remove: id => save(list => list.filter(item => item.id !== id)),
    clear: () => save([]),
  }
}

export function DeckInsightsPage() {
  // A share link's state has to land in storage before the state initializers below read it.
  useState(importShareLink)

  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState({ legality: true, insights: true, mulligan: true, targetedOdds: true, methodology: false })
  const toggle = section => () => setOpen(o => ({ ...o, [section]: !o[section] }))
  const [settings, setSettings] = useState(() => ({
    deckSize: loadSetting('deckSize', 60),
    goingFirst: loadSetting('goingFirst', true),
    maxMulligan: loadSetting('maxMulligan', 7),
    additionalDraws: loadSetting('additionalDraws', 0),
  }))
  const { deckSize, goingFirst, maxMulligan, additionalDraws } = settings
  const [deckText, setDeckTextState] = useState(loadDeckText)
  const [debouncedDeckText, setDebouncedDeckText] = useState(deckText)
  useEffect(() => {
    const id = setTimeout(() => setDebouncedDeckText(deckText), 400)
    return () => clearTimeout(id)
  }, [deckText])
  const groups = useSavedList('groups')
  const scrySources = useSavedList('scrySources')

  function changeSetting(name, value) {
    setSettings(s => ({ ...s, [name]: value }))
    saveSetting(name, value)
  }
  function setDeckText(text) { setDeckTextState(text); saveDeckText(text) }
  function resetDeck() {
    setDeckText('')
    groups.clear()
  }
  function copyShareLink() {
    const hash = encodeShareState({ deckText, ...settings, groups: groups.items, scrySources: scrySources.items })
    const url = `${window.location.origin}${window.location.pathname}#d=${hash}`
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  const { cards: allApiCards } = useCards()
  const lookups = useMemo(() => buildCardLookups(allApiCards), [allApiCards])
  const { costMap, inkwellMap, roleMap, colorMap } = lookups
  const cardIndex = useMemo(() => buildCardIndex(allApiCards), [allApiCards])

  const legality = useMemo(
    () => legalityResults(parseLegalityEntries(debouncedDeckText), cardIndex),
    [debouncedDeckText, cardIndex],
  )
  const cards = useMemo(() => parseDeckList(debouncedDeckText), [debouncedDeckText])
  const totalCards = useMemo(() => cards.reduce((s, c) => s + c.count, 0), [cards])
  useToolUsed('/deck-insights', 'deck_loaded', cards.length > 0)

  const brickability = useMemo(
    () => buildBrickability(cards, lookups, deckSize, maxMulligan),
    [cards, lookups, deckSize, maxMulligan],
  )
  const inkCurve = useMemo(() => buildInkCurve(cards, costMap, inkwellMap), [cards, costMap, inkwellMap])
  const colorBalance = useMemo(() => buildColorBalance(cards, colorMap, inkwellMap), [cards, colorMap, inkwellMap])
  const loreDensity = useMemo(() => buildLoreDensity(cards, cardIndex), [cards, cardIndex])
  const curveProbability = useMemo(
    () => buildCurveProbability(cards, costMap, { deckSize, maxMulligan, goingFirst, additionalDraws }),
    [cards, costMap, deckSize, maxMulligan, goingFirst, additionalDraws],
  )
  const questDeck = useMemo(() => buildQuestDeck(cards, cardIndex), [cards, cardIndex])
  const questPressure = useMemo(
    () => (questDeck.length === 0 ? null : questPressureSim(questDeck, goingFirst, additionalDraws)),
    [questDeck, goingFirst, additionalDraws],
  )
  const keywordAnalysis = useMemo(() => buildKeywordAnalysis(cards, allApiCards), [cards, allApiCards])
  const drawEffects = useMemo(() => buildDrawEffects(cards, allApiCards), [cards, allApiCards])
  const mulliganAdvice = useMemo(() => {
    if (cards.length === 0) return null
    const medianCost = brickability?.medianCost ?? 3
    return buildMulliganAdvice(cards, costMap, inkwellMap, roleMap, medianCost, deckSize, shiftLineNames(keywordAnalysis))
  }, [cards, costMap, inkwellMap, roleMap, brickability, deckSize, keywordAnalysis])

  // Recomputes only when deck, groups, scry sources, or draw settings change.
  const targetedOdds = useMemo(
    () => simulateTargetedOdds({ deckSize, cards, groups: groups.items, scrySources: scrySources.items, maxMulligan, goingFirst, additionalDraws }),
    [deckSize, cards, groups.items, scrySources.items, maxMulligan, goingFirst, additionalDraws],
  )

  const deckSizeWarning = totalCards > 0 && totalCards !== deckSize
    ? `Deck list has ${totalCards} cards (expected ${deckSize})`
    : null
  const hasScry = scrySources.items.length > 0

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Deck Insights"
        description="Paste a deck list to analyse your curve, consistency, lore pressure, keyword synergies, mulligan strategy, and draw odds."
      />

      <DeckListInput
        deckText={deckText}
        totalCards={totalCards}
        uniqueCards={cards.length}
        warning={deckSizeWarning}
        copied={copied}
        onChange={setDeckText}
        onCopyLink={copyShareLink}
        onLoadSample={() => setDeckText(SAMPLE)}
        onReset={resetDeck}
      />

      {legality.length > 0 && (
        <CollapsibleSection title="Format Legality" open={open.legality} onToggle={toggle('legality')}>
          <LegalityPanel results={legality} />
        </CollapsibleSection>
      )}

      {(inkCurve || curveProbability || brickability || questPressure) && (
        <CollapsibleSection title="Deck Insights" open={open.insights} onToggle={toggle('insights')}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
            {inkCurve && <InkCurveTile curve={inkCurve} />}
            {curveProbability && <CurveProbabilityTile curveProbability={curveProbability} maxMulligan={maxMulligan} hasScry={hasScry} />}
            {brickability && <BrickabilityTile brickability={brickability} />}
            {loreDensity && <LoreDensityTile loreDensity={loreDensity} />}
            {colorBalance && colorBalance.entries.length > 0 && <ColorBalanceTile colorBalance={colorBalance} />}
            {questPressure && <QuestPressureTile questPressure={questPressure} hasScry={hasScry} />}
            {questPressure && <WinTurnTile questPressure={questPressure} />}
            {drawEffects && <DrawEffectsTile drawEffects={drawEffects} />}
            {keywordAnalysis && keywordAnalysis.density.length > 0 && <KeywordAnalysisTile keywordAnalysis={keywordAnalysis} />}
          </div>
        </CollapsibleSection>
      )}

      {mulliganAdvice && (
        <CollapsibleSection title="Mulligan Advisor" open={open.mulligan} onToggle={toggle('mulligan')}>
          <MulliganAdvisor advice={mulliganAdvice} />
        </CollapsibleSection>
      )}

      <SettingsPanel {...settings} onChange={changeSetting} />

      <ScrySources
        sources={scrySources.items}
        cards={cards}
        costMap={costMap}
        onAdd={() => scrySources.add(id => ({ id, name: '', lookAt: 2, keep: 1, cost: 1, mulliganMode: 'default' }))}
        onUpdate={scrySources.update}
        onRemove={scrySources.remove}
      />

      {cards.length > 0 && (
        <CollapsibleSection title="Targeted Card Odds" open={open.targetedOdds} onToggle={toggle('targetedOdds')}>
          <div className="mt-3">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">Card Groups</h2>
                <p className="text-xs text-gray-400 mt-0.5">Combine cards to see odds of drawing any one of them.</p>
              </div>
              <button
                onClick={() => groups.add(id => ({ id, name: `Group ${id}`, cardNames: [], keepInMulligan: false, targetTurn: null, need: 1 }))}
                className="text-sm border border-gray-200 rounded px-3 py-1.5 hover:border-gray-900 transition-colors text-gray-700"
              >
                + New Group
              </button>
            </div>

            {groups.items.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-6 border border-dashed border-gray-200 rounded-lg">
                No groups yet. Click "New Group" to combine cards like all your T2 ramp pieces.
              </p>
            )}

            <div className="space-y-3">
              {groups.items.map(group => (
                <CardGroup
                  key={group.id}
                  group={group}
                  cards={cards}
                  results={targetedOdds}
                  settings={settings}
                  onUpdate={patch => groups.update(group.id, patch)}
                  onRemove={() => groups.remove(group.id)}
                />
              ))}
            </div>

            {groups.items.length >= 2 && (
              <JointProbability groups={groups.items} cards={cards} results={targetedOdds} settings={settings} />
            )}
          </div>
        </CollapsibleSection>
      )}

      <CollapsibleSection title="Methodology" open={open.methodology} onToggle={toggle('methodology')} className="mb-4 mt-6">
        <Methodology />
      </CollapsibleSection>

    </div>
  )
}
