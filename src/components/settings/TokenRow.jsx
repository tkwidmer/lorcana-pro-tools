import { useState } from 'react'
import { removeToken, setActiveToken, testToken, updateTokenLabel, updateTokenUsername } from '../../lib/duelsApi'
import { maskToken } from '../../lib/duelsTokens'
import { Button } from '../ui/Button'

// A text field that saves on blur. Enter blurs it, Escape drops the edit.
function InlineEdit({ value, onSave, ...inputProps }) {
  const [draft, setDraft] = useState() // undefined unless being edited

  async function commit() {
    if (draft === undefined) return
    await onSave(draft)
    setDraft(undefined)
  }

  return (
    <input
      type="text"
      value={draft ?? value}
      onChange={e => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={e => {
        if (e.key === 'Enter') e.target.blur()
        if (e.key === 'Escape') setDraft(undefined)
      }}
      {...inputProps}
    />
  )
}

// One saved duels.ink token: its label and username (both edited in place),
// the masked value, and Set active / Test connection / Remove. `onChange` is
// called after a change is saved.
export function TokenRow({ token: t, isActive, onChange }) {
  const [visible, setVisible] = useState(false)
  const [testStatus, setTestStatus] = useState(null) // null | 'loading' | 'ok' | { error }
  const [error, setError] = useState()

  async function save(change) {
    try {
      await change()
      onChange()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleTest() {
    setTestStatus('loading')
    try {
      await testToken(t.token)
      setTestStatus('ok')
    } catch (err) {
      setTestStatus({ error: err.message })
    }
  }

  const activate = () => save(() => setActiveToken(t.id))

  return (
    <div className={`border rounded-lg p-4 transition-colors ${isActive ? 'border-gray-900 bg-gray-50' : 'border-gray-200'}`}>
      <div className="flex items-center gap-3 mb-3">
        <button
          type="button"
          onClick={activate}
          title={isActive ? 'Active token' : 'Set as active'}
          className={`w-4 h-4 rounded-full border-2 flex-shrink-0 transition-colors ${
            isActive
              ? 'border-gray-900 bg-gray-900'
              : 'border-gray-300 hover:border-gray-500'
          }`}
          aria-pressed={isActive}
        />

        <InlineEdit
          value={t.label}
          onSave={label => save(() => updateTokenLabel(t.id, label))}
          className="flex-1 text-sm font-medium text-gray-900 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-gray-900 focus:outline-none py-0.5 transition-colors"
          aria-label="Token label"
        />

        {isActive && (
          <span className="text-xs font-medium text-gray-500 bg-gray-200 rounded px-2 py-0.5 flex-shrink-0">
            Active
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 mb-2 pl-7">
        <span className="text-xs text-gray-400 flex-shrink-0 w-20">Username</span>
        <InlineEdit
          value={t.username ?? ''}
          onSave={username => save(() => updateTokenUsername(t.id, username))}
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

      <div className="flex items-center gap-2 mb-3">
        <span className="font-mono text-xs text-gray-500 flex-1 truncate">
          {visible ? t.token : maskToken(t.token)}
        </span>
        <button
          type="button"
          onClick={() => setVisible(v => !v)}
          className="text-xs text-gray-400 hover:text-gray-700 transition-colors flex-shrink-0"
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!isActive && (
          <Button size="sm" onClick={activate}>
            Set active
          </Button>
        )}
        <Button size="sm" onClick={handleTest} disabled={testStatus === 'loading'}>
          {testStatus === 'loading' ? 'Testing…' : 'Test connection'}
        </Button>
        <Button variant="danger" size="sm" onClick={() => save(() => removeToken(t.id))}>
          Remove
        </Button>

        {testStatus && testStatus !== 'loading' && (
          <span className={`text-xs font-medium ${testStatus === 'ok' ? 'text-green-600' : 'text-red-600'}`}>
            {testStatus === 'ok' ? '✓ Valid' : `✗ ${testStatus.error}`}
          </span>
        )}
      </div>

      {error && (
        <p className="text-xs text-red-600 mt-2">Failed to save: {error}</p>
      )}
    </div>
  )
}
