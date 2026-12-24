import { replayViewerUrl } from '../../lib/analyticsAggregation'
import { toSeat } from '../../lib/gamelogEntries'
import { resolveDisplayName, gameMetaBits } from '../../lib/gamelogView'
import { GameLeaks } from './LeakReport'
import { Badge } from '../ui/Badge'
import { MulliganHands, CardCountsTable } from '../gamelog/PlayerCards'
import { RawStructureInspector } from '../gamelog/RawStructureInspector'
import { LoreRaceChart, InkwellChart } from '../gamelog/GameCharts'
import { TurnByTurnLog, GameChallengeLog, CardEffectsTimeline } from '../gamelog/GameEventLogs'
import { OppDecklistView } from '../gamelog/OppDecklistView'

function PlayerSection({ name, data, isWinner, finalLore }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <h2 className="text-base font-bold text-gray-900">{name}</h2>
        {isWinner && <span className="text-xs font-semibold px-2 py-0.5 rounded bg-green-100 text-green-800">Winner</span>}
        {finalLore != null && <span className="text-xs text-gray-500">{finalLore} lore</span>}
      </div>
      <MulliganHands data={data} />
      {data.cardList.length > 0 && (
        <div className="overflow-x-auto">
          <CardCountsTable cardList={data.cardList} hideEmptyColumns className="max-sm:[&_:is(th,td)]:pr-2" />
        </div>
      )}
    </div>
  )
}

const EXPORT_BUTTON = 'text-xs px-2 py-0.5 rounded border border-gray-300 text-gray-600 hover:border-gray-500 hover:text-gray-900 transition-colors'

function RawLogExport({ rawLogs }) {
  const copyRawLog = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(rawLogs))
    } catch {
      // Clipboard blocked — fall through to the download button instead.
    }
  }

  const downloadRawLog = () => {
    const blob = new Blob([JSON.stringify(rawLogs, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'gamelog-raw.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="font-semibold text-gray-700">Full raw log ({rawLogs.length} events):</span>
      <button onClick={copyRawLog} className={EXPORT_BUTTON}>Copy JSON</button>
      <button onClick={downloadRawLog} className={EXPORT_BUTTON}>Download .json</button>
    </div>
  )
}

export function GamelogDetail({ gamelog, myPlayerNum, myName = '' }) {
  const { p1Name: rawP1Name, p2Name: rawP2Name, winner, turnCount, p1FinalLore, p2FinalLore, p1, p2, loreEvents, challenges, oppDecklist, inferredOppDecklist, turns, _rawLogs } = gamelog
  const p1Name = resolveDisplayName(rawP1Name, myPlayerNum === 1, myName)
  const p2Name = resolveDisplayName(rawP2Name, myPlayerNum === 2, myName)
  const p1IsWinner = toSeat(winner) === 1
  const p2IsWinner = toSeat(winner) === 2
  const winnerName = p1IsWinner ? p1Name : p2IsWinner ? p2Name : null
  const myWon = myPlayerNum != null && (winner === myPlayerNum || winner === String(myPlayerNum))

  const metaBits = gameMetaBits(gamelog, p1Name, p2Name)
  const oppP = myPlayerNum === 1 ? p2 : myPlayerNum === 2 ? p1 : null

  return (
    <div className="mt-2">
      <div className="border border-gray-200 rounded-lg p-5 mb-6">
        <div className="flex items-center gap-3 flex-wrap mb-1">
          <h2 className="text-lg font-bold text-gray-900">{p1Name} vs {p2Name}</h2>
          {winnerName && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-green-100 text-green-800">
              {winnerName} wins
            </span>
          )}
          {myPlayerNum != null && (
            <span className={`text-xs font-semibold px-2 py-0.5 rounded ${myWon ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
              {myWon ? 'Win' : 'Loss'}
            </span>
          )}
          {gamelog.replay_url && (
            <a
              href={replayViewerUrl(gamelog.replay_url)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold px-2 py-0.5 rounded border border-gray-300 text-gray-600 hover:border-gray-400 hover:text-gray-900 transition-colors"
            >
              ↗ Watch Replay
            </a>
          )}
        </div>
        <div className="text-sm text-gray-500">{metaBits.join(' · ')}</div>
      </div>

      <RawStructureInspector rawLogs={_rawLogs} className="mb-6">
        <RawLogExport rawLogs={_rawLogs} />
      </RawStructureInspector>

      {loreEvents?.length > 0 && (
        <div className="border border-gray-100 rounded-lg p-4 mb-6">
          <LoreRaceChart gamelog={gamelog} p1Name={p1Name} p2Name={p2Name} />
        </div>
      )}

      <TurnByTurnLog rawLogs={_rawLogs} turnCount={turnCount} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        <div>
          {myPlayerNum === 1 && (
            <Badge className="mb-2">You</Badge>
          )}
          <PlayerSection name={p1Name} data={p1} isWinner={p1IsWinner} finalLore={p1FinalLore} />
        </div>
        <div>
          {myPlayerNum === 2 && (
            <Badge className="mb-2">You</Badge>
          )}
          <PlayerSection name={p2Name} data={p2} isWinner={p2IsWinner} finalLore={p2FinalLore} />
        </div>
      </div>

      <GameLeaks gamelog={gamelog} myPlayerNum={myPlayerNum} />

      <CardEffectsTimeline p1={p1} p2={p2} p1Name={p1Name} p2Name={p2Name} turnCount={turnCount} />

      {challenges?.length > 0 && (
        <div className="mt-8 border border-gray-100 rounded-lg p-4">
          <GameChallengeLog challenges={challenges} myPlayerNum={myPlayerNum} />
        </div>
      )}

      {((oppDecklist ?? inferredOppDecklist)?.length > 0 || (oppP && Object.keys(oppP.cards ?? {}).length > 0)) && (
        <div className="mt-6 border border-gray-100 rounded-lg p-4">
          <OppDecklistView
            oppDecklist={oppDecklist ?? inferredOppDecklist}
            isInferred={!oppDecklist && !!inferredOppDecklist}
            oppCards={oppP?.cards}
          />
        </div>
      )}

      {turns?.length > 0 && (
        <div className="mt-6 border border-gray-100 rounded-lg p-4">
          <InkwellChart turns={turns} turnCount={turnCount} p1Name={p1Name} p2Name={p2Name} />
        </div>
      )}
    </div>
  )
}
