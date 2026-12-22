# Usage Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anonymous page views grouped by route and five named custom events, sent to Vercel Web Analytics.

**Architecture:** One pure lib, `src/lib/usage.js`, owns everything analytics: the URL scrubber used as the `<Analytics>` component's `beforeSend`, the audience tier label, and `trackUsage`, the only caller of the library's `track()`. `App.jsx` mounts `<Analytics>` and hands it the app's own route list; `AuthProvider` tells the lib the current tier. Call sites are one line each.

**Tech Stack:** `@vercel/analytics` (new dependency; `Analytics` from `@vercel/analytics/react`, `track` from `@vercel/analytics`), `matchRoutes` and `createRoutesFromElements` from the installed `react-router-dom`, Vitest (node environment, no DOM).

**Spec:** `docs/superpowers/specs/2026-12-22-usage-analytics-design.md`

## Global Constraints

- Event data holds only fixed strings from the spec's tables. Never a value the user typed or loaded.
- No user id, email, Play Hub id or duels.ink name anywhere in an event.
- Every URL sent is a route pattern with no query string and no hash.
- `tier` is exactly `anon`, `signed-in` or `supporter`; admins are `supporter`.
- A `tool` value is the tool's catalog path, e.g. `/deck-doctor`.
- Do not pass `mode="production"` to `<Analytics>`; local dev must not send.
- No `dark:` variants, no new UI. This change has no visible surface.
- `npm run build` rewrites `public/lorcana-extension.zip`; restore it before committing.

## Review Focus

1. **Ad blocker blocks the analytics script.** Every page still works and no error reaches `ErrorBoundary`. (Task 2 browser check.)
2. **Encoded or odd paths**: `/players/A%20B`, a trailing slash, a `#hash`. Sent as the route pattern, nothing else. (Task 1 tests.)
3. **Query strings that carry data**: `/gamelog?id=…`, `/library?tab=players`, the Decklist Inspector's deck URL params. Dropped. (Task 1 tests.)
4. **`tool_used` firing more than once per visit** when data reloads or re-parses on each keystroke. Once per mount. (Task 4 browser check.)
5. **`gate_viewed` firing for a supporter** while their tier is still loading. Fires only when the gate itself renders. (Task 3 browser check.)

---

### Task 1: `usage.js`

**Files:**
- Create: `src/lib/usage.js`
- Test: `src/lib/__tests__/usage.test.js`
- Modify: `package.json` (via `npm install @vercel/analytics`)

**Interfaces:**
- Produces:
  - `scrubEvent(event: {url: string}, routes: RouteObject[]): {url: string} | null`
  - `tierLabel(user: object | null, tier: string | null): 'anon' | 'signed-in' | 'supporter'`
  - `setUsageTier(label: string): void`
  - `trackUsage(name: string, data?: Record<string, string>): void`

- [ ] **Step 1: Install the dependency**

Run: `npm install @vercel/analytics`

- [ ] **Step 2: Write the failing tests**

```js
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { track } from '@vercel/analytics'
import { scrubEvent, tierLabel, setUsageTier, trackUsage } from '../usage'

vi.mock('@vercel/analytics', () => ({ track: vi.fn() }))

const ROUTES = [
  { path: '/' },
  { path: '/cards' },
  { path: '/players/:name' },
  { path: '/results/players/:playerId' },
  { path: '/gamelog' },
  { path: '/stream-overlay' },
  { path: '/stream-overlay/view' },
  { path: '/decklist-inspector/overlay' },
]
const url = path => `https://www.inkbornforge.com${path}`
const scrub = path => scrubEvent({ type: 'pageview', url: url(path) }, ROUTES)

describe('scrubEvent', () => {
  it('keeps a static route', () => expect(scrub('/cards').url).toBe(url('/cards')))
  it('sends a dynamic route as its pattern', () => expect(scrub('/players/Some%20Name').url).toBe(url('/players/:name')))
  it('hides ids', () => expect(scrub('/results/players/8770').url).toBe(url('/results/players/:playerId')))
  it('drops the query string', () => expect(scrub('/gamelog?id=abc').url).toBe(url('/gamelog')))
  it('drops the hash', () => expect(scrub('/cards#top').url).toBe(url('/cards')))
  it('matches a trailing slash', () => expect(scrub('/cards/').url).toBe(url('/cards')))
  it('sends an unknown path as /404', () => expect(scrub('/nope/secret').url).toBe(url('/404')))
  it('keeps the other event fields', () => expect(scrub('/cards').type).toBe('pageview'))
  it('drops the OBS views', () => {
    expect(scrub('/stream-overlay/view')).toBeNull()
    expect(scrub('/decklist-inspector/overlay')).toBeNull()
  })
  it('keeps the Stream Overlay panel itself', () => expect(scrub('/stream-overlay').url).toBe(url('/stream-overlay')))
})

describe('tierLabel', () => {
  it('is anon with no user', () => expect(tierLabel(null, null)).toBe('anon'))
  it('is signed-in with a user and no tier', () => expect(tierLabel({ id: 'u' }, null)).toBe('signed-in'))
  it('is supporter for supporter and admin', () => {
    expect(tierLabel({ id: 'u' }, 'supporter')).toBe('supporter')
    expect(tierLabel({ id: 'u' }, 'admin')).toBe('supporter')
  })
})

describe('trackUsage', () => {
  beforeEach(() => track.mockClear())
  it('adds the current tier', () => {
    setUsageTier('supporter')
    trackUsage('tool_used', { tool: '/proxy', action: 'print' })
    expect(track).toHaveBeenCalledWith('tool_used', { tool: '/proxy', action: 'print', tier: 'supporter' })
  })
  it('sends tier alone when there is no data', () => {
    setUsageTier('anon')
    trackUsage('sign_in')
    expect(track).toHaveBeenCalledWith('sign_in', { tier: 'anon' })
  })
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npx vitest run src/lib/__tests__/usage.test.js`
Expected: FAIL, cannot resolve `../usage`.

- [ ] **Step 4: Implement `src/lib/usage.js`**

- `scrubEvent`: parse `event.url` with `new URL`; `matchRoutes(routes, pathname)` from `react-router-dom`; the pattern is the last match's `route.path`, or `/404` when there is no match. Return `null` when the pattern is `/decklist-inspector/overlay` or starts with `/stream-overlay/`. Otherwise return `{ ...event, url: origin + pattern }`.
- The tier is a module-level variable, initial value `'anon'`, written only by `setUsageTier`.
- `trackUsage` calls `track(name, { ...data, tier })` and returns nothing. No `try`/`catch`, no `await`: the library's `track` is already fire-and-forget.

- [ ] **Step 5: Run to see them pass**

Run: `npx vitest run src/lib/__tests__/usage.test.js`
Expected: PASS, 16 tests.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json src/lib/usage.js src/lib/__tests__/usage.test.js
git commit -m "Add usage.js: URL scrubber, tier label and trackUsage"
```

---

### Task 2: Page views

**Files:**
- Modify: `src/App.jsx`
- Modify: `src/context/AuthProvider.jsx`

**Interfaces:**
- Consumes: `scrubEvent`, `tierLabel`, `setUsageTier` from Task 1.

- [ ] **Step 1: Share the route list in `App.jsx`**

Move the children of `<Routes>` (every `<Route>`, comments and the `SHOW_DISQUALIFICATIONS` conditional included, unchanged) into a module-level fragment `const ROUTE_ELEMENTS = (<>…</>)`. Add `const APP_ROUTES = createRoutesFromElements(ROUTE_ELEMENTS)`. `RoutedContent` renders `<Routes>{ROUTE_ELEMENTS}</Routes>`. Neither constant is exported (the react-refresh lint rule allows only component exports from this file).

- [ ] **Step 2: Mount `<Analytics>`**

In `App`, as the last child inside `<BrowserRouter>`: `<Analytics beforeSend={event => scrubEvent(event, APP_ROUTES)} />`.

- [ ] **Step 3: Report the tier from `AuthProvider`**

One effect: `useEffect(() => setUsageTier(tierLabel(user, tier)), [user, tier])`.

- [ ] **Step 4: Run the fast checks**

Run: `npm run lint && npm test`
Expected: both pass.

- [ ] **Step 5: Check in a browser**

Follow `docs/agents/ui-screenshots.md` for the local server. In dev the library logs each event to the console instead of sending it. With Playwright, capture console messages and visit `/`, `/players/Test%20Name?x=1`, `/gamelog?id=abc`, `/stream-overlay/view`, then click a Nav link.

Expected: a page view logged for each navigation with URLs ending `/`, `/players/:name`, `/gamelog`; nothing logged for `/stream-overlay/view`; a page view after the client-side Nav click; every page renders. Then repeat `/` with `page.route('**/_vercel/**', r => r.abort())` (and the dev script URL the console shows): the page still renders and `ErrorBoundary`'s fallback is absent.

If the dev logger prints the URL before `beforeSend` runs, say so in the task report and rely on Task 1's tests for the rewrite; do not add code to work around the logger.

- [ ] **Step 6: Check the prerendered blog**

Run: `npm run build && grep -c '<script type="module"' dist/blog/index.html && git checkout public/lorcana-extension.zip`
Expected: `1` or more (the blog pages load the app bundle, so `<Analytics>` runs there too). If `0`, stop and report: the spec leaves the blog template to the builder and this needs a decision.

- [ ] **Step 7: Commit**

```bash
git add src/App.jsx src/context/AuthProvider.jsx
git commit -m "Count page views by route pattern"
```

---

### Task 3: Funnel events

**Files:**
- Modify: `src/components/SupporterRoute.jsx`, `src/components/MetafyAccessSteps.jsx`, `src/components/Footer.jsx`, `src/pages/HomePage.jsx`, `src/pages/SettingsPage.jsx`, `src/pages/AuthCallbackPage.jsx`, `src/components/ToolSearch.jsx`

**Interfaces:**
- Consumes: `trackUsage(name, data)` from Task 1.

- [ ] **Step 1: `gate_viewed`**

In `Gate` (not `SupporterRoute`, so it cannot fire while the tier loads): `useEffect(() => trackUsage('gate_viewed', { tool: toolPath }), [toolPath])`, where `toolPath` is `tool?.path ?? pathname`.

- [ ] **Step 2: `metafy_click`**

Add `onClick={() => trackUsage('metafy_click', { from, tool })}` to every anchor or `Button` whose `href` is `METAFY_URL` or `METAFY_JOIN_URL`:

| File | `from` | `tool` |
|---|---|---|
| `SupporterRoute.jsx` `Gate` button | `gate` | `toolPath` |
| `MetafyAccessSteps.jsx` link | `gate` when rendered by `Gate`, `settings` when rendered by `SettingsPage` | as its parent |
| `Footer.jsx` | `footer` | omit |
| `HomePage.jsx` | `home` | omit |
| `SettingsPage.jsx` line ~414 | `settings` | omit |

`MetafyAccessSteps` gains two props, `from` and `tool`, passed by both of its callers. Omit `tool` from the data object when there is none (no `undefined` values).

- [ ] **Step 3: `sign_in`**

`AuthCallbackPage.jsx`: `trackUsage('sign_in')` in the `if (data.session)` branch, before `navigate('/')`. Its `tier` will read `anon` or `signed-in` depending on load order; that is expected and the event is not split by tier.

- [ ] **Step 4: `tool_search_pick`**

`ToolSearch.jsx` `go`: `trackUsage('tool_search_pick', { tool: tool.path })`.

- [ ] **Step 5: Run the fast checks**

Run: `npm run lint && npm test`
Expected: both pass.

- [ ] **Step 6: Check in a browser**

Signed out, console captured: open `/deck-doctor` → one `gate_viewed` with `tool: '/deck-doctor'`, `tier: 'anon'`; open `/players/Someone` → `gate_viewed` with `tool: '/library'`; click the gate's Metafy button → `metafy_click` with `from: 'gate'`; press ⌘K, pick a tool → `tool_search_pick`. As a supporter (the mock in `docs/agents/ui-screenshots.md`): open `/deck-doctor` → no `gate_viewed`.

- [ ] **Step 7: Commit**

```bash
git add src/components src/pages
git commit -m "Track the supporter gate, Metafy clicks, sign-ins and tool search picks"
```

---

### Task 4: `tool_used`

**Files:**
- Create: `src/hooks/useToolUsed.js`
- Modify: the pages and component in the tables below

**Interfaces:**
- Consumes: `trackUsage` from Task 1.
- Produces: `useToolUsed(tool: string, action: string, when: boolean): void`, which fires `tool_used` the first time `when` is true in a mount and never again in that mount (a ref holds the fired flag).

- [ ] **Step 1: Write `useToolUsed`**

- [ ] **Step 2: State-driven tools: call the hook**

These show results from state that can be restored on load, so "used" means "has a result on screen this visit".

| File | `tool` | `action` | `when` |
|---|---|---|---|
| `pages/DrawOddsPage.jsx` | `/deck-insights` | `deck_loaded` | the parsed deck has at least one card |
| `pages/DeckComparisonPage.jsx` | `/deck-comparison` | `deck_loaded` | both lists parse to at least one card |
| `pages/DeckDoctorPage.jsx` | `/deck-doctor` | `deck_loaded` | the user's list parses to at least one card |
| `pages/DecklistInspectorPage.jsx` | `/decklist-inspector` | `deck_loaded` | `parsed` has at least one card |
| `pages/MatchHistoryPage.jsx` | `/match-history` | `history_loaded` | at least one match row is loaded |
| `pages/TournamentLookupPage.jsx` | `/tournament-lookup` | `event_loaded` | standings for an event are loaded |

- [ ] **Step 3: Action-driven tools: call `trackUsage('tool_used', { tool, action })` on success**

| File | Where | `tool` | `action` |
|---|---|---|---|
| `pages/ProxyGeneratorPage.jsx` | the Print button's `onClick`, beside `window.print()` | `/proxy` | `print` |
| `pages/AnalyticsPage.jsx` | after a file import adds at least one game | `/analytics` | `gamelogs_imported` |
| `pages/MatchHistoryPage.jsx` | after `handleImport` or `handleBulkImportGamelogs` stores at least one gamelog | `/match-history` | `gamelogs_imported` |
| `pages/FieldBreakdownPage.jsx` | after `importFile` yields a room | `/field-breakdown` | `room_loaded` |
| `pages/ReviewPage.jsx` | after a flag is saved to Supabase | `/review` | `flag_saved` |
| `pages/CoachingLogPage.jsx` | in `save`, after the create or update resolves | `/coaching-log` | `session_saved` |
| `pages/StreamOverlayPage.jsx` | after the first successful table write in a mount | `/stream-overlay` | `table_saved` |
| `pages/ExtensionPage.jsx` | the Download button's `onClick` | `/extension` | `zip_downloaded` |
| `components/ShareCardModal.jsx` | `handleNativeShare`, `handleCopy`, `handleDownload`, `handleDownloadVideo`, on success | the current route's pattern is not known here: send `action: 'share_image'` with `tool` omitted | `share_image` |

The Stream Overlay panel saves repeatedly; guard with a ref so it sends once per mount.

- [ ] **Step 4: Run the fast checks**

Run: `npm run lint && npm test`
Expected: both pass.

- [ ] **Step 5: Check in a browser**

As a supporter, console captured: open `/decklist-inspector`, paste a deck, then type ten more characters → exactly one `tool_used`. Reload with the deck restored → exactly one again. Open `/proxy`, add a card, click Print → one `tool_used` with `action: 'print'`. Open `/extension`, click Download → one with `action: 'zip_downloaded'`.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/useToolUsed.js src/pages src/components/ShareCardModal.jsx
git commit -m "Track each tool's main action"
```

---

### Task 5: Docs

**Files:**
- Modify: `docs/TOOLS.md`, `CLAUDE.md`

- [ ] **Step 1: Privacy row**

Add to the table under "Data & privacy" in `docs/TOOLS.md`:

`| Anonymous usage counts (which pages are opened, which features are used) | Vercel Web Analytics: no cookies, no account ID, none of your game data |`

- [ ] **Step 2: `CLAUDE.md`**

Add `usage.js` to the "Auth, access, theme" row of the shared libraries table (`scrubEvent`, `trackUsage`; the only caller of `@vercel/analytics`; event data is fixed strings only) and `useToolUsed` to the Hooks paragraph.

- [ ] **Step 3: Commit and push**

```bash
git add docs/TOOLS.md CLAUDE.md
git commit -m "Document usage analytics"
git push -u origin claude/wonderful-heisenberg-brdts9
```

## After merge (owner)

- Check what Vercel Pro includes for Web Analytics events before or right after enabling.
- Switch Web Analytics on for the project in Vercel. Until then the script 404s harmlessly and nothing is recorded.
