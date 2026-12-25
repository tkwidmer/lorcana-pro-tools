import { MATCHUP_PAIRS, STANDINGS_ROWS } from '../../lib/streamSnapshots'
import { playerCardSummary } from '../../lib/streamPlayerCard'
import { breakPanelOptions, slotTogglePatch } from '../../lib/streamPanel'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ShowOnStreamButton, BreakScreenButton } from './PanelFields'

// The panel's cards for what the row holds besides the match itself: which of
// it the break screen shows, and the archive player card, matchups and
// standings that can go over the gameplay cam.

export function BreakScreenCard({ row, setField }) {
  return (
    <Card title="Break screen" description="What the break screen shows: the pairing (with the last result or the next match), a standings, bracket or ink-pair matchups snapshot from the linked event (Send standings / Send bracket / Send matchups in the Event card), or the metagame chart. Sending a snapshot switches to it; re-send after each round." className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center gap-2">
        {breakPanelOptions(row).map(({ value, label, available, sub }) => (
          <Button key={value} size="sm" variant={row.break_panel === value ? 'primary' : 'secondary'} aria-pressed={row.break_panel === value} disabled={!available} onClick={() => setField('break_panel', value)}>
            {label}{sub && <span className="normal-case tracking-normal font-sans opacity-70">· {sub}</span>}
          </Button>
        ))}
      </div>
    </Card>
  )
}

export function PlayerCardCard({ row, names, write }) {
  return (
    <Card title="Player card" description="Both players' majors, finishes and head-to-head from the Tournament History archive, laid over the gameplay cam between games. Comes with a pairing picked from the linked event." className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-gray-600">
          {row.player_card ? playerCardSummary(row.player_card, names) : 'No player card for this pairing yet. It comes with a pairing picked from the linked event.'}
        </span>
        <ShowOnStreamButton shown={row.card_shown} disabled={!row.player_card} onClick={() => write(slotTogglePatch(row, 'card_shown'))} />
      </div>
    </Card>
  )
}

export function MatchupsCard({ row, setField, write }) {
  const has = Boolean(row.matchups)
  return (
    <Card title="Matchups" description={`Each ink pair's match win rate against the others at the linked event, from every reported match so far (the ${MATCHUP_PAIRS} most played pairs; draws count half). Needs an event that shows players' deck inks on its pairings. Send matchups in the Event card; re-send after each round.`} className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-gray-600">
          {has ? `Through ${row.matchups.round}: ${row.matchups.pairs.length} ink pairs, ${row.matchups.pairs.reduce((n, p) => n + p.players, 0)} players` : 'None sent yet.'}
        </span>
        <div className="flex flex-wrap gap-2">
          <ShowOnStreamButton shown={row.matchups_shown} disabled={!has} onClick={() => write(slotTogglePatch(row, 'matchups_shown'))} />
          <BreakScreenButton row={row} panel="matchups" disabled={!has} setField={setField} />
        </div>
      </div>
    </Card>
  )
}

export function StandingsCard({ row, setField, write }) {
  return (
    <Card title="Standings" description={`The top ${STANDINGS_ROWS} of the linked event's standings, over the gameplay cam or on the break screen. Send standings in the Event card; re-send after each round.`} className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-gray-600">
          {row.standings ? `After ${row.standings.round}: ${row.standings.players} players` : 'None sent yet.'}
        </span>
        <div className="flex flex-wrap gap-2">
          <ShowOnStreamButton shown={row.standings_shown} disabled={!row.standings} onClick={() => write(slotTogglePatch(row, 'standings_shown'))} />
          <BreakScreenButton row={row} panel="standings" disabled={!row.standings} setField={setField} />
        </div>
      </div>
    </Card>
  )
}
