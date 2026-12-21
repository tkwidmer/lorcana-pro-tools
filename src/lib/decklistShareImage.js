// A pasted decklist (Decklist Inspector) as a share image in the InkbornForge
// brand: every card's art with its cost and count, the type counts and the
// cost curve. Social (4:5): stats and curve above the grid. Video (16:9): the
// grid across the top, stats and curve in the band left of the webcam.
import { frame, loadAssets, newCanvas, drawHeader, drawFooter } from './shareBrand'
import { gridFit, loadCardImage, drawStat, drawCurve, drawCard, deckStats } from './coconutShareImage'

const PAD = 56
const TOP = 184
const GAP = 8
const CARD = 1.4 // card height / width

// entries: [{ fullName, name, cost, type, color, qty, imageUrl, inkwell }]
export async function generateDecklistShareImage({ deckName, entries, video }) {
  const sorted = [...entries].sort((a, b) => (a.cost - b.cost) || a.fullName.localeCompare(b.fullName))
  const { stats, curve } = deckStats(sorted)
  const [{ mark }, ...images] = await Promise.all([loadAssets([]), ...sorted.map(e => loadCardImage(e.imageUrl))])

  const { W, H, dpr, cam } = frame(video, video ? 1920 : 1200, 0)
  const { canvas, ctx } = newCanvas(W, H, dpr)
  drawHeader(ctx, W, PAD, { mark, title: 'DECKLIST', name: deckName, line: `${stats[0][1]} cards` })

  let gridTop = TOP
  let gridBottom = H - 110
  if (video) {
    const band = H - cam.h
    gridBottom = band - 24
    stats.forEach(([label, value], i) => drawStat(ctx, PAD + i * 150, band + 170, value, label))
    drawCurve(ctx, W - cam.w - PAD - 380, band + 110, 380, 120, curve)
  } else {
    const statW = (W - PAD * 2) * 0.6
    stats.forEach(([label, value], i) => drawStat(ctx, PAD + i * (statW / stats.length), TOP + 50, value, label))
    drawCurve(ctx, PAD + statW + 24, TOP, W - PAD * 2 - statW - 24, 100, curve)
    gridTop = TOP + 132
  }

  const areaW = W - PAD * 2
  const fit = gridFit(sorted.length, areaW, gridBottom - gridTop, GAP, CARD)
  const gx = PAD + (areaW - fit.cols * (fit.cellW + GAP) + GAP) / 2 // centered when height limits the cells
  sorted.forEach((entry, i) => {
    drawCard(ctx, images[i], entry, gx + (i % fit.cols) * (fit.cellW + GAP), gridTop + Math.floor(i / fit.cols) * (fit.cellH + GAP), fit.cellW, fit.cellH)
  })
  drawFooter(ctx, W, H, PAD, { note: 'Made with the InkbornForge Decklist Inspector', url: 'inkbornforge.com/decklist-inspector', cam })
  return canvas
}
