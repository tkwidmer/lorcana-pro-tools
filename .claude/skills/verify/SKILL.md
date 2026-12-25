---
name: verify
description: Prove a change works end to end before calling it done. Runs the checks, exercises the changed behavior in a real browser, tries the edges, and reports evidence. Use after any code change and before committing, opening a PR, or saying something is fixed or working.
---

# Verify

A change is done when you have watched it work, not when the code looks right. Passing tests are required and never enough on their own.

## 1. For a bug: reproduce first

Reproduce the bug before changing anything (a failing test, or the broken behavior seen in the browser). No reproduction means no evidence for the theory, so keep investigating instead of fixing. After the fix, the same reproduction must pass.

## 2. Static checks

```bash
npm run lint && npm test
```

Run `npm run build` too when the change touches `vite.config.js`, `prerender.js`, `build-extension.js`, `blogPlugin.js`, `chrome-extension/` or `content/`. Then `git checkout -- public/lorcana-extension.zip`.

## 3. Exercise the change

| Changed | How to prove it |
|---|---|
| Pure logic in `src/lib/` or `api/_lib/` | A test in its `__tests__/` that fails with the change reverted and passes with it. |
| A page or component | `docs/agents/ui-screenshots.md`. Do what the user does (click, type, upload, copy), then assert on what the user sees. Loading the page is not a check. |
| Colors or surfaces | The same check again with `class="dark"` on `<html>`. |
| `api/*.ts`, Supabase migrations, the Discord bot, the Chrome extension | The local dev server runs none of these. Test the pure helpers, and list the route, migration or extension flow itself under "not verified". |

Console errors that `docs/agents/ui-screenshots.md` lists as expected in dev are not defects. Any other console error is.

## 4. Try the edges that apply

Empty state, signed out, signed in without supporter (the gate shows), bad or pasted-garbage input, a 390px-wide viewport.

## 5. Report

End with three short lists:

1. **Ran**: each command and its result.
2. **Saw**: what the browser showed, with the screenshot path.
3. **Not verified**: what could not be exercised here and why.

Never say "fixed", "works" or "done" about anything in the third list.
