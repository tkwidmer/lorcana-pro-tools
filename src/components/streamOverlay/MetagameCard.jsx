import cardeFieldExport from '../../../scripts/carde-field-export.js?raw'
import { metaSlices } from '../../lib/streamMeta'
import { slotTogglePatch } from '../../lib/streamPanel'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input, Textarea } from '../ui/Field'
import { FILE_INPUT, Labeled, ShowOnStreamButton, BreakScreenButton } from './PanelFields'

// The carde.io export as a bookmarklet: the script with its comment lines
// dropped, wrapped so the click evaluates to nothing and the page stays put.
const CARDE_BOOKMARKLET = `javascript:${encodeURIComponent(`void ${cardeFieldExport.replace(/^\s*\/\/.*$/gm, '')}`)}`

// The panel's Metagame card: the room's ink pairs as typed lines, filled by
// hand, from a carde.io decklists file (`onImport`, which also keeps a PDF's
// `room` in this browser for Pick pairing) or from the bookmarklet.
export function MetagameCard({ row, room, canImport, onImport, onForgetRoom, bookmarkletCopied, onCopy, playersPlaceholder, setField, write }) {
  const hasMeta = Boolean(metaSlices(row.meta_text, row.meta_players))
  return (
    <Card title="Metagame" description={'The room\'s decks, one line per archetype or ink pair with a deck count ("Emerald/Steel Midrange 7", "Amber/Sapphire 5") or a share ("… 28%"); lines are grouped into ink pairs. Shown as bars over the gameplay cam or on the break screen; in a room over 50 players, pairs under 5% fold into Other.'} className="p-5 lg:col-span-2">
      <div className="mb-4 rounded border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
        <div className="font-display uppercase tracking-wider text-xs text-gray-500">Fetch the room from carde.io</div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span>In the carde.io admin, download the event's decklists (PDF, JSON or CSV) and drop the file here:</span>
          <input type="file" accept=".pdf,.json,.csv,application/pdf,application/json,text/csv" onChange={onImport} disabled={!canImport} aria-label="Decklists file" className={FILE_INPUT} />
        </div>
        {room && (
          <p className="mt-2 flex flex-wrap items-center gap-3">
            <span>{room.decks.length} decklists from {room.event} are kept in this browser: Pick pairing… at that event fills both players' decklists.</span>
            <Button size="sm" onClick={onForgetRoom}>Forget them</Button>
          </p>
        )}
        <p className="mt-1 text-xs text-gray-500">Each deck's two most-played inks make the lines below; the file is read in your browser and never sent to InkbornForge. Or use the bookmarklet:</p>
        <ol className="mt-1 list-decimal pl-5 space-y-1">
          <li>
            Drag this to your bookmarks bar once:{' '}
            <a href={CARDE_BOOKMARKLET} onClick={e => e.preventDefault()} className="font-semibold text-forge-ink underline decoration-dotted" title="Drag me to the bookmarks bar">Export carde.io decks</a>
            <span className="text-gray-500"> (or </span>
            <button type="button" className="underline text-gray-700" onClick={() => onCopy(CARDE_BOOKMARKLET, 'bookmarklet')}>{bookmarkletCopied ? 'copied' : 'copy it'}</button>
            <span className="text-gray-500"> and paste it as a bookmark's URL).</span>
          </li>
          <li>Open the event in the carde.io admin, with the event id in the URL, and click the bookmark. If it says it's waiting, click anything in the admin page.</li>
          <li>It copies one line per ink pair, like <code className="font-mono text-xs">Emerald/Steel 8</code>. Paste them below. Re-run it after the decklist deadline to catch late submissions.</li>
        </ol>
        <p className="mt-1 text-xs text-gray-500">Both run in your own browser with your organizer login; nothing is sent to InkbornForge. Hand-collected lists work too: Field Breakdown's "Copy for Stream Overlay" gives the same lines.</p>
        <p className="mt-1 text-xs text-gray-500">A linked event that shows players' deck inks on its pairings fills a blank box from round 1 by itself; clear the box to refill it.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_200px]">
        <Textarea value={row.meta_text} onChange={e => setField('meta_text', e.target.value)} rows={6} className="w-full font-mono text-xs" placeholder={'Emerald/Steel Midrange 7\nAmber/Sapphire Detectives 5\nAmber/Amethyst Midrange 4\n…'} />
        <div className="flex flex-col gap-3">
          <Labeled label="Players (blank: the counts' total)">
            <Input type="number" min="0" value={row.meta_players ?? ''} placeholder={playersPlaceholder} onChange={e => setField('meta_players', e.target.value === '' ? null : Number(e.target.value))} className="w-full" />
          </Labeled>
          <ShowOnStreamButton shown={row.meta_shown} disabled={!hasMeta} onClick={() => write(slotTogglePatch(row, 'meta_shown'))} />
          <BreakScreenButton row={row} panel="meta" disabled={!hasMeta} setField={setField} />
        </div>
      </div>
    </Card>
  )
}
