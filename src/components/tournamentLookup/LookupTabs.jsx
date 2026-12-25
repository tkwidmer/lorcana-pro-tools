import { Tabs, Tab } from '../ui/Tabs'

const Count = ({ children }) => <span className="text-xs text-gray-400 font-sans normal-case tracking-normal">({children})</span>

// Tournament Lookup's tab bar. `show` says which optional tabs the event has:
// { roster, matches, bracket, inks, conversion, bestOf } (`roster` swaps
// Standings for Roster, before the event has standings).
export function LookupTabs({ active, onChange, show, matchesLoading, matchCount, favoriteCount, teamCount }) {
  const tab = (key, children) => <Tab active={active === key} onClick={() => onChange(key)}>{children}</Tab>
  return (
    <Tabs className="mb-4">
      {show.roster ? tab('roster', 'Roster') : tab('standings', 'Standings')}
      {show.matches && tab('matches', (
        <>
          Matches
          {matchesLoading && (
            <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin opacity-60" />
          )}
          {!matchesLoading && matchCount !== null && <Count>{matchCount}</Count>}
        </>
      ))}
      {show.bracket && tab('bracket', 'Bracket')}
      {show.inks && (
        <>
          {tab('meta', 'Metagame')}
          {tab('matrix', 'Matchups')}
          {show.conversion && tab('conversion', 'Conversion')}
          {show.bestOf && tab('bestof', 'Best Of')}
        </>
      )}
      {tab('favorites', <>★ Favorites{favoriteCount > 0 && <Count>{favoriteCount}</Count>}</>)}
      {tab('team', <>Teams{teamCount > 0 && <Count>{teamCount}</Count>}</>)}
    </Tabs>
  )
}
