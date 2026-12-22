import { useEffect, useState } from 'react'
import {
  getTokens,
  getActiveTokenId,
  addToken,
  removeToken,
  setActiveToken,
  updateTokenLabel,
  updateTokenUsername,
  testToken,
  waitForTokenSync,
  subscribeTokens,
} from '../lib/duelsApi'
import { supabase } from '../lib/supabaseClient'
import { useTheme } from '../hooks/useTheme'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ScoutingTeamCard } from '../components/ScoutingTeamCard'
import { Input } from '../components/ui/Field'
import { PageHeader } from '../components/ui/PageHeader'
import { MetafyAccessSteps } from '../components/MetafyAccessSteps'
import { METAFY_JOIN_URL } from '../lib/access'
import { trackUsage } from '../lib/usage'
import { useRphLink } from '../hooks/useRphLink'
import { searchTournamentPlayers } from '../lib/tournamentHistoryApi'

async function metafyFetch(method) {
  const { data } = await supabase.auth.getSession()
  const accessToken = data.session?.access_token
  if (!accessToken) throw new Error('Not signed in')
  const res = await fetch('/api/metafy?endpoint=status', {
    method,
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!res.ok) throw new Error(`Metafy status request failed (${res.status})`)
  return res.json()
}

function useMetafyStatus() {
  const [status, setStatus] = useState(null) // null while loading, else { connected, hasAccess?, lastSyncedAt? }
  const [error, setError] = useState(null)

  async function refresh() {
    try {
      const result = await metafyFetch('GET')
      setStatus(result)
      setError(null)
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    let cancelled = false
    metafyFetch('GET')
      .then(result => { if (!cancelled) { setStatus(result); setError(null) } })
      .catch(err => { if (!cancelled) setError(err.message) })
    return () => { cancelled = true }
  }, [])

  return { status, error, refresh }
}

async function connectMetafy() {
  const { data } = await supabase.auth.getSession()
  const accessToken = data.session?.access_token
  if (!accessToken) throw new Error('Not signed in')

  const clientId = import.meta.env.VITE_METAFY_CLIENT_ID
  if (!clientId) throw new Error('Metafy integration is not configured yet')

  // Fixed rather than derived from window.location.origin: this deployment
  // has several valid aliases (inkbornforge.com, www.inkbornforge.com, the
  // various *-tkwidmers-projects.vercel.app preview
  // ones, ...), but Metafy's OAuth app only accepts the one exact
  // redirect_uri registered in its dashboard
  // (metafy.gg/account/settings/oauth) — so this must always send that same
  // one regardless of which alias the visitor happens to be on.
  const redirectUri = 'https://www.inkbornforge.com/api/metafy?endpoint=callback'
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'profile purchases',
    state: accessToken,
  })
  window.location.href = `https://metafy.gg/auth/authorize?${params.toString()}`
}

const THEME_CHOICES = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

function AppearanceCard() {
  const { theme, resolvedTheme, setTheme } = useTheme()

  return (
    <Card
      className="p-6"
      title="Appearance"
      description="Choose a color theme. It applies to every page and is remembered on this device."
    >

      <div role="radiogroup" aria-label="Color theme" className="flex flex-wrap gap-2">
        {THEME_CHOICES.map(choice => {
          const isSelected = theme === choice.value
          return (
            <button
              key={choice.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setTheme(choice.value)}
              className={`text-sm font-medium px-4 py-2 rounded border transition-colors ${
                isSelected
                  ? 'border-gray-900 bg-gray-900 text-white'
                  : 'border-gray-300 text-gray-700 hover:border-gray-900'
              }`}
            >
              {choice.label}
            </button>
          )
        })}
      </div>

      {theme === 'system' && (
        <p className="text-xs text-gray-400 mt-3">
          Following your device setting, currently {resolvedTheme}.
        </p>
      )}
    </Card>
  )
}

// Link the Play Hub player you are: search the Tournament History archive by
// name and pick yourself. Unverified: it only decides whose standing the
// tournament pages put first.
function PlayHubCard() {
  const { signedIn, link, save, clear } = useRphLink()
  const [name, setName] = useState('')
  const [found, setFound] = useState([])
  const [error, setError] = useState(null)
  const fail = (err) => setError(err.message)
  const q = name.trim()

  useEffect(() => {
    if (q.length < 3) return
    const t = setTimeout(() => searchTournamentPlayers(q).then((r) => setFound(r.players)).catch(fail), 300)
    return () => clearTimeout(t)
  }, [q])

  return (
    <Card className="p-6" title="Play Hub account" description="Link the player you are on Ravensburger Play Hub. Tournament Lookup and the DLC Hub then put your standing, tiebreakers and cut outlook at the top of any event you are in.">
      {!signedIn ? (
        <p className="text-sm text-gray-500">Sign in to link your Play Hub player.</p>
      ) : link ? (
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm">
            <div className="font-medium text-gray-900">{link.name}</div>
            <div className="text-xs text-gray-500">Play Hub player #{link.playerId}</div>
          </div>
          <Button size="sm" onClick={() => clear().catch(fail)}>Unlink</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Input className="w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="Search your Play Hub name…" aria-label="Search your Play Hub name" />
          {q.length >= 3 && found.length > 0 && (
            <ul className="divide-y divide-gray-100 border border-gray-200 rounded max-h-72 overflow-y-auto">
              {found.map((p) => (
                <li key={p.playerId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span>
                    <span className="text-gray-900">{p.playerName}</span>
                    {p.lastSeenEventName && <span className="block text-xs text-gray-500">Last seen: {p.lastSeenEventName}</span>}
                  </span>
                  <Button size="sm" variant="primary" onClick={() => save(p.playerId, p.playerName).catch(fail)}>This is me</Button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-gray-500">Searches players in the Tournament History archive (the majors).</p>
        </div>
      )}
      {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
    </Card>
  )
}

function useTokenStore() {
  const [tokens, setTokens] = useState(() => getTokens())
  const [activeId, setActiveId] = useState(() => getActiveTokenId())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    function sync() {
      if (cancelled) return
      setTokens(getTokens())
      setActiveId(getActiveTokenId())
      setLoading(false)
    }
    // Covers the sync already having finished (or being in flight) by the
    // time this mounts, AND any real sync that only completes afterward —
    // e.g. on a hard refresh, AuthProvider's initTokenSync() kicks off
    // asynchronously after its own auth check resolves, which can finish
    // well after this component's initial mount.
    waitForTokenSync().then(sync)
    const unsubscribe = subscribeTokens(sync)
    return () => { cancelled = true; unsubscribe() }
  }, [])

  function refresh() {
    setTokens(getTokens())
    setActiveId(getActiveTokenId())
  }

  return { tokens, activeId, loading, refresh }
}

export function SettingsPage() {
  const { tokens, activeId, loading, refresh } = useTokenStore()
  const { status: metafyStatus, refresh: refreshMetafy } = useMetafyStatus()
  const [metafyBanner, setMetafyBanner] = useState(null) // null | 'connected' | 'error'
  const [metafyBusy, setMetafyBusy] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const metafyResult = params.get('metafy')
    if (metafyResult === 'connected' || metafyResult === 'error') {
      setMetafyBanner(metafyResult)
      params.delete('metafy')
      const newSearch = params.toString()
      window.history.replaceState({}, '', window.location.pathname + (newSearch ? `?${newSearch}` : ''))
      if (metafyResult === 'connected') refreshMetafy()
    }
    // Only meant to run once, reading the query param set by the OAuth
    // redirect on mount — not meant to re-run if refreshMetafy changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleConnectMetafy() {
    setMetafyBusy(true)
    try {
      await connectMetafy()
    } catch {
      setMetafyBanner('error')
      setMetafyBusy(false)
    }
  }

  async function handleDisconnectMetafy() {
    setMetafyBusy(true)
    try {
      await metafyFetch('DELETE')
      await refreshMetafy()
    } finally {
      setMetafyBusy(false)
    }
  }

  // Per-token UI state
  const [showToken, setShowToken] = useState({}) // id → bool
  const [editLabel, setEditLabel] = useState({}) // id → string | undefined
  const [editUsername, setEditUsername] = useState({}) // id → string | undefined
  const [testStatus, setTestStatus] = useState({}) // id → null|'loading'|'ok'|{error}
  const [rowError, setRowError] = useState({}) // id → string | undefined

  // Add-token form
  const [newLabel, setNewLabel] = useState('')
  const [newTokenValue, setNewTokenValue] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [addStatus, setAddStatus] = useState(null) // null | 'added' | { error }

  function toggleShow(id) {
    setShowToken(prev => ({ ...prev, [id]: !prev[id] }))
  }

  async function handleActivate(id) {
    try {
      await setActiveToken(id)
      refresh()
    } catch (err) {
      setRowError(prev => ({ ...prev, [id]: err.message }))
    }
  }

  async function handleRemove(id) {
    try {
      await removeToken(id)
      refresh()
      setTestStatus(prev => { const n = { ...prev }; delete n[id]; return n })
      setShowToken(prev => { const n = { ...prev }; delete n[id]; return n })
      setEditLabel(prev => { const n = { ...prev }; delete n[id]; return n })
      setEditUsername(prev => { const n = { ...prev }; delete n[id]; return n })
      setRowError(prev => { const n = { ...prev }; delete n[id]; return n })
    } catch (err) {
      setRowError(prev => ({ ...prev, [id]: err.message }))
    }
  }

  async function handleLabelBlur(id) {
    const label = editLabel[id]
    if (label !== undefined) {
      try {
        await updateTokenLabel(id, label)
        refresh()
      } catch (err) {
        setRowError(prev => ({ ...prev, [id]: err.message }))
      }
      setEditLabel(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  function handleLabelKeyDown(id, e) {
    if (e.key === 'Enter') e.target.blur()
    if (e.key === 'Escape') {
      setEditLabel(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  async function handleUsernameBlur(id) {
    const username = editUsername[id]
    if (username !== undefined) {
      try {
        await updateTokenUsername(id, username)
        refresh()
      } catch (err) {
        setRowError(prev => ({ ...prev, [id]: err.message }))
      }
      setEditUsername(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  function handleUsernameKeyDown(id, e) {
    if (e.key === 'Enter') e.target.blur()
    if (e.key === 'Escape') {
      setEditUsername(prev => { const n = { ...prev }; delete n[id]; return n })
    }
  }

  async function handleTest(id, token) {
    setTestStatus(prev => ({ ...prev, [id]: 'loading' }))
    try {
      await testToken(token)
      setTestStatus(prev => ({ ...prev, [id]: 'ok' }))
    } catch (err) {
      setTestStatus(prev => ({ ...prev, [id]: { error: err.message } }))
    }
  }

  async function handleAdd() {
    if (!newTokenValue.trim()) return
    try {
      await addToken(newLabel, newTokenValue)
      setNewLabel('')
      setNewTokenValue('')
      setShowNew(false)
      setAddStatus('added')
      setTimeout(() => setAddStatus(null), 2000)
      refresh()
    } catch (err) {
      setAddStatus({ error: err.message })
    }
  }

  return (
    <div className="w-full px-6 py-8">
      <PageHeader title="Settings" description="Configure appearance, integrations, and API tokens." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-1 lg:order-2 flex flex-col gap-6">
          <AppearanceCard />
          <PlayHubCard />
          <ScoutingTeamCard />

          <Card
            className="p-6"
            title={
              <span className="flex items-center gap-2">
                <img src="/metafy-icon.svg" alt="" className="h-5 w-auto shrink-0" />
                Metafy
              </span>
            }
            description="Supporter access comes from Metafy, but a subscription alone doesn't unlock anything: your Metafy account has to be connected to this one."
          >
            <div className="mb-5">
              <MetafyAccessSteps signedIn onSettings from="settings" />
            </div>

            {metafyBanner === 'connected' && (
              <p className="text-sm text-green-600 font-medium mb-4">✓ Metafy connected.</p>
            )}
            {metafyBanner === 'error' && (
              <p className="text-sm text-red-600 font-medium mb-4">Something went wrong connecting Metafy. Please try again.</p>
            )}

            {metafyStatus === null && (
              <p className="text-sm text-gray-400">Loading Metafy status…</p>
            )}

            {metafyStatus?.connected === false && (
              <Button variant="primary" onClick={handleConnectMetafy} disabled={metafyBusy}>
                {metafyBusy ? 'Connecting…' : 'Connect Metafy'}
              </Button>
            )}

            {metafyStatus?.connected === true && (
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900">Connected</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {metafyStatus.hasAccess
                      ? 'Active subscriber. Supporter tools are unlocked.'
                      : <>No active subscription to The Forge tier. <a href={METAFY_JOIN_URL} target="_blank" rel="noopener noreferrer" className="text-gray-900 underline hover:text-forge-ink" onClick={() => trackUsage('metafy_click', { from: 'settings' })}>Subscribe or upgrade on Metafy</a>; access follows within about half an hour, or reconnect to apply it now.</>}
                  </p>
                </div>
                <Button variant="danger" size="sm" className="mt-3" onClick={handleDisconnectMetafy} disabled={metafyBusy}>
                  {metafyBusy ? 'Disconnecting…' : 'Disconnect'}
                </Button>
              </div>
            )}
          </Card>
        </div>

        <Card
          className="p-6 lg:col-span-2 lg:order-1"
          title="duels.ink API Tokens"
          description={<>
            Add tokens for each team member. Get tokens from the API section at{' '}
            <a
              href="https://duels.ink/settings"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-gray-900 transition-colors"
            >
              duels.ink/settings
            </a>
            . The <span className="font-medium text-gray-700">active</span> token is used when loading match history. Tokens are saved to your account, encrypted, and available on any device you sign into.
          </>}
        >

          {loading && (
            <p className="text-sm text-gray-400 mb-5">Loading your tokens…</p>
          )}

          {!loading && tokens.length > 0 && (
            <div className="mb-6 space-y-3">
              {tokens.map(t => {
                const isActive = t.id === activeId || (activeId === null && tokens[0].id === t.id)
                const labelValue = editLabel[t.id] !== undefined ? editLabel[t.id] : t.label
                const usernameValue = editUsername[t.id] !== undefined ? editUsername[t.id] : (t.username ?? '')
                const status = testStatus[t.id]
                const visible = showToken[t.id] ?? false
                const error = rowError[t.id]

                return (
                  <div
                    key={t.id}
                    className={`border rounded-lg p-4 transition-colors ${isActive ? 'border-gray-900 bg-gray-50' : 'border-gray-200'}`}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      {/* Active toggle */}
                      <button
                        type="button"
                        onClick={() => handleActivate(t.id)}
                        title={isActive ? 'Active token' : 'Set as active'}
                        className={`w-4 h-4 rounded-full border-2 flex-shrink-0 transition-colors ${
                          isActive
                            ? 'border-gray-900 bg-gray-900'
                            : 'border-gray-300 hover:border-gray-500'
                        }`}
                        aria-pressed={isActive}
                      />

                      {/* Label */}
                      <input
                        type="text"
                        value={labelValue}
                        onChange={e => setEditLabel(prev => ({ ...prev, [t.id]: e.target.value }))}
                        onBlur={() => handleLabelBlur(t.id)}
                        onKeyDown={e => handleLabelKeyDown(t.id, e)}
                        className="flex-1 text-sm font-medium text-gray-900 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-gray-900 focus:outline-none py-0.5 transition-colors"
                        aria-label="Token label"
                      />

                      {isActive && (
                        <span className="text-xs font-medium text-gray-500 bg-gray-200 rounded px-2 py-0.5 flex-shrink-0">
                          Active
                        </span>
                      )}
                    </div>

                    {/* Username row */}
                    <div className="flex items-center gap-2 mb-2 pl-7">
                      <span className="text-xs text-gray-400 flex-shrink-0 w-20">Username</span>
                      <input
                        type="text"
                        value={usernameValue}
                        onChange={e => setEditUsername(prev => ({ ...prev, [t.id]: e.target.value }))}
                        onBlur={() => handleUsernameBlur(t.id)}
                        onKeyDown={e => handleUsernameKeyDown(t.id, e)}
                        placeholder="duels.ink username (optional)"
                        className="flex-1 text-xs text-gray-700 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-gray-900 focus:outline-none py-0.5 transition-colors placeholder:text-gray-300"
                        aria-label="duels.ink username"
                      />
                      {t.userId && (
                        <span className="text-xs text-gray-300 font-mono flex-shrink-0 truncate max-w-24" title={t.userId}>
                          {t.userId.slice(0, 8)}…
                        </span>
                      )}
                    </div>

                    {/* Token value row */}
                    <div className="flex items-center gap-2 mb-3">
                      <span className="font-mono text-xs text-gray-500 flex-1 truncate">
                        {visible ? t.token : '•'.repeat(Math.min(t.token.length, 40))}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleShow(t.id)}
                        className="text-xs text-gray-400 hover:text-gray-700 transition-colors flex-shrink-0"
                      >
                        {visible ? 'Hide' : 'Show'}
                      </button>
                    </div>

                    {/* Actions row */}
                    <div className="flex flex-wrap items-center gap-2">
                      {!isActive && (
                        <Button size="sm" onClick={() => handleActivate(t.id)}>
                          Set active
                        </Button>
                      )}
                      <Button size="sm" onClick={() => handleTest(t.id, t.token)} disabled={status === 'loading'}>
                        {status === 'loading' ? 'Testing…' : 'Test connection'}
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => handleRemove(t.id)}>
                        Remove
                      </Button>

                      {status && status !== 'loading' && (
                        <span className={`text-xs font-medium ${status === 'ok' ? 'text-green-600' : 'text-red-600'}`}>
                          {status === 'ok' ? '✓ Valid' : `✗ ${status.error}`}
                        </span>
                      )}
                    </div>

                    {error && (
                      <p className="text-xs text-red-600 mt-2">Failed to save: {error}</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {/* Add token form */}
          <div className="border border-dashed border-gray-300 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-700 mb-3">Add token</p>
            <div className="flex flex-col gap-2 mb-3">
              <Input
                type="text"
                value={newLabel}
                onChange={e => setNewLabel(e.target.value)}
                placeholder="Label (e.g. Alice's account)"
              />
              <div className="relative">
                <Input
                  type={showNew ? 'text' : 'password'}
                  value={newTokenValue}
                  onChange={e => setNewTokenValue(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleAdd()}
                  placeholder="Paste token here"
                  className="w-full font-mono pr-14"
                />
                <button
                  type="button"
                  onClick={() => setShowNew(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-700 transition-colors"
                >
                  {showNew ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={handleAdd} disabled={!newTokenValue.trim()}>
                Add token
              </Button>
              {addStatus === 'added' && (
                <span className="text-sm text-green-600 font-medium">Added</span>
              )}
              {addStatus && addStatus !== 'added' && (
                <span className="text-sm text-red-600 font-medium">Failed to save: {addStatus.error}</span>
              )}
            </div>
          </div>
        </Card>
        </div>
    </div>
  )
}
