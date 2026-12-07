import { FORGE, PAPER, MUTED, DISPLAY, SANS, CAM, frame, newCanvas, loadAssets, loadImage, text, fitText, drawHeader, drawFooter, drawInks, roundRect } from './shareBrand'

// Confetti at fixed spots along the edges, as fractions of the frame: [x, y, color, degrees].
const CONFETTI = [
  [0.05, 0.12, FORGE, 20], [0.14, 0.9, '#fcd34d', -30], [0.24, 0.08, PAPER, 45], [0.35, 0.92, FORGE, 10],
  [0.46, 0.1, '#fde68a', -15], [0.57, 0.91, FORGE, 35], [0.67, 0.09, PAPER, -40], [0.76, 0.89, '#fcd34d', 25],
  [0.86, 0.13, FORGE, -20], [0.93, 0.5, '#fde68a', 50], [0.96, 0.27, FORGE, -10], [0.04, 0.6, '#fcd34d', 15],
]

// The player card (or a trophy disc) with a gold ring, centred on (cx, cy), `h` tall.
function drawPortrait(ctx, photo, cx, cy, h) {
  ctx.save()
  ctx.shadowColor = 'rgba(214,162,74,0.7)'
  ctx.shadowBlur = 60
  ctx.strokeStyle = FORGE
  ctx.lineWidth = 10
  if (photo) {
    const w = (h * photo.width) / photo.height
    ctx.translate(cx, cy)
    ctx.rotate(-0.035)
    roundRect(ctx, -w / 2, -h / 2, w, h, 12)
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.clip()
    ctx.drawImage(photo, -w / 2, -h / 2, w, h)
  } else {
    ctx.beginPath()
    ctx.arc(cx, cy, h / 2, 0, Math.PI * 2)
    ctx.stroke()
    ctx.shadowBlur = 0
    text(ctx, '🏆', cx, cy, { font: `${h * 0.5}px ${SANS}`, align: 'center', baseline: 'middle' })
  }
  ctx.restore()
}

// Title, name, the Final and the decks, from (x, y) down; `align` left or center.
function drawCaption(ctx, icons, { title, name, score, opponent, decks }, x, y, maxW, align) {
  ctx.letterSpacing = '8px'
  text(ctx, fitText(ctx, `🏆 ${title.toUpperCase()}`, maxW, `600 30px ${DISPLAY}`), x, y, { font: `600 30px ${DISPLAY}`, color: FORGE, align })
  ctx.letterSpacing = '0px'
  let size = 120
  ctx.font = `700 ${size}px ${DISPLAY}`
  while (size > 56 && ctx.measureText(name.toUpperCase()).width > maxW) ctx.font = `700 ${(size -= 4)}px ${DISPLAY}`
  text(ctx, fitText(ctx, name.toUpperCase(), maxW, `700 ${size}px ${DISPLAY}`), x, y + 24 + size, { font: `700 ${size}px ${DISPLAY}`, align })
  const yFinal = y + size + 90
  text(ctx, fitText(ctx, `Won the Final ${score} against ${opponent}`, maxW, `400 36px ${SANS}`), x, yFinal, { font: `400 36px ${SANS}`, color: PAPER, alpha: 0.85, align })
  // Every deck on one row: label, its ink icons, a gap, the next.
  const shown = decks.filter((d) => d.inks.length)
  ctx.font = `400 32px ${SANS}`
  const widths = shown.map((d) => ctx.measureText(d.label).width + 16 + d.inks.length * 48 - 4)
  const rowW = widths.reduce((a, w) => a + w, 0) + 40 * (shown.length - 1)
  let left = align === 'center' ? x - rowW / 2 : x
  shown.forEach((d, i) => {
    const labelW = ctx.measureText(d.label).width
    text(ctx, d.label, left, yFinal + 66, { font: `400 32px ${SANS}`, color: MUTED })
    drawInks(ctx, icons, d.inks, left + labelW + 16, yFinal + 56, 44)
    left += widths[i] + 40
  })
}

// The champion banner as a share image: 4:5 with the card above the name, or
// 16:9 with the card left and the webcam corner kept clear.
export async function renderChampionShareImage({ title, name, photo, score, opponent, decks, url, video }) {
  const [{ icons, mark }, img] = await Promise.all([loadAssets(decks.map((d) => d.inks)), photo ? loadImage(photo) : null])
  const { W, H, dpr, cam } = video ? frame(true, 1920, 0) : frame(false, 1080, 1350)
  const { canvas, ctx } = newCanvas(W, H, dpr)
  const pad = 48
  const caption = { title, name, score, opponent, decks }

  const [gx, gy] = video ? [W * 0.27, H * 0.42] : [W / 2, H * 0.36]
  const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, W * 0.6)
  glow.addColorStop(0, 'rgba(181,131,42,0.5)')
  glow.addColorStop(1, 'rgba(181,131,42,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  for (const [fx, fy, color, deg] of CONFETTI) {
    if (video && fx > 1 - CAM && fy > 1 - CAM) continue
    ctx.save()
    ctx.translate(fx * W, fy * H)
    ctx.rotate((deg * Math.PI) / 180)
    ctx.globalAlpha = 0.85
    ctx.fillStyle = color
    ctx.fillRect(-6, -12, 12, 24)
    ctx.restore()
  }

  drawHeader(ctx, W, pad, { mark, title: 'CONGRATULATIONS' })
  if (video) {
    const bandTop = H - cam.h
    drawPortrait(ctx, img, W * 0.27, (180 + bandTop) / 2, img ? 560 : 380)
    drawCaption(ctx, icons, caption, W * 0.47, 330, W * 0.5 - pad, 'left')
  } else {
    drawPortrait(ctx, img, W / 2, 500, img ? 620 : 380)
    drawCaption(ctx, icons, caption, W / 2, 900, W - pad * 2, 'center')
  }
  drawFooter(ctx, W, H, pad, { note: 'Tournament tools for Disney Lorcana', url, cam })
  return canvas
}
