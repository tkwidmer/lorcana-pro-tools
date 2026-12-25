// What each Deck Insights tile and tool measures, in prose.
export function Methodology() {
  return (
    <div className="mt-6 space-y-6 text-sm text-gray-600 leading-relaxed">

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Ink Curve</h3>
        <p>
          A bar chart showing how many cards in your deck cost each amount of ink, alongside the average cost across all cards. Each bar is split in two: the dark part is the inkable copies at that cost and the orange part the non-inkable ones. A tall orange part marks a cost where you hold cards that can&apos;t be inked and have no other use if your curve stalls.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Ink Color Balance</h3>
        <p>
          A per-color breakdown of how many copies in your deck belong to each ink color, shown as proportional bars. Each bar is split to indicate how many of that color&apos;s cards are non-inkable (orange segment). That matters because non-inkable cards of your secondary color can sit stranded in hand if you&apos;re color-flooded. Colors with very few copies (below roughly 10% of the deck or fewer than 4 copies) are marked as splashes and may be inconsistent to draw. The summary label classifies your deck as Mono, 2-Color, or multi-color with splashes.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Curve Probability</h3>
        <p>
          The bars show how likely you are to have at least one playable card on each turn from T1 through T8, meaning a card that costs no more than the current turn number. It is a Monte Carlo simulation (thousands of random openings), so it accounts for your mulligan: if your opening hand has nothing playable, the simulator sends cards back and redraws, as you would. The dashed line marks 80%. On turns above it you will almost always have a play; turns below it are where you might get stuck.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Brickability</h3>
        <p>
          Two separate risks, both simulated with Monte Carlo across thousands of hands:
        </p>
        <ul className="mt-2 space-y-1.5 list-disc list-inside text-gray-500">
          <li><span className="font-medium text-gray-700">Uninkable hand</span>: the chance your opening hand (after mulligan) has three or more cards that can't be put into your inkwell. A flooded inkwell hand means you can't ramp your ink and will fall behind on tempo.</li>
          <li><span className="font-medium text-gray-700">Dead draw</span>: the chance your opening hand (after mulligan) has no card you could play on the early turns, based on your deck's cost profile. An aggro deck needs a T1 play; a control deck can survive until T2 or T3.</li>
        </ul>
        <p className="mt-2">
          The letter grade combines both risks into a single score: <span className="font-medium text-green-600">A</span> means your deck is very consistent, <span className="font-medium text-red-500">F</span> means you're likely to brick at least one of these ways fairly often.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Lore Density</h3>
        <p>
          A bar chart showing how many copies of your characters and locations produce each lore value per quest. Cards with 0◆ sit on the board and challenge but never advance your win condition on their own; 1◆ cards are steady; 2◆ and 3◆ cards are your fastest lore engines. The summary row shows what fraction of your characters and locations quest, which tells you whether the deck is built to race or to defend.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Quest Pressure</h3>
        <p>
          A simulation of how much lore your deck generates on average across turns T1–T12, played out across thousands of games. Each simulated game follows the basic rules of Lorcana: characters enter play "dry" and can't quest until the following turn, locations generate passive lore each turn automatically, and the ink system is modeled so you're spending the right amount each turn. The simulator plays greedily, always taking the most lore it can, so the numbers are a best case. The dashed red line at 20 lore marks the win condition. The average win turn is shown in the top-right corner. The shaded band around the line shows the 10th-to-90th percentile range across all simulated games. A wide band means your lore output swings a lot from game to game; a narrow band means it's consistent.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Win Turn</h3>
        <p>
          Built from the same Quest Pressure simulation, this shows the probability that your deck has reached the 20-lore win condition by each turn, so the T7 bar answers "in what fraction of games have I already won by turn 7?" The dashed line marks 50%, and the median win turn (the first turn you win in at least half of games) is called out in the top-right. If a noticeable share of games never reach 20 lore by turn 12, that percentage is noted too. Because the underlying simulation plays greedily for maximum lore, treat these as an optimistic ceiling on your clock.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Mulligan Advisor</h3>
        <p>
          A keep-or-toss guide for your opening hand, sorted into three tiers. Cost thresholds are derived from your deck's own curve (its median ink cost) so the advice adapts to your archetype: an aggro deck keeps almost only its cheapest cards, while a control deck can afford to hold mid-cost ones. On top of cost, the advisor reads each card's <span className="font-medium">role</span> from its type and rules text, because a cheap card isn't automatically a good keep:
        </p>
        <ul className="mt-2 space-y-1.5 list-disc list-inside text-gray-500">
          <li><span className="font-medium text-gray-700">Characters &amp; locations</span> develop your board, so the cheap ones are your best keeps.</li>
          <li><span className="font-medium text-gray-700">Card draw &amp; ink ramp</span> smooth your hand, so cheap ones are worth keeping even though they don't develop the board.</li>
          <li><span className="font-medium text-gray-700">Removal and other reactive actions</span> are dead in hand without a target, so they stay flexible rather than auto-keep.</li>
          <li><span className="font-medium text-gray-700">Songs</span> are treated as later payoffs you'll sing with a character, not opening plays, so a song that looks cheap is demoted out of Keep.</li>
        </ul>
        <p className="mt-2">
          Non-inkable cards (marked ◇) lean toward tossing because they can't fall back to being ink. The summary at the top shows how likely your opening seven is to contain one or two keep-tier cards. One caveat: this reads card <em>function</em>, not strategy. It can tell a song is a payoff, but it doesn't know which cards combo together, so treat its calls on combo pieces as a starting point.
        </p>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Keyword Analysis</h3>
        <p>
          A cross-card keyword breakdown with two relationship checks:
        </p>
        <ul className="mt-2 space-y-1.5 list-disc list-inside text-gray-500">
          <li><span className="font-medium text-gray-700">Keyword density</span>: total copies of each tracked keyword (Shift, Singer, Bodyguard, Rush, Evasive, Ward, Reckless, Support, Challenger) across the deck.</li>
          <li><span className="font-medium text-gray-700">Singer–song balance</span>: total Singer characters vs. total songs, with the average Singer level and the gap between your cheapest singer and most expensive song. A Singer 4 character can&apos;t pay for a 6-cost song; mismatches are flagged in amber.</li>
          <li><span className="font-medium text-gray-700">Shift coverage</span>: for each Shift card in your deck, checks whether a lower-cost version of that character (same name before the dash) is also in the deck. A missing base is flagged in red, since Shifting without a target means always hard-casting at full cost.</li>
        </ul>
      </div>

      <div>
        <h3 className="font-semibold text-gray-800 mb-1">Targeted Card Odds</h3>
        <p>
          For specific questions about your deck, like "how likely am I to have at least one of these three win conditions by turn 5?" You can group any cards together and the calculator works out the combined probability of drawing at least one of them by your target turn. It simulates every mulligan count, so you can see how many cards to send back for the best odds of hitting the group. Joint probability mode asks about two groups at once, for example "what are the odds I have both an early play and a finisher by turn 6?"
        </p>
      </div>

    </div>
  )
}
