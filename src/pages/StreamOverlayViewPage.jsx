import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useCards } from '../hooks/useCards'
import { useNow } from '../hooks/useNow'
import { usePublicStreamTable } from '../hooks/usePublicStreamTable'
import { useTransparentBackground } from '../hooks/useTransparentBackground'
import { buildCardIndex } from '../lib/cardAnalysis'
import { OVERLAY_WIDTH, OVERLAY_HEIGHT, rowToState, winnerIndex } from '../lib/streamOverlay'
import { themeVars, FALLBACK_THEME, camPanelEdge, featuredCardOf } from '../lib/streamView'
import { SideColumn } from '../components/streamOverlay/SideColumn'
import { LoreTrack } from '../components/streamOverlay/LoreTrack'
import { DeckPanel } from '../components/streamOverlay/DeckPanel'
import { PlayerCardPanel } from '../components/streamOverlay/PlayerCardPanel'
import { MetaPanel } from '../components/streamOverlay/MetaPanel'
import { MatchupsPanel } from '../components/streamOverlay/MatchupsPanel'
import { StandingsPanel } from '../components/streamOverlay/StandingsPanel'
import { TopBanner } from '../components/streamOverlay/TopBanner'
import { ResultTicker } from '../components/streamOverlay/ResultTicker'
import { BreakScreen } from '../components/streamOverlay/BreakScreen'

// The single OBS Browser Source for a gameplay stream: a 1920×1080 frame with
// opaque side columns (square player cam cutout, name, record, inks, game-win
// pips, lore) and a top banner (event and up to two sponsor logos, round, timer), everything else
// transparent so the gameplay cam and player cams sit behind it. Once a side
// reaches the match win count it's marked the winner; on `break` the same
// source renders an opaque full-frame screen with the next pairing. It reads
// the stream table named in the link through the public function and then
// renders every broadcast the row's trigger publishes. Unguarded (see
// App.jsx): a Browser Source has no Supabase session, and the public shape
// exposes nothing but what the panel operator typed in.
export function StreamOverlayViewPage() {
  useTransparentBackground()
  const [searchParams] = useSearchParams()
  const tableId = searchParams.get('table') ?? ''
  const { row, error } = usePublicStreamTable(tableId, 'view')
  const now = useNow(250)
  const { cards } = useCards()
  const cardIndex = useMemo(() => buildCardIndex(cards), [cards])

  const state = row && rowToState(row)
  const winner = state && winnerIndex(state.players)
  const edge = camPanelEdge(state?.loreTrack)

  if (state?.mode === 'break') return <BreakScreen state={state} now={now} />

  return (
    <div
      className="relative overflow-hidden font-display text-(--on-fill) select-none"
      style={{ width: OVERLAY_WIDTH, height: OVERLAY_HEIGHT, ...themeVars(state?.theme ?? FALLBACK_THEME) }}
    >
      {!state && (
        <div className="absolute inset-x-0 top-1/2 text-center text-2xl uppercase tracking-widest text-(--on-fill)/70">
          {error ?? 'Loading the stream table…'}
        </div>
      )}
      {state && (
        <>
          <SideColumn player={state.players[0]} side="left" isWinner={winner === 0} showLore={!state.loreTrack} showCam={!state.hideCams} featured={featuredCardOf(state, 0, cardIndex, now)} />
          <SideColumn player={state.players[1]} side="right" isWinner={winner === 1} showLore={!state.loreTrack} showCam={!state.hideCams} featured={featuredCardOf(state, 1, cardIndex, now)} />
          {state.loreTrack && <LoreTrack lore={state.players[0].lore} side="left" />}
          {state.loreTrack && <LoreTrack lore={state.players[1].lore} side="right" />}
          {state.deckShown > 0 && !state.cardShown && !state.metaShown && !state.matchupsShown && <DeckPanel player={state.players[state.deckShown - 1]} cardIndex={cardIndex} edge={edge} />}
          {state.cardShown && !state.metaShown && !state.matchupsShown && state.playerCard && <PlayerCardPanel state={state} card={state.playerCard} edge={edge} />}
          {state.metaShown && !state.matchupsShown && <MetaPanel state={state} framed edge={edge} />}
          {state.matchupsShown && state.matchups && <MatchupsPanel matchups={state.matchups} framed edge={edge} />}
          {state.standingsShown && state.standings && <StandingsPanel standings={state.standings} framed edge={edge} />}
          <TopBanner state={state} now={now} winner={winner} />
          <ResultTicker results={state.results} now={now} />
        </>
      )}
    </div>
  )
}
