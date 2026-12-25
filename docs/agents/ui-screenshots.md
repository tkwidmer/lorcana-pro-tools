# UI screenshots with Playwright

Read whenever a change touches a page's UI and needs a screenshot for the PR body, or has to be seen working in a real browser (a file upload, a clipboard copy, an OBS view).

Chromium and Playwright are pre-installed in the cloud session. Screenshots are taken against the local dev server, never the Vercel preview (it sits behind a deployment-protection gate that blocks headless access).

## Steps

1. **Start the dev server in its own Bash call**, in the background, on a port of your own, and confirm it answers:
   ```bash
   (PORT=5173 npm run dev -- --strictPort > "$SCRATCH/dev.log" 2>&1 &); sleep 4; curl -s -o /dev/null -w "%{http_code}\n" http://localhost:5173/
   ```
   Keep `--strictPort`. Without it Vite moves to the next free port when the one asked for is taken and says so only in its log, so the `curl` and the script then talk to whoever holds 5173: another session's server, on another branch's code. With it the start fails instead (`tail "$SCRATCH/dev.log"`); pick another `PORT` and use that port in every step below. Several agents can share the machine, so never assume 5173 is yours.
2. **Write the script in the scratchpad** (never in the repo) and run it with `node`:
   ```js
   import { chromium } from '/home/user/lorcana-pro-tools/node_modules/playwright/index.mjs'
   const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' })
   const ctx = await browser.newContext({ viewport: { width: 1400, height: 1000 } })
   const page = await ctx.newPage()
   await page.goto('http://localhost:5173/<route>')
   await page.waitForSelector('text=<something the page renders>')
   await page.screenshot({ path: '/home/user/lorcana-pro-tools/docs/screenshots/<kebab-name>.png' })
   await browser.close()
   ```
   A 1920×1080 viewport for an OBS view; `fullPage: true` for a long page.
3. **Save to `docs/screenshots/<kebab-name>.png`**, commit it on the branch, and reference it in the PR body as `https://raw.githubusercontent.com/tkwidmer/lorcana-pro-tools/<branch>/docs/screenshots/<name>.png`. Before/after pairs when a layout changed.
4. **Stop your own server, by its port**: `kill $(lsof -ti tcp:5173 -sTCP:LISTEN)` (the port you started it on; the npm wrapper exits with it). Never `pkill -f '[n]ode.*vite'` or any other match by name: it kills every dev server on the machine, other sessions' included, and takes the shell it runs in with it (exit 144).
5. If `npm run build` ran, it rewrote `public/lorcana-extension.zip` with only timestamp changes: `git checkout -- public/lorcana-extension.zip` before committing.

## Mocks

The `/api/*` functions do not exist in dev (Vite serves the SPA and the `/api/cards` proxy only), so console errors such as "Failed to load duels.ink tokens" and a "field data failed to load" banner are expected and not a defect. Supabase is different: the local `.env` points the browser client at the live project, so a Supabase request a script does not intercept goes to it. Intercept every one the page makes.

**A supporter-gated page** needs a session and an admin profile. Set both on the context before any `goto`:
```js
const session = { access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
  user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'owner@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } }
await ctx.addInitScript(s => localStorage.setItem('sb-nnuqpxygtivrvvsnpzaz-auth-token', JSON.stringify(s)), session)
await ctx.route('**/rest/v1/profiles*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 1, supporter_tier: 'admin' }) }))
await ctx.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(session.user) }))
```

**The Stream Overlay panel** also needs its tables. Return the mock row array on GET and the row on any write; writes are optimistic locally, so the UI updates either way:
```js
await ctx.route('**/rest/v1/stream_tables*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().method() === 'GET' ? [row] : row) }))
```
The row needs every column `rowToState()` reads; copy the fixture row from `src/lib/__tests__/streamOverlay.test.js` and add `owner_id`, `controller_key`, `created_at`.

**Every Stream Overlay surface** also needs the event log intercepted. The mocks above cover reads and writes of the row, but `logStreamEvent()` (a failed load, a realtime drop, a render crash caught by `ErrorBoundary`) calls the `log_stream_event` RPC, and unmocked that request goes to the real Supabase project; with a real table id in the link it writes a row to `stream_events`. Set it on the context, so it covers every page:
```js
await ctx.route('**/rest/v1/rpc/log_stream_event*', r => r.fulfill({ status: 204, body: '' }))
```

**The OBS view, controller and caster notes** read the public RPC instead; one intercept covers all three:
```js
await page.route('**/rest/v1/rpc/get_stream_table*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(row) }))
```

**A file upload**: `await page.setInputFiles('input[type=file]', '/absolute/path')`, then wait for what the upload produces (`page.waitForFunction(() => document.querySelector('textarea').value.includes('…'))`).

**A clipboard copy**: create the context with `permissions: ['clipboard-read', 'clipboard-write']`, click the button, then `await page.evaluate(() => navigator.clipboard.readText())` to assert what landed.

**Card data** loads for real through the `/api/cards` proxy; give it a few seconds before asserting anything that depends on matched cards.
