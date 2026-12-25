import { InsightTile } from './InsightTile'

// One kind of effect: its cards, each with what it does on the right.
function EffectList({ title, cards, tagClass, tag, children }) {
  if (cards.length === 0) return null
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1.5">{title}</div>
      <div className="space-y-1">
        {cards.map(c => (
          <div key={c.name} className="flex items-center justify-between text-xs">
            <span className="text-gray-700 truncate">
              <span className="text-gray-400 tabular-nums">{c.copies}×</span> {c.name}
            </span>
            <span className={`text-xs ${tagClass} shrink-0 ml-2`}>{tag(c)}</span>
          </div>
        ))}
      </div>
      {children}
    </div>
  )
}

// The deck's card draw, scry, discard recovery and ramp (buildDrawEffects in cardAnalysis.js).
export function DrawEffectsTile({ drawEffects }) {
  const { drawCards, rampCards, discardRecoveryCards, scryCards, totalDrawCopies, totalRampCopies, totalDiscardCopies, totalScryCopies, drawPotential, hasVariableDraw } = drawEffects
  const summaryParts = [
    totalDrawCopies > 0 && `${totalDrawCopies} draw`,
    totalScryCopies > 0 && `${totalScryCopies} scry`,
    totalDiscardCopies > 0 && `${totalDiscardCopies} recovery`,
    totalRampCopies > 0 && `${totalRampCopies} ramp`,
  ].filter(Boolean)
  return (
    <InsightTile title="Draw Effects" note={summaryParts.join(' · ')}>
      <div className="space-y-3">
        <EffectList
          title="Draw"
          cards={drawCards}
          tagClass="text-blue-500"
          tag={c => (c.variable ? 'variable' : `+${c.drawCount} card${c.drawCount !== 1 ? 's' : ''}`)}
        >
          {drawPotential > 0 && (
            <p className="text-xs text-gray-400 mt-1.5">
              {hasVariableDraw ? 'At least ' : 'Up to '}
              <span className="font-semibold text-gray-600">{drawPotential}</span> extra cards if all copies played
              {hasVariableDraw && ' (plus variable draws)'}
            </p>
          )}
        </EffectList>
        <EffectList
          title="Scry / Tutor"
          cards={scryCards}
          tagClass="text-indigo-500"
          tag={c => (c.lookCount != null ? `look ${c.lookCount}` : 'look')}
        />
        <EffectList title="Discard Recovery" cards={discardRecoveryCards} tagClass="text-violet-500" tag={() => 'from discard'} />
        <EffectList title="Ramp" cards={rampCards} tagClass="text-green-600" tag={() => '+ink'} />

        {drawCards.length === 0 && scryCards.length === 0 && discardRecoveryCards.length === 0 && (
          <p className="text-xs text-gray-400 italic">No draw effects detected.</p>
        )}
      </div>
    </InsightTile>
  )
}
