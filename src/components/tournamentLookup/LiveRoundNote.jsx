// The line above a standings table while it is recalculated from a round Play
// Hub hasn't published: `liveRound` is { round, reported, total }.
export function LiveRoundNote({ liveRound }) {
  if (!liveRound) return null
  return (
    <p className="text-sm text-forge-ink">
      Live: {liveRound.reported} of {liveRound.total} round {liveRound.round} results in. Points, tiebreakers and ranks are recalculated from them; Play Hub publishes its standings when the round ends.
    </p>
  )
}
