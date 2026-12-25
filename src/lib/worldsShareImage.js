// The Worlds Hub's own share images: the field from the decklists alone, and
// the field and matchups by duels.ink archetype. They draw into the frames of
// tournamentShareParts.js; the drawing needs a browser canvas.
import { formatRecord } from './resultsArchive'
import { PAPER, MUTED, FORGE, LINE, DISPLAY, SANS, text, fitText, drawInks } from './shareBrand'
import { CELL, FEW, HEAD, cellFill, drawInkBar, inksWidth, pairName, pct, shareFilename, startMatrix, startTable, winRateColor } from './tournamentShareParts'

// duels.ink names lead with the ink pair ("Amber/Sapphire Detectives"); the
// image draws the inks as icons, so the name drops them when they match.
export function archetypeShortName(name, inks) {
  const prefix = `${inks.join('/')} `
  return name.toLowerCase().startsWith(prefix) ? name.slice(prefix.length) : name
}

// A share image's file name for the chosen format: "<event>-core-constructed-field.png".
export function formatShareFilename(structure, name) {
  return shareFilename(structure, `${structure.gameplayFormat.toLowerCase().replace(/ /g, '-')}-${name}`)
}

// The field by ink pair from the decklists alone, before any match: `rows`
// are worldsHub.js deckField() rows ({ key, inks, players }).
export async function renderDeckFieldShareImage({ rows, structure, video }) {
  const { ctx, icons, W, PAD, TOP, eachRow, finish } = await startTable({ rows, video, title: 'THE FIELD', structure, progress: 'Submitted decklists' })

  const players = rows.reduce((s, r) => s + r.players, 0)
  const NAME_X = PAD + 14 + inksWidth(rows, 30)
  ctx.font = `600 24px ${DISPLAY}`
  const BAR_X = NAME_X + Math.max(...rows.map((r) => ctx.measureText(pairName(r.inks)).width)) + 40
  const COLS = { players: W - PAD - 130, share: W - PAD }
  const BAR_W = COLS.players - 90 - BAR_X
  text(ctx, 'INK PAIR', NAME_X, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'PLAYERS', COLS.players, TOP - 20, HEAD)
  text(ctx, 'SHARE', COLS.share, TOP - 20, HEAD)

  const max = Math.max(...rows.map((r) => r.players))
  eachRow((r, mid) => {
    drawInks(ctx, icons, r.inks, PAD + 10, mid, 30)
    text(ctx, pairName(r.inks), NAME_X, mid, { font: `600 24px ${DISPLAY}`, baseline: 'middle' })
    drawInkBar(ctx, r.inks, BAR_X, mid, Math.max(4, (r.players / max) * BAR_W))
    text(ctx, String(r.players), COLS.players, mid, CELL)
    text(ctx, pct((r.players / players) * 100), COLS.share, mid, { ...CELL, color: FORGE })
  })

  return finish(`${players} submitted decklists · records and win rates once the first round is reported`)
}

// The field by duels.ink archetype: `rows` are worldsHub.js archetypeField()
// rows ({ key, name, inks, players, share, wins, losses, draws }); `name`
// null is a deck matching no archetype.
export async function renderArchetypeShareImage({ rows, structure, showWinRate, video }) {
  const { ctx, icons, W, PAD, TOP, eachRow, finish } = await startTable({ rows, video, title: 'ARCHETYPES', structure })

  const players = rows.reduce((s, r) => s + r.players, 0)
  const NAME_X = PAD + 14 + inksWidth(rows, 30)
  const COLS = { players: W - PAD - 400, share: W - PAD - 290, record: W - PAD - 130, win: W - PAD }
  text(ctx, 'ARCHETYPE', NAME_X, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'PLAYERS', COLS.players, TOP - 20, HEAD)
  text(ctx, 'SHARE', COLS.share, TOP - 20, HEAD)
  text(ctx, 'RECORD', COLS.record, TOP - 20, HEAD)
  text(ctx, 'WIN %', COLS.win, TOP - 20, HEAD)

  eachRow((r, mid) => {
    drawInks(ctx, icons, r.inks, PAD + 10, mid, 30)
    const name = r.name ? r.name.toUpperCase() : `${pairName(r.inks)} · NO ARCHETYPE`
    text(ctx, fitText(ctx, name, COLS.players - 110 - NAME_X, CELL.font), NAME_X, mid, { font: CELL.font, color: r.name ? PAPER : MUTED, baseline: 'middle' })
    text(ctx, String(r.players), COLS.players, mid, CELL)
    text(ctx, pct(r.share * 100), COLS.share, mid, { ...CELL, color: FORGE })
    const games = r.wins + r.losses
    text(ctx, games + r.draws ? `${r.wins}-${r.losses}-${r.draws}` : '—', COLS.record, mid, { ...CELL, color: MUTED })
    const wr = showWinRate && games ? (r.wins / games) * 100 : null
    text(ctx, pct(wr), COLS.win, mid, { ...CELL, color: winRateColor(wr) })
  })

  return finish(`${players} decklists matched to duels.ink archetypes · records vs other archetypes, mirrors left out`)
}

// The archetype matrix: archetypeField() rows (numbered, since names are
// long) against each other from archetypeMatrix() cells; the top 7 in the 4:5
// image. Before a round of the format is complete (`showWinRate` false) cells
// show records.
export async function renderArchetypeMatrixShareImage({ rows: allRows, cells, structure, showWinRate, video }) {
  const rows = video ? allRows : allRows.slice(0, 7)
  const LABEL_W = 360
  const m = await startMatrix({ rows, video, title: 'ARCHETYPE MATCHUPS', structure, labelW: LABEL_W })
  const { ctx, icons, PAD, HEAD_TOP } = m

  const winPct = (r) => (showWinRate && r.wins + r.losses ? (r.wins / (r.wins + r.losses)) * 100 : null)
  rows.forEach((r, j) => {
    const cx = m.colX(j) + m.CELL_W / 2
    drawInks(ctx, icons, r.inks, cx - (r.inks.length * 30 - 4) / 2, HEAD_TOP + 28, 26)
    text(ctx, String(j + 1), cx, HEAD_TOP + 70, { font: `600 22px ${DISPLAY}`, align: 'center' })
  })

  m.eachRow((row, i, y, mid) => {
    text(ctx, String(i + 1), PAD + 26, mid, { font: `600 22px ${DISPLAY}`, color: FORGE, align: 'center', baseline: 'middle' })
    drawInks(ctx, icons, row.inks, PAD + 46, mid, 26)
    const labelX = PAD + 50 + inksWidth([row], 26)
    const name = row.name ? archetypeShortName(row.name, row.inks).toUpperCase() : 'NO ARCHETYPE'
    text(ctx, fitText(ctx, name, LABEL_W - (labelX - PAD) - 8, `600 21px ${DISPLAY}`), labelX, mid - 4, { font: `600 21px ${DISPLAY}`, color: row.name ? PAPER : MUTED })
    text(ctx, `${row.players} player${row.players === 1 ? '' : 's'} · ${Math.round(row.share * 100)}%`, labelX, mid + 20, { font: `400 15px ${SANS}`, color: MUTED })
    m.vsField(y, winPct(row), row)
    m.cells(i, y, (col) => {
      const rec = cells.get(`${row.key}|${col.key}`)
      if (!rec) return null
      const wr = winPct(rec)
      return wr == null
        ? { rec, fill: LINE, top: formatRecord(rec), bottom: `${rec.wins + rec.losses + rec.draws}m` }
        : { rec, fill: cellFill(wr), top: `${Math.round(wr)}%`, bottom: formatRecord(rec) }
    })
  })

  const shown = rows.length < allRows.length ? `Top ${rows.length} of ${allRows.length} · ` : ''
  const how = showWinRate ? 'row win % and record vs column, draws out of the %' : 'row record vs column · m = matches'
  return m.finish((decided) => `${shown}${how} · faded = under ${FEW} · ${decided} matches`)
}
