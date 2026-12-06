import { Link } from 'react-router-dom'
import { isSupporterPath, METAFY_URL } from '../lib/access'
import { SECTIONS } from '../lib/siteSections'
import { ToolIcon } from '../components/ToolIcon'
import { CURRENT_DLC, dlcActive } from '../lib/dlcHub'
import { Badge } from '../components/ui/Badge'

const SUBSTACK_URL = 'https://inkbornforge.substack.com'
// The Worlds 2026 Hub banner shows for the championship week only (checked
// when the app loads).
const SHOW_WORLDS_BANNER = Date.now() < Date.parse('2026-12-11T18:00:00Z')
// The DLC Hub banner shows on the DLC's days (CURRENT_DLC), checked when the app loads.
const SHOW_DLC_BANNER = dlcActive(CURRENT_DLC, new Date())

const CARD = 'group flex flex-col gap-3 bg-white border border-gray-200 border-b-[3px] rounded-lg p-5 hover:border-gray-900 transition-colors'

function ToolCardBody({ tool, external }) {
  return (
    <>
      <div className="flex items-center gap-3">
        <span className="h-9 w-9 shrink-0 grid place-items-center rounded bg-gray-900 text-white">
          <ToolIcon name={tool.icon} />
        </span>
        <h3 className="font-display text-base font-medium uppercase tracking-wide leading-tight text-gray-900 group-hover:underline">
          {tool.name}{external && ' ↗'}
        </h3>
        {tool.path && isSupporterPath(tool.path) && <Badge className="ml-auto">Supporters</Badge>}
      </div>
      <p className="text-sm text-gray-500 leading-relaxed">{tool.description}</p>
    </>
  )
}

function ToolCard({ tool }) {
  if (tool.href) {
    return (
      <a href={tool.href} target="_blank" rel="noopener noreferrer" className={CARD}>
        <ToolCardBody tool={tool} external />
      </a>
    )
  }
  return (
    <Link to={tool.path} className={CARD}>
      <ToolCardBody tool={tool} />
    </Link>
  )
}

// The sub-link sits outside the main link — anchors can't nest.
function PromoCard({ icon, title, body, cta, subLink, ...linkProps }) {
  const Tag = linkProps.to ? Link : 'a'
  return (
    <div className="flex flex-col bg-white border border-gray-200 rounded-lg hover:border-gray-900 transition-colors">
      <Tag
        {...linkProps}
        className="group flex flex-col sm:flex-row items-start sm:items-center gap-4 px-6 py-5"
      >
        <span className="h-10 w-10 shrink-0 grid place-items-center rounded bg-ink">
          <img src={icon} alt="" className="h-5 w-auto" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-gray-900">{title}</span>
          <span className="block text-sm text-gray-500 mt-0.5">{body}</span>
        </span>
        <span className="sm:ml-auto shrink-0 font-display text-sm uppercase tracking-wider text-forge-ink group-hover:underline">
          {cta} →
        </span>
      </Tag>
      {subLink && (
        <Link
          to={subLink.to}
          className="border-t border-gray-200 px-6 py-2 text-sm text-gray-500 hover:text-gray-900 hover:underline"
        >
          {subLink.label}
        </Link>
      )}
    </div>
  )
}

export function HomePage() {
  return (
    <div className="w-full px-6 py-8 flex flex-col gap-12">
      <div>
        {SHOW_WORLDS_BANNER && (
          <Link
            to="/worlds"
            className="group mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg bg-ink text-on-ink px-6 py-4"
          >
            <span className="h-9 w-9 shrink-0 grid place-items-center rounded bg-forge text-on-forge">
              <ToolIcon name="globe" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg uppercase tracking-wide">Worlds 2026 is this weekend</span>
              <span className="block text-sm opacity-80">Live standings, all 38 players' Core, Infinity and Super Sealed decklists, and the meta by format.</span>
            </span>
            <span className="sm:ml-auto shrink-0 font-display text-sm uppercase tracking-wider text-forge group-hover:underline">
              Open the Worlds Hub →
            </span>
          </Link>
        )}
        {SHOW_DLC_BANNER && (
          <Link
            to="/dlc"
            className="group mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg bg-ink text-on-ink px-6 py-4"
          >
            <span className="h-9 w-9 shrink-0 grid place-items-center rounded bg-forge text-on-forge">
              <ToolIcon name="trophy" />
            </span>
            <span className="min-w-0">
              <span className="block font-display text-lg uppercase tracking-wide">{CURRENT_DLC.name} is live</span>
              <span className="block text-sm opacity-80">Standings, pairings, brackets and the meta for {CURRENT_DLC.events.map((e) => e.label).join(', ')}.</span>
            </span>
            <span className="sm:ml-auto shrink-0 font-display text-sm uppercase tracking-wider text-forge group-hover:underline">
              Open the DLC Hub →
            </span>
          </Link>
        )}
        <img
          src="/inkborn_forge_substack_header.png"
          alt="InkbornForge — Hone Your Approach, Sharpen Your Play"
          className="brand-banner w-full h-auto rounded-lg border border-gray-200"
        />
        <p className="text-gray-500 mt-4">
          A growing suite of tools for Disney Lorcana players.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        <PromoCard
          href={METAFY_URL}
          target="_blank"
          rel="noopener noreferrer"
          icon="/metafy-icon.svg"
          title="Become a Metafy supporter"
          body="Unlock deck insights, game scouting, analytics, and more supporter-only tools."
          cta="Support us"
          subLink={{ to: '/settings', label: 'Already a member? Link your Metafy account in Settings →' }}
        />
        <PromoCard
          href={SUBSTACK_URL}
          target="_blank"
          rel="noopener noreferrer"
          icon="/substack-icon.svg"
          title="Join us on Substack"
          body="Strategy articles, tool updates, and Lorcana news — straight to your inbox."
          cta="Subscribe"
        />
        <PromoCard
          to="/extension"
          icon="/inkborn_forge_mark_64.png"
          title="Get the InkbornForge Chrome extension"
          body="Capture live duels.ink games and export inkDecks pages to JSON in one click."
          cta="Download"
        />
      </div>

      {SECTIONS.map(section => (
        <section key={section.title}>
          <div className="flex items-baseline gap-3 border-b-2 border-gray-900 pb-2 mb-5">
            <h2 className="font-display text-xl font-medium uppercase tracking-wide text-gray-900">
              {section.title}
            </h2>
            <span className="text-sm text-gray-500">
              {section.tools.length} {section.tools.length === 1 ? 'tool' : 'tools'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
            {section.tools.map(tool => (
              <ToolCard key={tool.path || tool.href} tool={tool} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
