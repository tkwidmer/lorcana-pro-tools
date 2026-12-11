import { useState } from 'react'
import { Button } from './ui/Button'
import { Input } from './ui/Field'

// The "Share with your coach" card of the Review Queue and the Coaching Log.
// Each tool has its own link: `url` is null until the owner creates one;
// `sharedText` says what a coach sees through it.
export function ShareWithCoach({ url, sharedText, onCreate, onStop, className = '' }) {
  const [copied, setCopied] = useState(false)

  return (
    <div className={`border border-gray-200 rounded bg-white px-4 py-3 ${className}`}>
      <h2 className="font-display uppercase tracking-wide text-gray-900">Share with your coach</h2>
      {url ? (
        <>
          <p className="text-sm text-gray-600 mb-2">{sharedText}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Input readOnly value={url} onFocus={e => e.target.select()} className="flex-1 min-w-64" />
            <Button variant="primary" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy link'}</Button>
            <Button variant="danger" onClick={onStop}>Stop sharing</Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-600 flex-1">Make a private link your coach can open without an account. Stop sharing any time and the link stops working.</p>
          <Button variant="primary" onClick={onCreate}>Create share link</Button>
        </div>
      )}
    </div>
  )
}
