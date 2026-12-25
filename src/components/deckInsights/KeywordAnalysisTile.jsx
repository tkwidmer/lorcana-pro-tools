import { InsightTile } from './InsightTile'

function ShiftRow({ shift }) {
  const { covered } = shift
  return (
    <div className="flex items-start gap-2 text-xs">
      <span className={`${covered ? 'text-green-500' : 'text-red-500'} mt-px shrink-0`}>{covered ? '✓' : '✗'}</span>
      <div>
        <span className="font-medium text-gray-800">{shift.name}</span>
        <span className="text-gray-400"> (Shift {shift.shiftCost})</span>
        {covered
          ? <span className="text-gray-500">: {shift.baseCopies} base cop{shift.baseCopies === 1 ? 'y' : 'ies'} in deck</span>
          : <span className="text-red-600">: no &ldquo;{shift.baseName}&rdquo; base in deck</span>}
      </div>
    </div>
  )
}

// Keyword counts, whether the deck's songs can be sung, and whether each Shift card has its
// base in the deck (buildKeywordAnalysis in cardAnalysis.js).
export function KeywordAnalysisTile({ keywordAnalysis }) {
  const { density, shifts, singers, songs, totalSongs, totalSingers, avgSingerLevel, unsingSongs, maxSingingPower } = keywordAnalysis
  const priciestSong = [...songs].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0))[0]
  return (
    <InsightTile
      title="Keyword Analysis"
      note={<>{density.length} keyword{density.length !== 1 ? 's' : ''} found</>}
      className="sm:col-span-2"
    >
      <div className="flex flex-wrap gap-1.5 mb-4">
        {density.map(({ keyword, count }) => (
          <span key={keyword} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 text-xs font-medium text-gray-700">
            {keyword}
            <span className="text-gray-400 tabular-nums">×{count}</span>
          </span>
        ))}
      </div>

      {totalSongs > 0 && (
        <div className={`rounded-md p-3 mb-3 text-xs ${unsingSongs.length > 0 ? 'bg-amber-50 border border-amber-200' : 'bg-gray-50 border border-gray-100'}`}>
          <div className="flex flex-wrap gap-x-6 gap-y-1 mb-1">
            <span><span className="font-semibold text-gray-700">{totalSongs}</span> song{totalSongs === 1 ? '' : 's'}</span>
            {totalSingers > 0 && <span><span className="font-semibold text-gray-700">{totalSingers}</span> Singer cop{totalSingers === 1 ? 'y' : 'ies'}{avgSingerLevel ? ` (avg Singer ${avgSingerLevel})` : ''}</span>}
            <span className="text-gray-500">max singing power: <span className="font-semibold text-gray-700">{maxSingingPower}⬡</span></span>
          </div>
          {unsingSongs.length > 0 && (
            <p className="text-amber-700 mt-1">
              {unsingSongs.map(s => `${s.name} (${s.cost}⬡)`).join(', ')} can&apos;t be sung: no character with cost or Singer level ≥ {Math.min(...unsingSongs.map(s => s.cost))}.
            </p>
          )}
          {unsingSongs.length === 0 && totalSingers > 0 && singers.length > 0 && (
            <p className="text-gray-500">
              Highest Singer: {singers[0].name} (Singer {singers[0].singerLevel})
              {' · '}most expensive song: {priciestSong?.name} ({priciestSong?.cost}⬡)
            </p>
          )}
        </div>
      )}

      {shifts.length > 0 && (
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1.5">Shift Coverage</div>
          <div className="space-y-1">
            {shifts.filter(s => !s.covered).map(s => <ShiftRow key={s.name} shift={s} />)}
            {shifts.filter(s => s.covered).map(s => <ShiftRow key={s.name} shift={s} />)}
          </div>
        </div>
      )}
    </InsightTile>
  )
}
