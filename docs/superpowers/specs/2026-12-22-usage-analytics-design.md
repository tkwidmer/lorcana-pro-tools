# Usage analytics: design

## Intent

The site records nothing about how it is used. The owner wants to see which tools people use, which sit idle, and whether the supporter gate turns visitors into Metafy members. Anonymous totals are enough (owner's decision, 2026-12-22); nobody needs to be identified.

## Goals

- Page views per tool, grouped by route.
- A view-to-click funnel for the supporter gate, per gated tool.
- A count of real use for tools where opening the page is not using it.
- Every custom event split by audience: anonymous, signed in, supporter. Page views are not split: Vercel attaches no custom data to a page view, and a second event per navigation would double the volume.

## Non-goals

- Per-account usage, retention cohorts, session replay, heatmaps.
- An in-app dashboard. The Vercel dashboard is where the numbers are read.
- Tracking the Chrome extension, the Discord bot or the MCP server.

## Anti-goals

- Anything that identifies a person: user id, email, Play Hub id, duels.ink name.
- Any user content leaving the browser: decklists, player names, search text, gamelogs. The privacy section of `docs/TOOLS.md` promises a user's game data stays in their browser, and this must stay true.
- A cookie or consent banner.

## Approaches

1. **Vercel Web Analytics plus custom events (picked).** Already on Vercel Pro, cookieless, anonymous, one small dependency (`@vercel/analytics`), no new vendor. Limits: no per-user paths or retention.
2. **PostHog.** Funnels, retention, per-user paths. Adds a third-party script and probably a consent banner; more than the questions above need.
3. **Own Supabase events table.** Per-account data and full control, but the reporting would have to be built by hand. Ruled out once anonymous was enough.

## Design

### Page views

`<Analytics />` from `@vercel/analytics/react`, mounted once in `App.jsx`. Its `beforeSend` does two things:

- **Rewrites the URL to the route pattern**, query string dropped: `/players/Some Name` is sent as `/players/:name`, `/results/players/8770` as `/results/players/:id`. This groups dynamic pages and keeps names and ids out of the data. The rewrite is one pure function, `scrubEvent(event, routes)` in a new `src/lib/usage.js`, which matches the path against the same route list `App.jsx` renders (one list, not a copy). An unmatched path is sent as `/404`.
- **Drops OBS views** (returns `null`): `/decklist-inspector/overlay` and every `/stream-overlay/*` sub-route, the same set `Nav` hides on. OBS reloads them all day.

### Custom events

One helper, `trackUsage(name, data)` in `src/lib/usage.js`, the only caller of the library's `track()`. It adds `tier` to every event. Event names and tool names are fixed strings; a `tool` value is the tool's catalog path (`/deck-doctor`).

| Event | Data | Fired from |
|---|---|---|
| `gate_viewed` | `tool` | `SupporterRoute`, when it shows the gate instead of the tool |
| `metafy_click` | `tool`, `from` (`gate`, `home`, `footer`, `settings`) | every link built from `METAFY_URL` / `METAFY_JOIN_URL` |
| `sign_in` | none | `AuthCallbackPage`, on a completed sign-in |
| `tool_search_pick` | `tool` | `ToolSearch`, on picking a result |
| `tool_used` | `tool`, `action` | each tool's main action (below) |

For tools that show a result from restored state (a saved decklist, loaded match history, a restored Field Breakdown room), "used" means a result is on screen, counted once per visit. Share images send `action: share_image` without a `tool`.

State-driven actions (`deck_loaded`, `history_loaded`, `event_loaded`, `room_loaded`) count once per visit while action-driven ones (print, saves, imports, share images) count each action, so the numbers are not comparable across tools.

`sign_in` fires while sign-in state is still loading, so its `tier` is unreliable and should be ignored.

`tier` is `anon`, `signed-in` or `supporter` (admins count as `supporter`), read from the existing auth and supporter state.

`tool_used` starter list, usually one action per tool, fired on success only:

| Tool | Action |
|---|---|
| Proxy Generator | `print` |
| Deck Insights, Deck Comparison, Deck Doctor, Decklist Inspector | `deck_loaded` |
| Analytics | `gamelogs_imported` |
| Match History | `history_loaded`, `gamelogs_imported` |
| Tournament Lookup | `event_loaded` |
| Field Breakdown | `room_loaded` |
| Review Queue | `flag_saved` |
| Coaching Log | `session_saved` |
| Stream Overlay | `table_saved` |
| Extension page | `zip_downloaded` |
| Any share image (`ShareCardModal`) | `share_image` |

Tools not listed are measured by page views alone; more can be added one line at a time.

### Rules

- Event data holds only fixed strings from the tables above. Never a value the user typed or loaded.
- Nothing is sent from local development (the library's default; do not force production mode). Preview deployments may be recorded, tagged with their own environment and kept out of the production view; not verified.
- A failed or blocked analytics request must never break a page; `trackUsage` does not await or throw into callers.

### Privacy text

Add a row to the table in `docs/TOOLS.md` "Data & privacy": anonymous page and feature counts go to Vercel Web Analytics, with no cookies, no account id, and none of the user's game data.

### Tests

`src/lib/__tests__/usage.test.js`: `scrubEvent` for a static route, a dynamic route, a path with a query string, an unknown path, and each OBS view returning `null` (dropped). Also `tierLabel` and `trackUsage`.

## Left to the builder

- Whether the library's `route` prop replaces part of the `beforeSend` rewrite. The docs checked say plain React has no automatic route support; `beforeSend` rewriting `event.url` is the documented path.
- How to share the route list between `App.jsx` and `scrubEvent` without restructuring the routes.
- Whether the prerendered `/blog` pages load the app bundle (and so are counted) or need the script added to their template.
- Exact call sites for each `tool_used` action.

## Open before building

- **Cost: not verified.** The Vercel docs search did not return what Pro includes for Web Analytics events or the overage price. The owner should check the project's Analytics tab or the pricing page before this ships. If custom events turn out to be a paid add-on, page views alone still answer the first goal.
- Web Analytics has to be switched on for the project in Vercel (one click, or the Vercel connector's enable call) once the code is deployed.
