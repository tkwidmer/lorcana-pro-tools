/* global chrome */
// review-popup.js — flag the duels.ink game or replay in the active tab for
// review. Flags queue in chrome.storage.local (`lorcana_review_queue`) until
// InkbornForge's /review page saves them to the account (bridge.js hands them
// over and drops them on the page's ack). Shares the popup's global scope with
// inkdecks-popup.js, so everything stays inside this block.
{
  const QUEUE_KEY = 'lorcana_review_queue'
  const DUELS_RE = /^https:\/\/duels\.ink\/(game|replay)\/([0-9a-f-]{36})/i

  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    const m = (tab?.url ?? '').match(DUELS_RE)
    if (!m) return
    const section = document.getElementById('review')
    const button = document.getElementById('flag')
    section.hidden = false
    button.textContent = m[1] === 'game' ? 'Flag this game' : 'Flag this replay'
    button.addEventListener('click', async () => {
      const flag = {
        kind: m[1].toLowerCase(),
        duels_id: m[2].toLowerCase(),
        note: document.getElementById('note').value.trim(),
        created_at: new Date().toISOString(),
      }
      const { [QUEUE_KEY]: queue = [] } = await chrome.storage.local.get(QUEUE_KEY)
      const rest = queue.filter(f => !(f.kind === flag.kind && f.duels_id === flag.duels_id))
      await chrome.storage.local.set({ [QUEUE_KEY]: [...rest, flag] })
      button.disabled = true
      button.textContent = 'Flagged ✓'
    })
  })
}
