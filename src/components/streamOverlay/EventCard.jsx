import { useState } from 'react'
import { extractEventId } from '../../lib/tournamentApi'
import { uploadLogo } from '../../lib/streamTables'
import { DEFAULT_THEME, FEATURED_SECONDS } from '../../lib/streamOverlay'
import { linkedEventLine } from '../../lib/streamPanel'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Field'
import { FILE_INPUT, Labeled, ToggleGroup } from './PanelFields'

const COLOR_INPUT = 'h-9 w-14 cursor-pointer'

// The panel's Event card: the Play Hub link and what is sent from it, the
// event's name, logos, round, note and theme, and the table-wide display
// choices. `rph` is the linked event as the page polls it ({ eventId,
// structure, error }); `send` holds the page's senders and which is running.
export function EventCard({ row, rph, send, setField, write, onPickPairing, onError }) {
  const [eventUrl, setEventUrl] = useState('')
  const { structure } = rph

  function linkEvent() {
    const id = extractEventId(eventUrl)
    if (!id) { onError('Paste a Play Hub event link, like https://tcg.ravensburgerplay.com/events/12345'); return }
    onError(null)
    setEventUrl('')
    write({ rph_event_id: Number(id) })
  }

  return (
    <Card title="Event" className="p-5 space-y-3">
      <Labeled label="RPH event (paste the Play Hub link; links the round clock, pairings, standings and bracket)">
        {rph.eventId ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-gray-900">
              {structure ? linkedEventLine(structure) : rph.error ? `Event ${rph.eventId}: last sync failed, retrying` : `Event ${rph.eventId}…`}
            </span>
            <span className={`text-xs font-semibold uppercase tracking-widest ${rph.error ? 'text-red-600' : 'text-emerald-600'}`}>Linked</span>
            <Button size="sm" className="ml-auto" onClick={() => write({ rph_event_id: null, results: null })}>Unlink</Button>
          </div>
        ) : (
          <form className="flex items-center gap-3" onSubmit={e => { e.preventDefault(); linkEvent() }}>
            <Input value={eventUrl} onChange={e => setEventUrl(e.target.value)} className="w-full" placeholder="https://tcg.ravensburgerplay.com/events/…" />
            <Button size="sm" variant="primary" onClick={linkEvent}>Link</Button>
          </form>
        )}
      </Labeled>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="primary" disabled={!structure?.activeRoundId} onClick={onPickPairing}>Pick pairing…</Button>
        <Button size="sm" disabled={!structure?.currentRoundId || send.sending !== null} onClick={send.standings}>{send.sending === 'standings' ? 'Sending…' : 'Send standings'}</Button>
        <Button size="sm" disabled={!structure?.eliminationPhaseNames.length || send.sending !== null} onClick={send.bracket}>{send.sending === 'bracket' ? 'Sending…' : 'Send bracket'}</Button>
        <Button size="sm" disabled={!structure?.activeRoundId || send.sending !== null} onClick={send.matchups}>{send.sending === 'matchups' ? 'Sending…' : 'Send matchups'}</Button>
      </div>
      <Labeled label="Event name (shown when there's no logo)">
        <Input value={row.event_name} onChange={e => setField('event_name', e.target.value)} className="w-full" />
      </Labeled>
      <LogoField label="Event logo" value={row.event_logo_url} onChange={v => setField('event_logo_url', v)} onError={onError} />
      <LogoField label="Sponsor logo" value={row.sponsor_logo_url} onChange={v => setField('sponsor_logo_url', v)} onError={onError} />
      <LogoField label="Second sponsor logo" value={row.sponsor2_logo_url} onChange={v => setField('sponsor2_logo_url', v)} onError={onError} />
      <Labeled label={rph.eventId ? 'Round (following the RPH event)' : 'Round'}>
        <Input value={row.round} onChange={e => setField('round', e.target.value)} className="w-full" placeholder="Round 3, Top 16, Finals…" disabled={Boolean(rph.eventId)} />
      </Labeled>
      <Labeled label="Banner note (one line under the round, blank to hide)">
        <Input value={row.note} onChange={e => setField('note', e.target.value)} className="w-full" placeholder="Top 8 starts at 5pm · 128 players · #MandosBounty" />
      </Labeled>
      <div className="flex flex-wrap items-end gap-3">
        <Labeled label="Theme fill">
          <input type="color" value={row.theme_fill} onChange={e => setField('theme_fill', e.target.value)} className={COLOR_INPUT} />
        </Labeled>
        <Labeled label={row.theme_banner ? 'Banner fill' : 'Banner fill (matches fill)'}>
          <div className="flex items-center gap-2">
            <input type="color" value={row.theme_banner || row.theme_fill} onChange={e => setField('theme_banner', e.target.value)} className={COLOR_INPUT} />
            {row.theme_banner && <Button size="sm" onClick={() => setField('theme_banner', '')}>Match fill</Button>}
          </div>
        </Labeled>
        <Labeled label="Theme accent">
          <input type="color" value={row.theme_accent} onChange={e => setField('theme_accent', e.target.value)} className={COLOR_INPUT} />
        </Labeled>
        <Button size="sm" onClick={() => write({ theme_fill: DEFAULT_THEME.fill, theme_banner: '', theme_accent: DEFAULT_THEME.accent })}>Reset to InkbornForge</Button>
      </div>
      <Labeled label="Lore display">
        <ToggleGroup label="Lore display" value={row.lore_track} options={[[false, 'Counter'], [true, 'Track']]} onChange={v => setField('lore_track', v)} />
      </Labeled>
      <Labeled label="Player cams">
        <ToggleGroup label="Player cams" value={row.hide_cams} options={[[false, 'Show'], [true, 'Hide']]} onChange={v => setField('hide_cams', v)} />
      </Labeled>
      <Labeled label="Featured cards">
        <ToggleGroup label="Featured cards" value={row.featured_cards} options={[['off', 'Off'], ['fade', `${FEATURED_SECONDS} seconds`], ['stay', 'Stay']]} onChange={v => setField('featured_cards', v)} />
      </Labeled>
    </Card>
  )
}

// A logo column: paste a URL, or upload a file (uploadLogo) and the public
// URL lands in the same field. The current logo previews beside the input.
function LogoField({ label, value, onChange, onError }) {
  const [busy, setBusy] = useState(false)
  const upload = async e => {
    const file = e.target.files[0]
    if (!file) return
    setBusy(true)
    try { onChange(await uploadLogo(file)) } catch (err) { onError(err.message) } finally { setBusy(false); e.target.value = '' }
  }
  return (
    <Labeled label={`${label} (URL, or upload a PNG up to 2 MB)`}>
      <div className="flex items-center gap-3">
        <Input value={value} onChange={e => onChange(e.target.value)} className="w-full" placeholder="https://…/logo.png" />
        <input type="file" accept="image/*" onChange={upload} disabled={busy} className={FILE_INPUT} />
        {value && <img src={value} alt="" className="h-9 w-16 object-contain bg-gray-900 rounded shrink-0" />}
      </div>
      {busy && <span className="mt-1 block text-xs text-gray-500">Uploading…</span>}
    </Labeled>
  )
}
