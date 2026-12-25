// What the tournament share images (tournamentLookupShareImage.js,
// worldsShareImage.js) have in common: their labels and colors (pure, unit
// tested) and the two frames they draw into, a striped table and a matchup
// matrix (these need a browser canvas).
import { topCutLabel } from './bracket'
import { formatRecord } from './resultsArchive'
import { INK_2, LINE, PAPER, MUTED, FORGE, WIN, LOSS, DISPLAY, SANS, INK_FILL, layout, loadAssets, newCanvas, text, drawHeader as brandHeader, drawFooter as brandFooter, roundRect } from './shareBrand'

const URL_TEXT = 'inkbornforge.com/tournament-lookup'
export const FEW = 5 // cells under this many matches are drawn faded

const abbr = (ink) => ink.slice(0, 3).toUpperCase()
export const pairAbbr = (inks) => inks.map(abbr).join('/')
export const pairName = (inks) => inks.map((i) => i.toUpperCase()).join(' / ')
// Room for the most inks on any row (Super Sealed decks run three or more):
// icons are `size` wide, 4 apart (shareBrand drawInks).
export const inksWidth = (rows, size) => Math.max(2, ...rows.map((r) => r.inks.length)) * (size + 4)

export function shareFilename(structure, name) {
  const slug = structure.eventName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `${slug}-${name}.png`
}

// Subtitle shared by the images: format, players, how far the data runs.
// Match data runs through the round in progress; Best Of, read from the
// standings, passes its own `progress` ("Standings after Round 6").
export function eventLine(structure, progress) {
  const round = structure.activePhaseType === 'RANKED_SINGLE_ELIMINATION'
    ? topCutLabel(structure.activeRoundPlayers)
    : structure.activeRoundNumber ? `Round ${structure.activeRoundNumber}` : null
  return [
    structure.gameplayFormat,
    structure.startingPlayerCount ? `${structure.startingPlayerCount.toLocaleString('en-US')} players` : null,
    progress ?? (round ? `Through ${round}` : null),
  ].filter(Boolean).join(' · ')
}

// Win-rate cell fill: red under 50, green over, gray at even, saturating at
// 25 points either side.
export function cellFill(wr) {
  const t = Math.max(-1, Math.min(1, (wr - 50) / 25))
  const [r, g, b] = t < 0 ? [196, 58, 58] : [46, 158, 96]
  const k = Math.abs(t)
  const mix = (c, base) => Math.round(base + (c - base) * (0.25 + 0.75 * k))
  return `rgb(${mix(r, 52)}, ${mix(g, 52)}, ${mix(b, 59)})`
}

export const pct = (v, digits = 1) => (v == null ? '—' : `${v.toFixed(digits)}%`)
// A win rate's text color: green from 52, red to 48, muted when there is none.
export const winRateColor = (wr) => (wr == null ? MUTED : wr >= 52 ? WIN : wr <= 48 ? LOSS : PAPER)

// Column head and body cell text styles of the striped tables.
export const HEAD = { font: `500 17px ${DISPLAY}`, color: MUTED, align: 'right' }
export const CELL = { font: `600 24px ${DISPLAY}`, align: 'right', baseline: 'middle' }

export function drawHeader(ctx, w, pad, { mark, title, structure, progress }) {
  brandHeader(ctx, w, pad, { mark, title, name: structure.eventName, line: eventLine(structure, progress) })
}

export function drawFooter(ctx, w, h, pad, note, cam, structure) {
  brandFooter(ctx, w, h, pad, { note, url: structure.shareUrl ?? URL_TEXT, cam })
}

// A bar `len` long split evenly between the row's inks.
export function drawInkBar(ctx, inks, x, mid, len) {
  inks.forEach((ink, k) => {
    ctx.fillStyle = INK_FILL[ink]
    ctx.fillRect(x + (len / inks.length) * k, mid - 9, len / inks.length, 18)
  })
}

// A striped table, one band per row: loads the rows' ink icons, sizes the
// frame and draws the header. `eachRow(fn)` paints each band and calls
// fn(row, mid, i) with the band's vertical middle; `finish(note)` draws the
// footer and returns the canvas.
export async function startTable({ rows, video, title, structure, progress, top = 236, w = 1200 }) {
  const { icons, mark } = await loadAssets(rows.map((r) => r.inks))
  const PAD = 56
  const { W, H, ROW, dpr, cam } = layout({ video, w, top, bottom: 110, n: rows.length, row: 58 })
  const { canvas, ctx } = newCanvas(W, H, dpr)
  drawHeader(ctx, W, PAD, { mark, title, structure, progress })
  const eachRow = (fn) => rows.forEach((r, i) => {
    const y = top + i * ROW
    if (i % 2 === 0) { ctx.fillStyle = INK_2; ctx.fillRect(PAD, y, W - PAD * 2, ROW) }
    fn(r, y + ROW / 2, i)
  })
  const finish = (note) => {
    drawFooter(ctx, W, H, PAD, note, cam, structure)
    return canvas
  }
  return { ctx, icons, W, PAD, TOP: top, eachRow, finish }
}

// A matchup matrix: `rows` against themselves, a label box `labelW` wide and
// a "vs field" box left of the grid, with `bestW` of room between them for a
// best-rank column. Sized to the number of rows; a frame wider than the
// matrix needs gives the slack to the cells.
export async function startMatrix({ rows, video, title, structure, labelW, bestW = 0 }) {
  const { icons, mark } = await loadAssets(rows.map((r) => r.inks))
  const PAD = 48
  const FIELD_W = 150
  const GAP = 6
  const LEFT = PAD + labelW + GAP + FIELD_W + GAP + (bestW && bestW + GAP)
  const HEAD_TOP = 196
  const TOP = HEAD_TOP + 96
  const { W, H, ROW, dpr, cam } = layout({ video, w: Math.max(1400, LEFT + PAD + rows.length * (96 + GAP)), top: TOP, bottom: 100, n: rows.length, row: 74, gap: GAP, maxRow: 2 })
  const CELL_W = (W - LEFT - PAD) / rows.length - GAP
  const { canvas, ctx } = newCanvas(W, H, dpr)
  drawHeader(ctx, W, PAD, { mark, title, structure })

  const fieldX = PAD + labelW + GAP
  const colX = (j) => LEFT + j * (CELL_W + GAP)
  // A column head over the box at x, w wide: a gold title with a muted line under it.
  const boxHead = (x, w, title, sub) => {
    text(ctx, title, x + w / 2, HEAD_TOP + 62, { font: `600 18px ${DISPLAY}`, color: FORGE, align: 'center' })
    text(ctx, sub, x + w / 2, HEAD_TOP + 84, { font: `400 15px ${SANS}`, color: MUTED, align: 'center' })
  }
  boxHead(fieldX, FIELD_W, 'VS FIELD', 'win % · record')

  let decided = 0
  // fn(row, i, y, mid) per row, after its label box is filled.
  const eachRow = (fn) => rows.forEach((row, i) => {
    const y = TOP + i * (ROW + GAP)
    ctx.fillStyle = INK_2
    roundRect(ctx, PAD, y, labelW, ROW, 4); ctx.fill()
    fn(row, i, y, y + ROW / 2)
  })
  // The row's record against the field: its win rate over its record.
  const vsField = (y, winRate, record) => {
    const mid = y + ROW / 2
    ctx.strokeStyle = FORGE
    ctx.lineWidth = 1.5
    roundRect(ctx, fieldX, y, FIELD_W, ROW, 4); ctx.stroke()
    text(ctx, pct(winRate), fieldX + FIELD_W / 2, mid - 2, { font: `700 26px ${DISPLAY}`, color: FORGE, align: 'center' })
    text(ctx, formatRecord(record), fieldX + FIELD_W / 2, mid + 22, { font: `400 15px ${SANS}`, color: MUTED, align: 'center' })
  }
  // Row i's cells: the mirror on the diagonal, a dash where `cellOf(col)` has
  // no record, else its { fill, top, bottom } over the record `rec`, faded
  // under FEW matches.
  const cells = (i, y, cellOf) => rows.forEach((col, j) => {
    const x = colX(j)
    const mid = y + ROW / 2
    if (i === j) {
      ctx.setLineDash([4, 4]); ctx.strokeStyle = LINE; ctx.lineWidth = 1.5
      roundRect(ctx, x, y, CELL_W, ROW, 4); ctx.stroke(); ctx.setLineDash([])
      text(ctx, 'MIRROR', x + CELL_W / 2, mid, { font: `500 16px ${DISPLAY}`, color: MUTED, align: 'center', baseline: 'middle' })
      return
    }
    const cell = cellOf(col)
    if (!cell) {
      ctx.fillStyle = INK_2
      roundRect(ctx, x, y, CELL_W, ROW, 4); ctx.fill()
      text(ctx, '–', x + CELL_W / 2, mid, { font: `500 20px ${DISPLAY}`, color: MUTED, align: 'center', baseline: 'middle' })
      return
    }
    const n = cell.rec.wins + cell.rec.losses + cell.rec.draws
    if (i < j) decided += n
    const faded = n < FEW
    ctx.globalAlpha = faded ? 0.45 : 1
    ctx.fillStyle = cell.fill
    roundRect(ctx, x, y, CELL_W, ROW, 4); ctx.fill()
    ctx.globalAlpha = 1
    text(ctx, cell.top, x + CELL_W / 2, mid - 2, { font: `700 26px ${DISPLAY}`, align: 'center', alpha: faded ? 0.7 : 1 })
    text(ctx, cell.bottom, x + CELL_W / 2, mid + 22, { font: `400 15px ${SANS}`, color: '#e6e4df', align: 'center', alpha: faded ? 0.7 : 1 })
  })
  // `note(decided)` gets the number of matches between different rows.
  const finish = (note) => {
    drawFooter(ctx, W, H, PAD, note(decided.toLocaleString('en-US')), cam, structure)
    return canvas
  }
  return { ctx, icons, PAD, HEAD_TOP, ROW, CELL_W, fieldX, FIELD_W, GAP, colX, boxHead, eachRow, vsField, cells, finish }
}
