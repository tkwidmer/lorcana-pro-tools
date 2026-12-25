// Social-media PNGs of Tournament Lookup's Metagame, Matchups, Conversion,
// Best Of and Teams tabs, in the site's brand (ink black, forge gold, Oswald +
// Source Sans 3) with the InkbornForge mark and URL. Data comes from
// tournamentInks.js and teams.js; the frames and the pure helpers (unit
// tested) are in tournamentShareParts.js; the drawing needs a browser canvas.
import { inkPairMeta, inkPairMatrix, winRate, playerInks, bestOfRows, bestRankByPair } from './tournamentInks'
import { ordinal } from './resultsArchive'
import { teamInitials } from './teams'
import { INK_2, PAPER, MUTED, FORGE, WIN, LOSS, DISPLAY, SANS, layout, loadImage, loadAssets, newCanvas, text, fitText, drawInkPair, roundRect } from './shareBrand'
import { CELL, FEW, HEAD, cellFill, drawFooter, drawHeader, drawInkBar, inksWidth, pairAbbr, pairName, pct, startMatrix, startTable, winRateColor } from './tournamentShareParts'

export { pairAbbr, pairName, shareFilename, eventLine, cellFill } from './tournamentShareParts'
export { archetypeShortName } from './worldsShareImage'

// Lift: a pair's conversion over the field's (1.25× = 25% better).
const liftText = (lift) => (lift == null ? '—' : `${lift.toFixed(2)}×`)
const liftFill = (lift) => (lift == null ? MUTED : lift >= 1.1 ? WIN : lift <= 0.9 ? LOSS : PAPER)

// A conversion cell, right-aligned at x: "17.0%" with its lift "(1.20×)"
// smaller after it, both colored by the lift.
function drawConversion(ctx, { conversion, lift }, x, mid) {
  if (conversion == null) return text(ctx, '—', x, mid + 9, { font: `600 24px ${DISPLAY}`, color: MUTED, align: 'right' })
  const small = `500 17px ${DISPLAY}`
  const ratio = `(${liftText(lift)})`
  ctx.font = small
  const ratioW = ctx.measureText(ratio).width
  text(ctx, ratio, x, mid + 9, { font: small, color: liftFill(lift), align: 'right' })
  text(ctx, pct(conversion), x - ratioW - 6, mid + 9, { font: `600 24px ${DISPLAY}`, color: liftFill(lift), align: 'right' })
}

// The field by ink pair, one row per pair; the 16:9 frame, which has the
// width, adds a share bar painted half in each ink.
// `firstCut` (the Metagame tab's { label, field, byKey }) adds the pair's
// conversion through the first decided cut, colored by its lift.
export async function renderMetaShareImage({ matches, structure, standings, firstCut, video }) {
  const rows = inkPairMeta(matches)
  const bestRank = bestRankByPair(standings, playerInks(matches))
  const rankCol = (standings ? 100 : 0) + (firstCut ? 170 : 0)
  const { ctx, icons, W, PAD, TOP, eachRow, finish } = await startTable({ rows, video, title: 'METAGAME', structure })

  const players = rows.reduce((s, r) => s + r.players, 0)
  const NAME_X = PAD + 14 + inksWidth(rows, 30)
  ctx.font = `600 24px ${DISPLAY}`
  const BAR_X = Math.max(PAD + 400, NAME_X + Math.max(...rows.map((r) => ctx.measureText(pairName(r.inks)).width)) + 30)
  const BAR_W = W - PAD - BAR_X - 300 - rankCol
  const COLS = { players: W - PAD - 210 - rankCol, share: W - PAD - 110 - rankCol, win: W - PAD - rankCol, cut: W - PAD - (standings ? 100 : 0), best: W - PAD }
  text(ctx, 'INK PAIR', NAME_X, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'PLAYERS', COLS.players, TOP - 20, HEAD)
  text(ctx, 'SHARE', COLS.share, TOP - 20, HEAD)
  text(ctx, 'WIN %', COLS.win, TOP - 20, HEAD)
  if (firstCut) text(ctx, `${firstCut.label.toUpperCase()} %`, COLS.cut, TOP - 20, HEAD)
  if (standings) text(ctx, 'BEST RANK', COLS.best, TOP - 20, HEAD)

  const maxShare = Math.max(...rows.map((r) => r.share))
  eachRow((r, mid) => {
    drawInkPair(ctx, icons, r.inks, PAD + 10, mid, 30)
    text(ctx, pairName(r.inks), NAME_X, mid, { font: `600 24px ${DISPLAY}`, baseline: 'middle' })
    if (video) drawInkBar(ctx, r.inks, BAR_X, mid, Math.max(4, (r.share / maxShare) * BAR_W))
    text(ctx, String(r.players), COLS.players, mid, CELL)
    text(ctx, pct(r.share), COLS.share, mid, { ...CELL, color: FORGE })
    text(ctx, pct(r.winRate), COLS.win, mid, { ...CELL, color: winRateColor(r.winRate) })
    if (firstCut) drawConversion(ctx, firstCut.byKey.get(r.key) ?? {}, COLS.cut, mid)
    if (standings) text(ctx, bestRank.has(r.key) ? `#${bestRank.get(r.key)}` : '—', COLS.best, mid, CELL)
  })

  return finish(firstCut
    ? `${players.toLocaleString('en-US')} decks · win % vs other pairs, mirrors out · ${firstCut.label} % (× the field's ${pct(firstCut.field)})`
    : `${players.toLocaleString('en-US')} players with a submitted deck · win % vs other pairs, draws as half, mirrors left out`)
}

// Row pair's match win rate against each column pair, beside its overall
// win rate and record vs the field and (with standings) its best rank;
// sized to the number of pairs (the top 7 in the 4:5 image).
export async function renderMatchupShareImage({ matches, structure, standings, video }) {
  const pairs = video ? inkPairMeta(matches) : inkPairMeta(matches).slice(0, 7)
  const cells = inkPairMatrix(matches)
  const bestRank = bestRankByPair(standings, playerInks(matches))
  const LABEL_W = 270
  const BEST_W = standings ? 84 : 0
  const m = await startMatrix({ rows: pairs, video, title: 'MATCHUPS', structure, labelW: LABEL_W, bestW: BEST_W })
  const { ctx, icons, PAD, HEAD_TOP, ROW } = m

  const bestX = m.fieldX + m.FIELD_W + m.GAP
  if (BEST_W) m.boxHead(bestX, BEST_W, 'BEST', 'rank')
  pairs.forEach((p, j) => {
    const cx = m.colX(j) + m.CELL_W / 2
    drawInkPair(ctx, icons, p.inks, cx - (p.inks.length * 30 - 4) / 2, HEAD_TOP + 28, 26)
    text(ctx, pairAbbr(p.inks), cx, HEAD_TOP + 66, { font: `600 18px ${DISPLAY}`, align: 'center' })
    text(ctx, p.share < 1 ? '<1%' : `${Math.round(p.share)}%`, cx, HEAD_TOP + 86, { font: `400 15px ${SANS}`, color: MUTED, align: 'center' })
  })

  m.eachRow((row, i, y, mid) => {
    drawInkPair(ctx, icons, row.inks, PAD + 10, mid, 26)
    const labelX = PAD + 14 + inksWidth([row], 26)
    text(ctx, fitText(ctx, pairName(row.inks), LABEL_W - (labelX - PAD) - 8, `600 21px ${DISPLAY}`), labelX, mid - 4, { font: `600 21px ${DISPLAY}` })
    text(ctx, `${row.players} players · ${row.share < 1 ? '<1' : Math.round(row.share)}%`, labelX, mid + 20, { font: `400 15px ${SANS}`, color: MUTED })
    m.vsField(y, row.winRate, row)
    if (BEST_W) {
      ctx.fillStyle = INK_2
      roundRect(ctx, bestX, y, BEST_W, ROW, 4); ctx.fill()
      text(ctx, bestRank.has(row.key) ? `#${bestRank.get(row.key)}` : '—', bestX + BEST_W / 2, mid, { font: `600 24px ${DISPLAY}`, align: 'center', baseline: 'middle' })
    }
    m.cells(i, y, (col) => {
      const rec = cells.get(`${row.key}|${col.key}`)
      if (!rec) return null
      const wr = winRate(rec)
      return { rec, fill: cellFill(wr), top: `${Math.round(wr)}%`, bottom: `${rec.wins}-${rec.losses}${rec.draws ? `-${rec.draws}` : ''}` }
    })
  })

  return m.finish((decided) => `Row deck's match win % vs column deck · draws count as half · record below · faded = under ${FEW} matches · ${decided} matches between different pairs`)
}

// Top teams by their best individual placement: logo, name, the player who
// holds that placement, combined record and members playing / in the cut.
// `rows` come from topTeamsByBestPlacement().
export async function renderTeamsShareImage({ rows, structure, video }) {
  const { mark } = await loadAssets([])
  const logos = await Promise.all(rows.map((r) => (r.logoUrl ? loadImage(r.logoUrl) : null)))
  const PAD = 56
  const GAP = 12
  const TOP = 236
  const { W, H, ROW, dpr, cam } = layout({ video, w: 1200, top: TOP, bottom: 100, n: rows.length, row: 128, gap: GAP, maxRow: 1.6 })
  const { canvas, ctx } = newCanvas(W, H, dpr)
  drawHeader(ctx, W, PAD, { mark, title: 'TEAMS', structure })

  const cut = structure.topCutSize
  const COLS = { record: W - PAD - 250, members: W - PAD - 24 }
  text(ctx, 'TEAM · TOP PLAYER', PAD + 214, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'COMBINED RECORD', COLS.record, TOP - 20, HEAD)
  text(ctx, 'PLAYING', COLS.members, TOP - 20, HEAD)

  rows.forEach((r, i) => {
    const y = TOP + i * (ROW + GAP)
    const mid = y + ROW / 2
    ctx.fillStyle = INK_2
    roundRect(ctx, PAD, y, W - PAD * 2, ROW, 4); ctx.fill()
    if (i === 0) { ctx.fillStyle = FORGE; ctx.fillRect(PAD, y, 6, ROW) }
    text(ctx, String(i + 1), PAD + 52, mid, { font: `700 56px ${DISPLAY}`, color: i === 0 ? FORGE : PAPER, align: 'center', baseline: 'middle' })

    const LOGO = 92
    const lx = PAD + 100
    const ly = mid - LOGO / 2
    ctx.save()
    roundRect(ctx, lx, ly, LOGO, LOGO, 4); ctx.clip()
    if (logos[i]) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(lx, ly, LOGO, LOGO)
      const k = Math.min(LOGO / logos[i].width, LOGO / logos[i].height)
      const w = logos[i].width * k
      const h = logos[i].height * k
      ctx.drawImage(logos[i], lx + (LOGO - w) / 2, ly + (LOGO - h) / 2, w, h)
    } else {
      ctx.fillStyle = '#34343b'
      ctx.fillRect(lx, ly, LOGO, LOGO)
      text(ctx, teamInitials(r.name), lx + LOGO / 2, mid, { font: `600 34px ${DISPLAY}`, align: 'center', baseline: 'middle' })
    }
    ctx.restore()

    const nameX = PAD + 214
    const nameW = COLS.record - 230 - nameX
    text(ctx, fitText(ctx, r.name.toUpperCase(), nameW, `600 34px ${DISPLAY}`), nameX, mid - 10, { font: `600 34px ${DISPLAY}` })
    const top = r.topPlayer
    text(ctx, fitText(ctx, `#${top.rank}  ${top.name}  ·  ${top.record}`, nameW, `600 22px ${SANS}`), nameX, mid + 26, { font: `600 22px ${SANS}`, color: FORGE })

    const big = { font: `600 36px ${DISPLAY}`, align: 'right', baseline: 'middle' }
    const small = { font: `400 18px ${SANS}`, color: MUTED, align: 'right', baseline: 'middle' }
    const { wins, losses, draws } = r.summary
    text(ctx, `${wins}-${losses}-${draws}`, COLS.record, mid - 4, big)
    text(ctx, `${r.points} pts`, COLS.record, mid + 28, small)
    text(ctx, String(r.inEvent), COLS.members, mid - 4, big)
    text(ctx, `of ${r.rosterSize}${cut ? ` · ${r.summary.inCut} in top ${cut}` : ''}`, COLS.members, mid + 28, small)
  })

  drawFooter(ctx, W, H, PAD, 'Ranked by best individual placement · record is every member combined', cam, structure)
  return canvas
}

// Best Of promo leaders: the best-ranked player on each of the 15 ink pairs
// when the pair went out.
export async function renderBestOfShareImage({ matches, structure, standings, standingsLabel, video }) {
  const rows = bestOfRows({ standings, inksById: playerInks(matches), matches, eliminationPhaseNames: structure.eliminationPhaseNames })
  const { ctx, icons, W, PAD, TOP, eachRow, finish } = await startTable({ rows, video, title: 'BEST OF', structure, progress: standingsLabel })

  const NAME_X = PAD + 32 + inksWidth(rows, 30)
  const COLS = { standing: W - PAD - 180, record: W - PAD - 10 }
  text(ctx, 'INKS', PAD + 10, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'PLAYER', NAME_X, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'STANDING', COLS.standing, TOP - 20, HEAD)
  text(ctx, 'RECORD', COLS.record, TOP - 20, HEAD)

  eachRow((r, mid) => {
    drawInkPair(ctx, icons, r.inks, PAD + 10, mid, 30)
    const name = r.entry ? r.entry.user_event_status.best_identifier : 'No player yet'
    const others = r.tied.length ? `(and ${r.tied.length} other${r.tied.length === 1 ? '' : 's'})` : ''
    ctx.font = `400 20px ${SANS}`
    const othersW = others ? ctx.measureText(others).width + 12 : 0
    const shown = fitText(ctx, name, COLS.standing - NAME_X - 140 - othersW, `600 26px ${SANS}`)
    text(ctx, shown, NAME_X, mid, { font: `600 26px ${SANS}`, color: r.entry ? PAPER : MUTED, baseline: 'middle' })
    if (others) text(ctx, others, NAME_X + ctx.measureText(shown).width + 12, mid + 1, { font: `400 20px ${SANS}`, color: MUTED, baseline: 'middle' })
    if (!r.entry) return
    text(ctx, ordinal(r.entry.rank), COLS.standing, mid, CELL)
    text(ctx, r.entry.match_record, COLS.record, mid, { ...CELL, color: FORGE })
  })

  return finish('Highest standing on each ink pair wins its Best Of promo · others = tied with them on points')
}

// Conversion through each cut: Day 1 players, then per cut its players and
// the conversion from the stage before with its lift over the field's.
// `funnel` is conversionFunnel()'s result, `labels` the cut labels in order.
export async function renderConversionShareImage({ funnel, labels, structure, video }) {
  const { rows, field } = funnel
  const STAGE_W = 290
  const NAME_W = 420
  const { ctx, icons, W, PAD, TOP, eachRow, finish } = await startTable({ rows, video, title: 'CONVERSION', structure, top: 266, w: 56 * 2 + NAME_W + 130 + labels.length * STAGE_W })

  const NAME_X = PAD + 14 + inksWidth(rows, 30)
  // Columns hang from the right edge, so a wide video frame widens the name column.
  const DAY1_X = W - PAD - labels.length * STAGE_W
  const stageX = (i) => DAY1_X + (i + 1) * STAGE_W // right edge of the stage's block
  text(ctx, 'INK PAIR', NAME_X, TOP - 20, { ...HEAD, align: 'left' })
  text(ctx, 'DAY 1', DAY1_X, TOP - 20, HEAD)
  labels.forEach((label, i) => {
    const x = stageX(i)
    text(ctx, label.toUpperCase(), x - STAGE_W / 2 + 40, TOP - 52, { font: `600 20px ${DISPLAY}`, color: FORGE, align: 'center' })
    text(ctx, 'PLAYERS', x - 180, TOP - 20, HEAD)
    text(ctx, 'CONV. (VS FIELD)', x, TOP - 20, HEAD)
  })

  eachRow((r, mid) => {
    drawInkPair(ctx, icons, r.inks, PAD + 10, mid, 30)
    text(ctx, pairName(r.inks), NAME_X, mid, { font: `600 24px ${DISPLAY}`, baseline: 'middle' })
    text(ctx, String(r.players), DAY1_X, mid, CELL)
    r.stages.forEach((s, k) => {
      const x = stageX(k)
      text(ctx, String(s.count), x - 180, mid, CELL)
      drawConversion(ctx, s, x, mid)
    })
  })

  const fieldNote = labels.map((label, i) => `${label} ${field.stages[i].count.toLocaleString('en-US')} (${pct(field.stages[i].conversion)})`).join(' · ')
  return finish(`${field.players.toLocaleString('en-US')} decks · ${fieldNote} · 1.25× = 25% better than the field`)
}
