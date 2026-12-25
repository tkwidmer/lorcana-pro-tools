import { VercelRequest, VercelResponse } from '@vercel/node'
import { dangerouslyDeleteByTag } from '@vercel/functions'
import { requireAdmin, requireUserWithTier } from './requireAdmin.js'
import { firstValue } from './request.js'
import { discoverCandidateEvents, filterLiveCandidates } from './tournamentDiscovery.js'
import {
  listTeams,
  getTeamBySlug,
  getTeamById,
  listMembers,
  listAllMembers,
  getMemberById,
  getStandingsForPlayers,
  upsertTeam,
  upsertMember,
  deleteMember,
  dissolveTeam,
  reinstateTeam,
  listTeamsManagedBy,
  listTeamsWithManagerEmail,
  memberCounts,
  findProfileByEmail,
} from './teamsSupabase.js'
import { groupTeamEvents, lastEventOf, canEditTeam, adminOnlyFieldsSent, isValidLogoUrl, isValidSlug } from './teams.js'
import { PUBLIC_CACHE, SEARCH_MIN_CHARS, TEAMS_CACHE_TAG, fail } from './tournamentHistoryHttp.js'
import { ID_RE, teamShape, memberShape } from './tournamentHistoryShapes.js'

// The Team Tracker endpoints of api/tournament-history.ts
// (supabase/migrations/031_teams.sql, docs/agents/tournaments.md "Teams").
// `teams`, `team` and `live-majors` are public and edge-cached, the first two
// under the `teams` cache tag that every team write purges; `my-teams` needs
// a session; `admin-teams` and `admin-profile-search` are admin-only; the
// writes take an admin or the team's manager (canEditTeam in teams.ts),
// `team-reinstate` an admin.

const LIVE_CACHE = 'public, s-maxage=300, stale-while-revalidate=3600'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
// The logo check needs the project URL the public bucket is served from.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''

export async function handleTeams(_req: VercelRequest, res: VercelResponse) {
  try {
    const [teams, members] = await Promise.all([listTeams(), listAllMembers()])
    // ponytail: one standings query for every member of every team; page it per team if the directory passes a few thousand members
    const rows = await getStandingsForPlayers(Array.from(new Set(members.map((m) => m.rph_player_id))))
    const out = teams.map((t) => {
      const mine = members.filter((m) => m.team_id === t.id)
      const ids = new Set(mine.map((m) => m.rph_player_id))
      const events = groupTeamEvents(mine, rows.filter((r) => ids.has(r.rph_player_id)))
      const current = mine.filter((m) => m.left_on === null)
      return {
        ...teamShape(t),
        memberCount: current.length,
        formerCount: mine.length - current.length,
        // The current roster, so Tournament Lookup can rank every team in a
        // live event from one read.
        members: current.map((m) => ({ playerId: m.rph_player_id, playerName: m.player_name })),
        lastEvent: lastEventOf(events),
      }
    })
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    res.setHeader('Vercel-Cache-Tag', TEAMS_CACHE_TAG)
    return res.status(200).json({ teams: out })
  } catch (err) {
    return fail(res, 'teams', err, 'Failed to load teams')
  }
}

export async function handleTeam(req: VercelRequest, res: VercelResponse) {
  const slug = firstValue(req.query.slug)
  if (!isValidSlug(slug)) return res.status(400).json({ error: 'Invalid slug' })
  try {
    const team = await getTeamBySlug(slug)
    if (!team) return res.status(404).json({ error: 'Team not found' })
    const members = await listMembers(team.id)
    const rows = await getStandingsForPlayers(Array.from(new Set(members.map((m) => m.rph_player_id))))
    res.setHeader('Cache-Control', PUBLIC_CACHE)
    res.setHeader('Vercel-Cache-Tag', TEAMS_CACHE_TAG)
    return res.status(200).json({
      team: teamShape(team),
      members: members.map(memberShape),
      events: groupTeamEvents(members, rows),
    })
  } catch (err) {
    return fail(res, 'team', err, 'Failed to load team')
  }
}

export async function handleLiveMajors(_req: VercelRequest, res: VercelResponse) {
  try {
    const live = filterLiveCandidates(await discoverCandidateEvents(), new Date())
    res.setHeader('Cache-Control', LIVE_CACHE)
    return res.status(200).json({
      events: live.map((e) => ({
        eventId: String(e.id),
        name: e.name,
        label: e.label,
        storeName: e.store?.name ?? null,
        startDatetime: e.start_datetime,
        displayStatus: e.display_status,
        playerCount: Math.max(e.registered_user_count ?? 0, e.starting_player_count ?? 0),
      })),
    })
  } catch (err) {
    return fail(res, 'live-majors', err, 'Failed to discover live events from Ravensburger Play Hub', 502)
  }
}

export async function handleMyTeams(req: VercelRequest, res: VercelResponse) {
  const user = await requireUserWithTier(req, res)
  if (!user) return
  try {
    return res.status(200).json({ admin: user.isAdmin, teams: await listTeamsManagedBy(user.id) })
  } catch (err) {
    return fail(res, 'my-teams', err, 'Failed to load your teams')
  }
}

export async function handleAdminTeams(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return
  try {
    const [teams, counts] = await Promise.all([listTeamsWithManagerEmail(), memberCounts()])
    return res.status(200).json({
      teams: teams.map((t) => ({
        ...teamShape(t),
        managerUserId: t.manager_user_id,
        managerEmail: t.manager_email,
        ...(counts.get(t.id) ?? { current: 0, former: 0 }),
      })),
    })
  } catch (err) {
    return fail(res, 'admin-teams', err, 'Failed to load teams')
  }
}

export async function handleAdminProfileSearch(req: VercelRequest, res: VercelResponse) {
  if (!(await requireAdmin(req, res))) return
  const q = firstValue(req.query.q)?.trim()
  if (!q || q.length < SEARCH_MIN_CHARS) return res.status(200).json({ profiles: [] })
  try {
    return res.status(200).json({ profiles: await findProfileByEmail(q) })
  } catch (err) {
    return fail(res, 'admin-profile-search', err, 'Failed to search users')
  }
}

// Loads the team and applies canEditTeam, writing 400/401/403/404/409
// itself; returns the caller and the team when the write may proceed.
async function loadEditableTeam(req: VercelRequest, res: VercelResponse, teamId: unknown, action: 'write' | 'reinstate') {
  const user = await requireUserWithTier(req, res)
  if (!user) return null
  if (typeof teamId !== 'string' || !UUID_RE.test(teamId)) {
    res.status(400).json({ error: 'Invalid team id' })
    return null
  }
  const team = await getTeamById(teamId)
  if (!team) {
    res.status(404).json({ error: 'Team not found' })
    return null
  }
  const verdict = canEditTeam(user, team, action)
  if (verdict === 'forbidden') {
    res.status(403).json({ error: "Only this team's manager or an admin can do that" })
    return null
  }
  if (verdict === 'disbanded') {
    res.status(409).json({ error: 'Team is disbanded' })
    return null
  }
  return { user, team }
}

const isUniqueViolation = (err: unknown) => (err as { code?: string } | null)?.code === '23505'

export async function handleTeamSave(req: VercelRequest, res: VercelResponse) {
  const body = req.body ?? {}
  const { id, slug, name, url, logoUrl, managerUserId } = body
  if (typeof name !== 'string' || name.trim().length < 1 || name.length > 80) {
    return res.status(400).json({ error: 'Name must be 1–80 characters' })
  }
  if (url != null && url !== '' && !/^https?:\/\//.test(url)) return res.status(400).json({ error: 'Link must start with http' })
  if (logoUrl != null && logoUrl !== '' && !isValidLogoUrl(logoUrl, SUPABASE_URL)) {
    return res.status(400).json({ error: 'Logo must be an uploaded file' })
  }
  if (managerUserId != null && !UUID_RE.test(managerUserId)) return res.status(400).json({ error: 'Invalid manager' })
  const patch = { name: name.trim(), url: url || null, logo_url: logoUrl || null }
  try {
    if (!id) {
      if (!(await requireAdmin(req, res))) return
      if (!isValidSlug(slug)) return res.status(400).json({ error: 'Slug must be 2–48 lowercase letters, digits and hyphens' })
      const row = await upsertTeam({ ...patch, slug, manager_user_id: managerUserId ?? null })
      await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
      return res.status(200).json({ team: teamShape(row) })
    }
    const ctx = await loadEditableTeam(req, res, id, 'write')
    if (!ctx) return
    if (!ctx.user.isAdmin && adminOnlyFieldsSent(body)) {
      return res.status(403).json({ error: 'Only an admin can change the slug or manager' })
    }
    if (slug !== undefined && !isValidSlug(slug)) return res.status(400).json({ error: 'Invalid slug' })
    const row = await upsertTeam({
      id,
      ...patch,
      ...(slug !== undefined && { slug }),
      ...(managerUserId !== undefined && { manager_user_id: managerUserId }),
    })
    await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
    return res.status(200).json({ team: teamShape(row) })
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'That slug is taken' })
    return fail(res, 'team-save', err, 'Failed to save team')
  }
}

export async function handleTeamMemberSave(req: VercelRequest, res: VercelResponse) {
  const { id, teamId, playerId, playerName, joinedOn, leftOn } = req.body ?? {}
  if (typeof playerId !== 'string' || !ID_RE.test(playerId)) return res.status(400).json({ error: 'Invalid playerId' })
  if (typeof playerName !== 'string' || !playerName.trim()) return res.status(400).json({ error: 'playerName required' })
  // joinedOn may be empty: an unknown start counts from the beginning of the archive.
  if (joinedOn != null && joinedOn !== '' && (typeof joinedOn !== 'string' || !DATE_RE.test(joinedOn))) {
    return res.status(400).json({ error: 'joinedOn must be yyyy-mm-dd' })
  }
  if (leftOn != null && leftOn !== '' && (typeof leftOn !== 'string' || !DATE_RE.test(leftOn))) {
    return res.status(400).json({ error: 'leftOn must be yyyy-mm-dd' })
  }
  if (joinedOn && leftOn && leftOn < joinedOn) return res.status(400).json({ error: 'leftOn is before joinedOn' })
  // No future dates: dissolve_team() closes open rows on today's date, and a
  // membership nobody has yet would make the client and server disagree.
  const today = new Date().toISOString().slice(0, 10)
  if ((joinedOn && joinedOn > today) || (leftOn && leftOn > today)) return res.status(400).json({ error: 'Dates cannot be in the future' })
  if (id !== undefined && (typeof id !== 'string' || !UUID_RE.test(id))) return res.status(400).json({ error: 'Invalid id' })
  const ctx = await loadEditableTeam(req, res, teamId, 'write')
  if (!ctx) return
  try {
    if (id) {
      const existing = await getMemberById(id)
      if (!existing || existing.team_id !== teamId) return res.status(404).json({ error: 'Member not found' })
    }
    const row = await upsertMember({
      ...(id && { id }),
      team_id: teamId,
      rph_player_id: playerId,
      player_name: playerName.trim(),
      joined_on: joinedOn || null,
      left_on: leftOn || null,
    })
    await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
    return res.status(200).json({ member: memberShape(row) })
  } catch (err) {
    if (isUniqueViolation(err)) return res.status(409).json({ error: 'Already on this team' })
    return fail(res, 'team-member-save', err, 'Failed to save member')
  }
}

export async function handleTeamMemberDelete(req: VercelRequest, res: VercelResponse) {
  const { id } = req.body ?? {}
  if (typeof id !== 'string' || !UUID_RE.test(id)) return res.status(400).json({ error: 'Invalid id' })
  try {
    const existing = await getMemberById(id)
    if (!existing) return res.status(404).json({ error: 'Member not found' })
    const ctx = await loadEditableTeam(req, res, existing.team_id, 'write')
    if (!ctx) return
    await deleteMember(id)
    await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
    return res.status(200).json({ ok: true })
  } catch (err) {
    return fail(res, 'team-member-delete', err, 'Failed to delete member')
  }
}

export async function handleTeamDissolve(req: VercelRequest, res: VercelResponse) {
  const ctx = await loadEditableTeam(req, res, req.body?.id, 'write')
  if (!ctx) return
  try {
    const disbandedOn = await dissolveTeam(ctx.team.id)
    await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
    return res.status(200).json({ disbandedOn })
  } catch (err) {
    // P0003: dissolve_team() found it already disbanded (a race with another editor).
    if ((err as { code?: string } | null)?.code === 'P0003') return res.status(409).json({ error: 'Team is disbanded' })
    return fail(res, 'team-dissolve', err, 'Failed to dissolve team')
  }
}

export async function handleTeamReinstate(req: VercelRequest, res: VercelResponse) {
  const ctx = await loadEditableTeam(req, res, req.body?.id, 'reinstate')
  if (!ctx) return
  if (!ctx.team.disbanded_on) return res.status(409).json({ error: 'Team is not disbanded' })
  try {
    const reopened = await reinstateTeam(ctx.team.id)
    await dangerouslyDeleteByTag(TEAMS_CACHE_TAG)
    return res.status(200).json({ reopened })
  } catch (err) {
    return fail(res, 'team-reinstate', err, 'Failed to reinstate team')
  }
}
