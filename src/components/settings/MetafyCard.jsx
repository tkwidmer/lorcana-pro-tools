import { useEffect, useState } from 'react'
import { METAFY_JOIN_URL } from '../../lib/access'
import { metafyAuthorizeUrl } from '../../lib/metafyConnect'
import { supabase } from '../../lib/supabaseClient'
import { trackUsage } from '../../lib/usage'
import { MetafyAccessSteps } from '../MetafyAccessSteps'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

async function accessToken() {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Not signed in')
  return token
}

async function metafyFetch(method) {
  const res = await fetch('/api/metafy?endpoint=status', {
    method,
    headers: { Authorization: `Bearer ${await accessToken()}` },
  })
  if (!res.ok) throw new Error(`Metafy status request failed (${res.status})`)
  return res.json()
}

async function connectMetafy() {
  const token = await accessToken()
  const clientId = import.meta.env.VITE_METAFY_CLIENT_ID
  if (!clientId) throw new Error('Metafy integration is not configured yet')
  window.location.href = metafyAuthorizeUrl(clientId, token)
}

function useMetafyStatus() {
  const [status, setStatus] = useState(null) // null while loading, else { connected, hasAccess?, lastSyncedAt? }

  async function refresh() {
    try {
      setStatus(await metafyFetch('GET'))
    } catch {
      // the card keeps showing what it last knew
    }
  }

  useEffect(() => {
    let cancelled = false
    metafyFetch('GET')
      .then(result => { if (!cancelled) setStatus(result) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  return { status, refresh }
}

// The Metafy card: the steps to supporter access, Connect / Disconnect, and
// the result of the OAuth round trip, which comes back as `?metafy=`.
export function MetafyCard() {
  const { status, refresh } = useMetafyStatus()
  const [banner, setBanner] = useState(() => { // null | 'connected' | 'error' | 'disconnect-error'
    const result = new URLSearchParams(window.location.search).get('metafy')
    return result === 'connected' || result === 'error' ? result : null
  })
  const [busy, setBusy] = useState(false)

  // The OAuth redirect's result is shown once: take it out of the address bar.
  useEffect(() => {
    if (!banner) return
    const params = new URLSearchParams(window.location.search)
    params.delete('metafy')
    const newSearch = params.toString()
    window.history.replaceState({}, '', window.location.pathname + (newSearch ? `?${newSearch}` : ''))
    if (banner === 'connected') refresh()
    // Runs once on mount, for the banner the page loaded with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleConnect() {
    setBusy(true)
    try {
      await connectMetafy()
    } catch {
      setBanner('error')
      setBusy(false)
    }
  }

  async function handleDisconnect() {
    setBusy(true)
    setBanner(null)
    try {
      await metafyFetch('DELETE')
      await refresh()
    } catch {
      setBanner('disconnect-error')
    } finally {
      setBusy(false)
    }
  }

  return (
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

      {banner === 'connected' && (
        <p className="text-sm text-green-600 font-medium mb-4">✓ Metafy connected.</p>
      )}
      {banner === 'error' && (
        <p className="text-sm text-red-600 font-medium mb-4">Something went wrong connecting Metafy. Please try again.</p>
      )}
      {banner === 'disconnect-error' && (
        <p className="text-sm text-red-600 font-medium mb-4">Something went wrong disconnecting Metafy. Please try again.</p>
      )}

      {status === null && (
        <p className="text-sm text-gray-400">Loading Metafy status…</p>
      )}

      {status?.connected === false && (
        <Button variant="primary" onClick={handleConnect} disabled={busy}>
          {busy ? 'Connecting…' : 'Connect Metafy'}
        </Button>
      )}

      {status?.connected === true && (
        <div className="border border-gray-200 rounded-lg p-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-gray-900">Connected</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {status.hasAccess
                ? 'Active subscriber. Supporter tools are unlocked.'
                : <>No active subscription to The Forge tier. <a href={METAFY_JOIN_URL} target="_blank" rel="noopener noreferrer" className="text-gray-900 underline hover:text-forge-ink" onClick={() => trackUsage('metafy_click', { from: 'settings' })}>Subscribe or upgrade on Metafy</a>; access follows within about half an hour, or reconnect to apply it now.</>}
            </p>
          </div>
          <Button variant="danger" size="sm" className="mt-3" onClick={handleDisconnect} disabled={busy}>
            {busy ? 'Disconnecting…' : 'Disconnect'}
          </Button>
        </div>
      )}
    </Card>
  )
}
