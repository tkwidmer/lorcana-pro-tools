import { Link } from 'react-router-dom'
import { InkIcons } from './InkIcons'
import { ShareDownloadLink } from './ShareDownloadLink'
import { renderChampionShareImage } from '../lib/championShareImage'

// Confetti: fixed spots along the edges, so it renders the same every time and never covers text.
const CONFETTI = [
  [4, 8, 'bg-forge', 20], [12, 90, 'bg-amber-300', -30], [22, 5, 'bg-on-ink', 45], [33, 92, 'bg-forge', 10],
  [44, 6, 'bg-amber-200', -15], [56, 91, 'bg-forge', 35], [66, 7, 'bg-on-ink', -40], [75, 89, 'bg-amber-300', 25],
  [84, 10, 'bg-forge', -20], [90, 50, 'bg-amber-200', 50], [96, 25, 'bg-forge', -10], [95, 78, 'bg-amber-300', 15],
]

// An event's winner, once its Final is reported (finalResult()): their photo
// (or a trophy), name, the Final's score and their deck's inks, with the
// same as a share image whose footer links `shareUrl`. `decks` is [{ label, inks }].
export function ChampionBanner({ title, name, href, photo, score, opponent, decks, shareUrl, shareFilename }) {
  return (
    <div className="mb-6 space-y-2">
      <div className="relative overflow-hidden rounded-lg bg-ink text-on-ink ring-1 ring-forge/60">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_50%,rgba(181,131,42,0.45),transparent_60%)]" aria-hidden="true" />
        {CONFETTI.map(([left, top, color, rotate], i) => (
          <span key={i} aria-hidden="true" className={`absolute h-3 w-1.5 rounded-sm opacity-80 ${color} ${top > 80 ? 'hidden sm:block' : ''}`}
            style={{ left: `${left}%`, top: `${top}%`, transform: `rotate(${rotate}deg)` }} />
        ))}
        <div className="relative flex flex-col sm:flex-row items-center gap-6 sm:gap-10 px-6 py-6 sm:px-10">
          {photo
            ? <img src={photo} alt={name} className="h-56 rounded-lg ring-4 ring-forge shadow-[0_0_40px_rgba(181,131,42,0.6)] -rotate-2" />
            : <div aria-hidden="true" className="grid place-items-center h-32 w-32 shrink-0 rounded-full ring-4 ring-forge shadow-[0_0_40px_rgba(181,131,42,0.6)] text-6xl">🏆</div>}
          <div className="text-center sm:text-left">
            <div className="font-display uppercase tracking-[0.3em] text-forge text-sm">🏆 {title}</div>
            <Link to={href} className="block font-display uppercase tracking-wide text-5xl sm:text-6xl leading-none mt-2 hover:text-forge">{name}</Link>
            <p className="mt-4 text-on-ink/80">Won the Final {score} against {opponent}</p>
            <p className="mt-2 flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-1 text-on-ink/80">
              {decks.filter((d) => d.inks.length).map((d) => (
                <span key={d.label} className="flex items-center gap-2">{d.label} <InkIcons colors={d.inks} size={20} /></span>
              ))}
            </p>
          </div>
        </div>
      </div>
      <ShareDownloadLink filename={shareFilename}
        render={(video) => renderChampionShareImage({ title, name, photo, score, opponent, decks, url: shareUrl, video })} />
    </div>
  )
}
