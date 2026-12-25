// Where a player stands against a cut, from the standings alone: a points
// cutoff (a DLC's Day 2), the projected top cut and the ID call, and how the
// cut fell once the bracket is paired (pure).
export function analyzeAdvancement(playerEntry, structure) {
  if (!playerEntry || structure?.advancementRequirement?.type !== 'points') return null

  const { advancementRequirement, phaseRoundsRemaining } = structure
  const { value, nextPhaseName } = advancementRequirement
  const type = 'points'
  const myPoints = playerEntry.match_points
  const maxPossible = myPoints + phaseRoundsRemaining * 3
  if (myPoints >= value) {
    return { status: 'secured', nextPhaseName, value, type }
  }
  if (maxPossible < value) {
    return { status: 'eliminated', nextPhaseName, value, type }
  }
  const winsNeeded = Math.ceil((value - myPoints) / 3)
  return { status: 'possible', nextPhaseName, value, type, winsNeeded, pointsNeeded: value - myPoints }
}

const isActive = (e) => e.user_event_status?.registration_status !== 'DROPPED'

// Where the top cut will land after the remaining Swiss rounds, from the
// current match-point distribution: each remaining round splits every point
// group in half (Swiss pairs within groups). `lockPoints` is the lowest total
// that fits entirely inside the cut; `bubblePoints` is the total the cut line
// falls in, with how many of its `bubblePlayers` get the remaining `bubbleSpots`.
// ponytail: ignores draws and the odd-player bye; a Monte Carlo of the same
// Swiss agrees within a fraction of a seat.
export function projectCut(allStandings, topCutSize, swissRoundsRemaining) {
  let dist = new Map()
  for (const e of allStandings.filter(isActive)) {
    dist.set(e.match_points, (dist.get(e.match_points) ?? 0) + 1)
  }
  for (let r = 0; r < swissRoundsRemaining; r++) {
    const next = new Map()
    for (const [p, n] of dist) {
      next.set(p, (next.get(p) ?? 0) + n / 2)
      next.set(p + 3, (next.get(p + 3) ?? 0) + n / 2)
    }
    dist = next
  }
  let above = 0
  let lockPoints = null
  let bubble = null
  for (const p of [...dist.keys()].sort((a, b) => b - a)) {
    const n = dist.get(p)
    if (above + n <= topCutSize) lockPoints = p
    else if (!bubble) bubble = { points: p, spots: topCutSize - above, players: n }
    above += n
  }
  return {
    lockPoints,
    bubblePoints: bubble?.points ?? null,
    bubbleSpots: bubble ? Math.round(bubble.spots) : null,
    bubblePlayers: bubble ? Math.round(bubble.players) : null,
  }
}

// How the top cut fell, for one player, once the bracket is paired:
// `swissStandings` is the final Swiss order (liveStandings() over the Swiss
// matches) and `bracketIds` the player ids in the elimination matches. The cut
// line is the fewest points that got in; `cleanPoints` is the fewest points at
// which nobody missed (null when even the top group lost someone).
// ponytail: a player who dropped at the cut line's points counts as missing it.
export function cutResult(playerId, swissStandings, bracketIds) {
  const id = String(playerId)
  const seed = swissStandings.findIndex((e) => String(e.player.id) === id) + 1
  const made = swissStandings.filter((e) => bracketIds.has(String(e.player.id)))
  if (!seed || !made.length) return null
  const cutPoints = Math.min(...made.map((e) => e.match_points))
  const atCutIn = made.filter((e) => e.match_points === cutPoints).length
  const atCutTotal = swissStandings.filter((e) => e.match_points === cutPoints).length
  const above = made.map((e) => e.match_points).filter((pts) => pts > cutPoints)
  return {
    made: bracketIds.has(id),
    seed,
    points: swissStandings[seed - 1].match_points,
    cutSize: made.length,
    cutPoints,
    atCutIn,
    atCutTotal,
    cleanPoints: atCutIn === atCutTotal ? cutPoints : above.length ? Math.min(...above) : null,
  }
}

// Top-cut outlook for one player given the standings after the last complete
// Swiss round and the rounds still to play (`swissRoundsRemaining` counts the
// round in progress). Exact where it can be: `locked` means fewer than
// `topCutSize` others can still reach my points; `eliminated` means that many
// are already beyond my best finish. In the final round the ID question is
// answered by counting who could end above my points + 1: `safe` if even all
// of them winning leaves me in, `borderline` if that needs about half of
// those still tied with me to lose, `danger` otherwise. Earlier rounds are
// `contending`, with the projected cut and the wins it takes to reach it.
export function analyzeId(playerEntry, allStandings, structure) {
  if (!playerEntry || !allStandings || !structure?.topCutSize || structure.isElimination) return null

  const { topCutSize, swissRoundsRemaining } = structure
  const myPoints = playerEntry.match_points
  const others = allStandings.filter((e) => e.id !== playerEntry.id && isActive(e))
  const maxGain = swissRoundsRemaining * 3

  const canCatchMe = others.filter((e) => e.match_points + maxGain >= myPoints).length
  const beyondReach = others.filter((e) => e.match_points > myPoints + maxGain).length

  let status
  if (canCatchMe < topCutSize) {
    status = 'locked'
  } else if (beyondReach >= topCutSize) {
    status = 'eliminated'
  } else if (swissRoundsRemaining === 1) {
    const afterId = myPoints + 1
    const aboveAfterId = others.filter((e) => e.match_points > afterId).length
    const passOnWin = others.filter((e) => e.match_points <= afterId && e.match_points + 3 > afterId).length
    if (aboveAfterId + passOnWin < topCutSize) status = 'safe'
    else if (aboveAfterId + Math.ceil(passOnWin / 2) < topCutSize) status = 'borderline'
    else status = 'danger'
  } else {
    status = 'contending'
  }

  const projection = projectCut(allStandings, topCutSize, swissRoundsRemaining)
  const winsTo = (pts) => (pts === null ? null : Math.max(0, Math.ceil((pts - myPoints) / 3)))

  return {
    status,
    myRank: playerEntry.rank,
    topCutSize,
    inCut: playerEntry.rank <= topCutSize,
    swissRoundsRemaining,
    maxPoints: myPoints + maxGain,
    afterIdPoints: myPoints + 1,
    ...projection,
    winsToLock: winsTo(projection.lockPoints),
    winsToBubble: winsTo(projection.bubblePoints),
  }
}
