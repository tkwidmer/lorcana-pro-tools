import { VercelRequest, VercelResponse } from '@vercel/node'
import { firstValue } from './_lib/request.js'
import type { Handler } from './_lib/tournamentHistoryHttp.js'
import {
  handlePlayerHistory,
  handleHeadToHead,
  handleSearchPlayers,
  handleEvents,
  handleEvent,
  handleEventMatches,
  handleEventPlayer,
  handlePlayer,
  handleRatings,
  handleRatingsBefore,
  handleDisqualifiedPlayers,
  handleQualifications,
  handlePairingBadges,
} from './_lib/tournamentHistoryArchiveHandlers.js'
import {
  handleImport,
  handleRecomputeRatings,
  handleInkPairs,
  handleBestOfPrizing,
  handleDisqualify,
  handleRecentImports,
  handleSuggestedImports,
} from './_lib/tournamentHistoryAdminHandlers.js'
import {
  handleTeams,
  handleTeam,
  handleLiveMajors,
  handleMyTeams,
  handleAdminTeams,
  handleAdminProfileSearch,
  handleTeamSave,
  handleTeamMemberSave,
  handleTeamMemberDelete,
  handleTeamDissolve,
  handleTeamReinstate,
} from './_lib/tournamentHistoryTeamHandlers.js'

// Single consolidated route for the caster-history archive of imported RPH
// major events (see supabase/migrations/008_tournament_history.sql) and the
// Team Tracker, dispatched by `?endpoint=`. The handlers live in
// api/_lib/tournamentHistory{Archive,Admin,Team}Handlers.ts; this file only
// picks one, by endpoint and method.
//
// Auth is each handler's first step. The archive reads (`events`, `event`,
// `event-matches`, `event-player`, `player`, `player-history`,
// `head-to-head`, `search-players`, `ratings`, `ratings-before`, `disqualified-players`,
// `qualifications`) are public and edge-cached — the data only changes on an
// admin write, so the cache is the abuse/cost control. `import`, `ink-pairs`,
// `best-of-prizing`, `disqualify`, `recent-imports` and `suggested-imports`
// are admin-only; `recompute-ratings` takes an admin session or the
// CRON_SECRET bearer; `pairing-badges` needs any signed-in session.
//
// Team Tracker: `teams`, `team` and `live-majors` are public and edge-cached;
// `my-teams` needs a session; `admin-teams` and `admin-profile-search` are
// admin-only; `team-save`, `team-member-save`, `team-member-delete` and
// `team-dissolve` take an admin or the team's manager, `team-reinstate` an
// admin.

const POST_ENDPOINTS: Record<string, Handler> = {
  'import': handleImport,
  'recompute-ratings': handleRecomputeRatings,
  'ink-pairs': handleInkPairs,
  'best-of-prizing': handleBestOfPrizing,
  'disqualify': handleDisqualify,
  'team-save': handleTeamSave,
  'team-member-save': handleTeamMemberSave,
  'team-member-delete': handleTeamMemberDelete,
  'team-dissolve': handleTeamDissolve,
  'team-reinstate': handleTeamReinstate,
}

const GET_ENDPOINTS: Record<string, Handler> = {
  'player-history': handlePlayerHistory,
  'head-to-head': handleHeadToHead,
  'search-players': handleSearchPlayers,
  'recent-imports': handleRecentImports,
  'pairing-badges': handlePairingBadges,
  'suggested-imports': handleSuggestedImports,
  'events': handleEvents,
  'event': handleEvent,
  'event-matches': handleEventMatches,
  'event-player': handleEventPlayer,
  'player': handlePlayer,
  'ratings': handleRatings,
  'ratings-before': handleRatingsBefore,
  'disqualified-players': handleDisqualifiedPlayers,
  'qualifications': handleQualifications,
  'teams': handleTeams,
  'team': handleTeam,
  'live-majors': handleLiveMajors,
  'my-teams': handleMyTeams,
  'admin-teams': handleAdminTeams,
  'admin-profile-search': handleAdminProfileSearch,
}

// Object.hasOwn, so `constructor` and the like are unknown endpoints rather
// than inherited functions.
const pick = (endpoints: Record<string, Handler>, endpoint: string | undefined) =>
  endpoint && Object.hasOwn(endpoints, endpoint) ? endpoints[endpoint] : undefined

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const endpoint = firstValue(req.query.endpoint)

  const post = pick(POST_ENDPOINTS, endpoint)
  if (post) {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST')
      return res.status(405).json({ error: 'Method not allowed' })
    }
    return post(req, res)
  }

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const get = pick(GET_ENDPOINTS, endpoint)
  if (!get) return res.status(400).json({ error: 'Missing or invalid endpoint param' })
  return get(req, res)
}
