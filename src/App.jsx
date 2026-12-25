import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, createRoutesFromElements } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { Nav } from './components/Nav'
import { Footer } from './components/Footer'
import { ErrorBoundary } from './components/ErrorBoundary'
import { routeTitle, routeDescription } from './lib/routeTitle'
import { scrubEvent } from './lib/usage'
import { HomePage } from './pages/HomePage'
import { SitemapPage } from './pages/SitemapPage'
import { BlogIndexPage } from './pages/BlogIndexPage'
import { BlogPostPage } from './pages/BlogPostPage'
import { ProxyGeneratorPage } from './pages/ProxyGeneratorPage'
import { CardSearchPage } from './pages/CardSearchPage'
import { CardPage } from './pages/CardPage'
import { CoconutDeckBuilderPage } from './pages/CoconutDeckBuilderPage'
import { LimitedGuidePage } from './pages/LimitedGuidePage'
import { RulesPage } from './pages/RulesPage'
import { RulesDocumentPage } from './pages/RulesDocumentPage'
import { RulesChangesPage } from './pages/RulesChangesPage'
import { RulesTrainerPage } from './pages/RulesTrainerPage'
import { DeckInsightsPage } from './pages/DrawOddsPage'
import { GameScraperPage } from './pages/GameScraperPage'
import { ExtensionPage } from './pages/ExtensionPage'
import { LibraryPage } from './pages/LibraryPage'
import { ScoutedGamePage } from './pages/ScoutedGamePage'
import { PlayerProfilePage } from './pages/PlayerProfilePage'
import { DeckComparisonPage } from './pages/DeckComparisonPage'
import { DecklistInspectorPage } from './pages/DecklistInspectorPage'
import { DecklistOverlayPage } from './pages/DecklistOverlayPage'
import { StreamOverlayPage } from './pages/StreamOverlayPage'
import { StreamOverlayViewPage } from './pages/StreamOverlayViewPage'
import { StreamOverlayControlPage } from './pages/StreamOverlayControlPage'
import { StreamOverlayNotesPage } from './pages/StreamOverlayNotesPage'
import { SettingsPage } from './pages/SettingsPage'
import { ScoutingJoinPage } from './pages/ScoutingJoinPage'
import { MatchHistoryPage } from './pages/MatchHistoryPage'
import { GamelogViewerPage } from './pages/GamelogViewerPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { WinrateMatrixPage } from './pages/WinrateMatrixPage'
import { MetaSynthesisPage } from './pages/MetaSynthesisPage'
import { StockDecksPage } from './pages/StockDecksPage'
import { ForgeDecksPage } from './pages/ForgeDecksPage'
import { PracticePlanPage } from './pages/PracticePlanPage'
import { DeckDoctorPage } from './pages/DeckDoctorPage'
import { DeckLabPage } from './pages/DeckLabPage'
import { MatchupPlaybookPage } from './pages/MatchupPlaybookPage'
import { PuzzlesPage } from './pages/PuzzlesPage'
import { ReviewPage } from './pages/ReviewPage'
import { ReviewSharedPage } from './pages/ReviewSharedPage'
import { CoachingLogPage } from './pages/CoachingLogPage'
import { CoachingLogSharedPage } from './pages/CoachingLogSharedPage'
import { FieldBreakdownPage } from './pages/FieldBreakdownPage'
import { TournamentLookupPage } from './pages/TournamentLookupPage'
import { WorldsHubPage } from './pages/WorldsHubPage'
import { DlcHubPage } from './pages/DlcHubPage'
import { ResultsPage } from './pages/ResultsPage'
import { ResultsEventPage } from './pages/ResultsEventPage'
import { ResultsPlayerPage } from './pages/ResultsPlayerPage'
import { ResultsRatingsPage } from './pages/ResultsRatingsPage'
import { ResultsQualificationsPage } from './pages/ResultsQualificationsPage'
import { SHOW_DISQUALIFICATIONS } from './lib/tournamentHistoryApi'
import { ResultsDisqualificationsPage } from './pages/ResultsDisqualificationsPage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamPage } from './pages/TeamPage'
import { TeamManagePage } from './pages/TeamManagePage'
import { StoreLookupPage } from './pages/StoreLookupPage'
import { SetChampionshipsPage } from './pages/SetChampionshipsPage'
import { LoreTrackerPage } from './pages/LoreTrackerPage'
import { LoginPage } from './pages/LoginPage'
import { AuthCallbackPage } from './pages/AuthCallbackPage'
import { AdminPage } from './pages/AdminPage'
import { AdminTournamentImportPage } from './pages/AdminTournamentImportPage'
import { AdminTeamsPage } from './pages/AdminTeamsPage'
import { SupporterRoute } from './components/SupporterRoute'

const ROUTE_ELEMENTS = (
  <>
    <Route path="/" element={<HomePage />} />
    <Route path="/sitemap" element={<SitemapPage />} />
    <Route path="/blog" element={<BlogIndexPage />} />
    <Route path="/blog/:slug" element={<BlogPostPage />} />
    <Route path="/login" element={<LoginPage />} />
    <Route path="/auth/callback" element={<AuthCallbackPage />} />
    <Route path="/proxy" element={<ProxyGeneratorPage />} />
    <Route path="/cards" element={<CardSearchPage />} />
    <Route path="/cards/:setCode/:number" element={<CardPage />} />
    <Route path="/extension" element={<ExtensionPage />} />
    <Route path="/coconut-deck-builder" element={<CoconutDeckBuilderPage />} />
    <Route path="/limited-guide" element={<LimitedGuidePage />} />
    <Route path="/stock-decks" element={<StockDecksPage />} />
    <Route path="/forge-decks" element={<ForgeDecksPage />} />
    <Route path="/rules" element={<RulesPage />} />
    <Route path="/rules/trainer" element={<RulesTrainerPage />} />
    <Route path="/rules/:doc/changes" element={<RulesChangesPage />} />
    <Route path="/rules/:doc/:chapterSlug" element={<RulesDocumentPage />} />
    <Route path="/rules/:doc" element={<RulesDocumentPage />} />
    <Route path="/deck-insights" element={<SupporterRoute><DeckInsightsPage /></SupporterRoute>} />
    <Route path="/replay-analyzer" element={<Navigate to="/analytics" replace />} />
    <Route path="/game-scraper" element={<SupporterRoute><GameScraperPage /></SupporterRoute>} />
    <Route path="/library" element={<SupporterRoute><LibraryPage /></SupporterRoute>} />
    <Route path="/scouting/game/:uuid" element={<SupporterRoute previewPath="/library"><ScoutedGamePage /></SupporterRoute>} />
    <Route path="/players/:name" element={<SupporterRoute previewPath="/library"><PlayerProfilePage /></SupporterRoute>} />
    <Route path="/deck-comparison" element={<DeckComparisonPage />} />
    <Route path="/decklist-inspector" element={<SupporterRoute><DecklistInspectorPage /></SupporterRoute>} />
    {/* Unguarded: an OBS Browser Source has no Supabase session, and this
        read-only view carries its decklist entirely in the URL — no
        account data is exposed. */}
    <Route path="/decklist-inspector/overlay" element={<DecklistOverlayPage />} />
    <Route path="/stream-overlay" element={<SupporterRoute><StreamOverlayPage /></SupporterRoute>} />
    {/* Unguarded for the same reason: the OBS Browser Source has no session,
        and the view only renders what the control panel broadcasts. */}
    <Route path="/stream-overlay/view" element={<StreamOverlayViewPage />} />
    <Route path="/stream-overlay/control" element={<StreamOverlayControlPage />} />
    <Route path="/stream-overlay/notes" element={<StreamOverlayNotesPage />} />
    <Route path="/settings" element={<SettingsPage />} />
    <Route path="/scouting/join/:token" element={<ScoutingJoinPage />} />
    <Route path="/match-history" element={<SupporterRoute><MatchHistoryPage /></SupporterRoute>} />
    <Route path="/gamelog" element={<GamelogViewerPage />} />
    <Route path="/gamelog-analyzer" element={<Navigate to="/analytics" replace />} />
    <Route path="/team-analytics" element={<Navigate to="/analytics" replace />} />
    <Route path="/analytics" element={<SupporterRoute><AnalyticsPage /></SupporterRoute>} />
    <Route path="/winrate-matrix" element={<WinrateMatrixPage />} />
    <Route path="/meta-synthesis" element={<SupporterRoute><MetaSynthesisPage /></SupporterRoute>} />
    <Route path="/practice-plan" element={<SupporterRoute><PracticePlanPage /></SupporterRoute>} />
    <Route path="/deck-doctor" element={<SupporterRoute><DeckDoctorPage /></SupporterRoute>} />
    <Route path="/deck-lab" element={<SupporterRoute><DeckLabPage /></SupporterRoute>} />
    <Route path="/matchup-playbook" element={<SupporterRoute><MatchupPlaybookPage /></SupporterRoute>} />
    <Route path="/puzzles" element={<SupporterRoute><PuzzlesPage /></SupporterRoute>} />
    <Route path="/review" element={<SupporterRoute><ReviewPage /></SupporterRoute>} />
    {/* Unguarded: a coach opens a share link without an account, and it
        shows only what its token's owner shared. */}
    <Route path="/review/shared/:token" element={<ReviewSharedPage />} />
    <Route path="/coaching-log" element={<SupporterRoute><CoachingLogPage /></SupporterRoute>} />
    <Route path="/coaching-log/shared/:token" element={<CoachingLogSharedPage />} />
    <Route path="/field-breakdown" element={<SupporterRoute><FieldBreakdownPage /></SupporterRoute>} />
    <Route path="/tournament-lookup" element={<TournamentLookupPage />} />
    <Route path="/worlds" element={<WorldsHubPage />} />
    <Route path="/dlc" element={<DlcHubPage />} />
    <Route path="/results" element={<ResultsPage />} />
    <Route path="/results/events/:eventId" element={<ResultsEventPage />} />
    <Route path="/results/players/:playerId" element={<ResultsPlayerPage />} />
    <Route path="/results/ratings" element={<ResultsRatingsPage />} />
    <Route path="/results/qualifications" element={<ResultsQualificationsPage />} />
    {SHOW_DISQUALIFICATIONS && <Route path="/results/disqualifications" element={<ResultsDisqualificationsPage />} />}
    <Route path="/teams" element={<TeamsPage />} />
    <Route path="/teams/:slug" element={<TeamPage />} />
    <Route path="/teams/:slug/manage" element={<TeamManagePage />} />
    <Route path="/store-lookup" element={<StoreLookupPage />} />
    <Route path="/set-championships" element={<SetChampionshipsPage />} />
    <Route path="/lore-tracker" element={<LoreTrackerPage />} />
    <Route path="/admin" element={<AdminPage />} />
    <Route path="/admin/tournament-import" element={<AdminTournamentImportPage />} />
    <Route path="/admin/teams" element={<AdminTeamsPage />} />
    {/* Redirects from old routes */}
    <Route path="/game-library" element={<Navigate to="/analytics" replace />} />
    <Route path="/shared" element={<Navigate to="/library" replace />} />
    <Route path="/local-qualifiers" element={<Navigate to="/set-championships" replace />} />
    <Route path="/legality-checker" element={<Navigate to="/deck-insights" replace />} />
    {/* The Cut Calculator was retired — Tournament Lookup's ID analysis covers it. */}
    <Route path="/cut-calculator" element={<Navigate to="/tournament-lookup" replace />} />
    {/* Opponent Directory was merged into the Library's Players tab, which now
        combines scouted-game and gamelog-derived opponent data in one place. */}
    <Route path="/opponent-directory" element={<Navigate to="/library?tab=players" replace />} />
  </>
)
const APP_ROUTES = createRoutesFromElements(ROUTE_ELEMENTS)

function RoutedContent() {
  const location = useLocation()

  useEffect(() => {
    document.title = routeTitle(location.pathname)

    const description = document.querySelector('meta[name="description"]')
    if (description) description.setAttribute('content', routeDescription(location.pathname))

    const canonical = document.querySelector('link[rel="canonical"]')
    if (canonical) canonical.setAttribute('href', `https://www.inkbornforge.com${location.pathname}`)
  }, [location.pathname])

  return (
    // Reset the boundary on navigation so a crashed page doesn't persist its
    // fallback after the user moves elsewhere. Nav lives outside the boundary
    // so it stays usable even when the current page has thrown.
    <ErrorBoundary resetKey={location.pathname}>
      <Routes>{ROUTE_ELEMENTS}</Routes>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      {/* First: its effect defines window.va before any page's mount effect. */}
      <Analytics beforeSend={event => scrubEvent(event, APP_ROUTES)} />
      <div className="min-h-screen flex flex-col">
        <Nav />
        <div className="flex-1">
          <RoutedContent />
        </div>
        <Footer />
      </div>
    </BrowserRouter>
  )
}
