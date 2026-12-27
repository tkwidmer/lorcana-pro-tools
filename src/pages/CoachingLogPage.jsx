import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { emptyForm, formFromSession, rowFromForm, sortSessions, filterSessions, openActionItems, toggleActionItem } from '../lib/coachingLog'
import { loadSessions, createSession, updateSession, deleteSession, loadShareToken, createShareToken, deleteShareToken } from '../lib/coachingLogStore'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Tabs, Tab } from '../components/ui/Tabs'
import { ShareWithCoach } from '../components/ShareWithCoach'
import { SessionList } from '../components/coachingLog/SessionList'
import { SessionView } from '../components/coachingLog/SessionView'
import { SessionForm } from '../components/coachingLog/SessionForm'
import { OpenActionItems } from '../components/coachingLog/OpenActionItems'
import { trackUsage } from '../lib/usage'
import { readJson, writeJson } from '../lib/localJson'

// The unsaved form, `{ id, form }` with id null for a new session: kept as it
// is typed so a closed tab mid-session doesn't lose the notes.
const DRAFT_KEY = 'lorcana_coaching_draft'

// The signed-in user's coaching sessions: the list on the left (or every open
// action item), the selected session or its form on the right. The selected
// session is `?session=<id>`. A share link shows the log read-only to a coach
// (CoachingLogSharedPage).
export function CoachingLogPage() {
  const { user } = useAuth()
  const userId = user?.id
  const [params, setParams] = useSearchParams()
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('sessions')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(() => readJson(DRAFT_KEY, null))
  const [saving, setSaving] = useState(false)
  const [shareToken, setShareToken] = useState(null)

  const fail = (err) => setError(err.message)
  const reload = useCallback(() => loadSessions().then(rows => setSessions(sortSessions(rows))).catch(fail), [])

  useEffect(() => {
    if (!userId) return
    reload()
    loadShareToken().then(setShareToken).catch(fail)
  }, [userId, reload])

  useEffect(() => {
    if (editing) writeJson(DRAFT_KEY, editing)
    else localStorage.removeItem(DRAFT_KEY)
  }, [editing])

  const shown = useMemo(() => filterSessions(sessions ?? [], query), [sessions, query])
  const groups = useMemo(() => openActionItems(sessions ?? []), [sessions])
  const openTotal = groups.reduce((n, g) => n + g.items.length, 0)
  const selected = shown.find(s => s.id === params.get('session')) ?? shown[0]

  const select = (id) => { setParams({ session: id }); setTab('sessions') }

  const save = () => {
    const row = rowFromForm(editing.form)
    setSaving(true)
    const saved = editing.id ? updateSession(editing.id, row).then(() => editing.id) : createSession(userId, row).then(s => s.id)
    saved
      .then(id => {
        trackUsage('tool_used', { tool: '/coaching-log', action: 'session_saved' })
        setEditing(null)
        setQuery('')
        select(id)
        return reload()
      })
      .catch(fail)
      .finally(() => setSaving(false))
  }

  const remove = (session) => {
    if (!window.confirm(`Delete "${session.title}" for good? Its notes, takeaways and action items go with it.`)) return
    deleteSession(session.id).then(reload).catch(fail)
  }

  // Show the tick at once, then save it; a failed save reloads what is stored.
  const toggle = (session, index) => {
    const action_items = toggleActionItem(session, index)
    setSessions(all => all.map(s => (s.id === session.id ? { ...s, action_items } : s)))
    updateSession(session.id, { action_items }).catch(err => { fail(err); reload() })
  }

  const share = () => createShareToken(userId).then(setShareToken).catch(fail)
  const stopSharing = () => deleteShareToken(userId).then(() => setShareToken(null)).catch(fail)

  return (
    <div className="w-full px-6 py-8">
      <PageHeader
        title="Coaching Log"
        description="Notes, key takeaways and action items from each coaching session."
        actions={!editing && <Button variant="primary" onClick={() => setEditing({ id: null, form: emptyForm(new Date()) })}>New session</Button>}
      />

      {error && <p className="text-red-700 mb-4">{error}</p>}

      {editing ? (
        <SessionForm
          form={editing.form}
          saving={saving}
          onChange={form => setEditing({ ...editing, form })}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      ) : sessions && (
        <div className="grid grid-cols-1 lg:grid-cols-[20rem_minmax(0,1fr)] gap-5 items-start">
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <Tabs>
              <Tab active={tab === 'sessions'} onClick={() => setTab('sessions')}>Sessions · {sessions.length}</Tab>
              <Tab active={tab === 'actions'} onClick={() => setTab('actions')}>Open action items · {openTotal}</Tab>
            </Tabs>
            <SessionList
              sessions={shown}
              selectedId={tab === 'sessions' ? selected?.id : null}
              onSelect={select}
              query={query}
              onQuery={setQuery}
              empty={sessions.length === 0 ? 'No sessions yet. Press New session to log your first one.' : 'No session matches that search.'}
            />
          </div>

          {tab === 'actions' ? (
            <OpenActionItems groups={groups} onToggle={toggle} onOpen={select} />
          ) : selected && (
            <SessionView
              session={selected}
              onToggle={index => toggle(selected, index)}
              actions={(
                <>
                  <Button size="sm" onClick={() => setEditing({ id: selected.id, form: formFromSession(selected) })}>Edit</Button>
                  <Button size="sm" variant="danger" onClick={() => remove(selected)}>Delete</Button>
                </>
              )}
            />
          )}
        </div>
      )}

      {sessions && !editing && (
        <ShareWithCoach
          className="mt-6"
          url={shareToken && `${window.location.origin}/coaching-log/shared/${shareToken}`}
          sharedText="Anyone with this link sees every session in your log as it is now, without signing in."
          onCreate={share}
          onStop={stopSharing}
        />
      )}
    </div>
  )
}
