import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './useAuth'

// The Play Hub player the signed-in user linked in Settings (`rph_links`,
// migration 045): `{ playerId, name }`, or null when signed out or unlinked.
// `save` and `clear` throw on error.
export function useRphLink() {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState({ userId: null, link: null })

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    supabase.from('rph_links').select('player_id, name').maybeSingle().then(({ data, error }) => {
      if (error) throw error
      if (!cancelled) setState({ userId, link: data && { playerId: data.player_id, name: data.name } })
    })
    return () => { cancelled = true }
  }, [userId])

  async function save(playerId, name) {
    const { error } = await supabase.from('rph_links').upsert({ user_id: userId, player_id: String(playerId), name })
    if (error) throw error
    setState({ userId, link: { playerId: String(playerId), name } })
  }

  async function clear() {
    const { error } = await supabase.from('rph_links').delete().eq('user_id', userId)
    if (error) throw error
    setState({ userId, link: null })
  }

  return { signedIn: Boolean(userId), link: state.userId === userId ? state.link : null, save, clear }
}
