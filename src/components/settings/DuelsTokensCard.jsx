import { useEffect, useState } from 'react'
import { addToken, getActiveTokenId, getTokens, subscribeTokens, waitForTokenSync } from '../../lib/duelsApi'
import { activeToken } from '../../lib/duelsTokens'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Input } from '../ui/Field'
import { TokenRow } from './TokenRow'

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

function AddTokenForm({ onAdded }) {
  const [label, setLabel] = useState('')
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [status, setStatus] = useState(null) // null | 'added' | { error }

  async function handleAdd() {
    if (!value.trim()) return
    try {
      await addToken(label, value)
      setLabel('')
      setValue('')
      setShow(false)
      setStatus('added')
      setTimeout(() => setStatus(null), 2000)
      onAdded()
    } catch (err) {
      setStatus({ error: err.message })
    }
  }

  return (
    <div className="border border-dashed border-gray-300 rounded-lg p-4">
      <p className="text-sm font-medium text-gray-700 mb-3">Add token</p>
      <div className="flex flex-col gap-2 mb-3">
        <Input
          type="text"
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder="Label (e.g. Alice's account)"
        />
        <div className="relative">
          <Input
            type={show ? 'text' : 'password'}
            value={value}
            onChange={e => setValue(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAdd()}
            placeholder="Paste token here"
            className="w-full font-mono pr-14"
          />
          <button
            type="button"
            onClick={() => setShow(v => !v)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-gray-400 hover:text-gray-700 transition-colors"
          >
            {show ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="primary" onClick={handleAdd} disabled={!value.trim()}>
          Add token
        </Button>
        {status === 'added' && (
          <span className="text-sm text-green-600 font-medium">Added</span>
        )}
        {status && status !== 'added' && (
          <span className="text-sm text-red-600 font-medium">Failed to save: {status.error}</span>
        )}
      </div>
    </div>
  )
}

// The duels.ink API tokens: one row per saved token and the form to add one.
export function DuelsTokensCard({ className = '' }) {
  const { tokens, activeId, loading, refresh } = useTokenStore()
  const active = activeToken(tokens, activeId)

  return (
    <Card
      className={`p-6 ${className}`}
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
          {tokens.map(t => <TokenRow key={t.id} token={t} isActive={t.id === active.id} onChange={refresh} />)}
        </div>
      )}

      <AddTokenForm onAdded={refresh} />
    </Card>
  )
}
