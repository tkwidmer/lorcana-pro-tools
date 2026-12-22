// Everything analytics lives here (Vercel Web Analytics, anonymous). Event data
// holds only fixed strings, and every URL sent is a route pattern.
import { track } from '@vercel/analytics'
import { matchRoutes } from 'react-router-dom'

let tier = 'anon'

// <Analytics beforeSend>: returns null to drop the event (the OBS views).
export function scrubEvent(event, routes) {
  const { origin, pathname } = new URL(event.url)
  const pattern = matchRoutes(routes, pathname)?.at(-1).route.path ?? '/404'
  if (pattern === '/decklist-inspector/overlay' || pattern.startsWith('/stream-overlay/')) return null
  return { ...event, url: origin + pattern }
}

export function tierLabel(user, profileTier) {
  if (!user) return 'anon'
  return profileTier === 'supporter' || profileTier === 'admin' ? 'supporter' : 'signed-in'
}

export function setUsageTier(label) {
  tier = label
}

export function trackUsage(name, data) {
  track(name, { ...data, tier })
}
