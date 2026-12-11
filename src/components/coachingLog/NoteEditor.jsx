import { useRef } from 'react'
import { wrapSelection, insertLink, bulletLines } from '../../lib/noteMarkup'
import { NOTES_MAX } from '../../lib/coachingLog'
import { Textarea } from '../ui/Field'
import { NoteText } from './NoteText'

const TOOL = 'min-w-8 h-7 px-2 rounded border border-transparent text-sm text-gray-900 hover:border-gray-300 hover:bg-white'

// The notes box: a textarea, a toolbar that inserts noteMarkup's marks
// (Ctrl/⌘ B, I and K do the same) and the formatted result beside it.
export function NoteEditor({ value, onChange }) {
  const ref = useRef(null)

  // Apply a noteMarkup edit to the selection, then restore the selection it returns.
  const apply = (edit, ...args) => {
    const el = ref.current
    const out = edit(value, el.selectionStart, el.selectionEnd, ...args)
    onChange(out.text)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(out.start, out.end) })
  }
  const bold = () => apply(wrapSelection, '**', 'bold text')
  const italic = () => apply(wrapSelection, '*', 'italic text')
  const link = () => apply(insertLink)

  const onKeyDown = (e) => {
    if (!(e.metaKey || e.ctrlKey)) return
    const run = { b: bold, i: italic, k: link }[e.key.toLowerCase()]
    if (!run) return
    e.preventDefault()
    run()
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1 p-1 border border-b-0 border-gray-300 rounded-t bg-gray-50">
          <button type="button" className={`${TOOL} font-bold`} title="Bold (Ctrl/⌘ B)" onClick={bold}>B</button>
          <button type="button" className={`${TOOL} italic`} title="Italic (Ctrl/⌘ I)" onClick={italic}>I</button>
          <button type="button" className={TOOL} title="Link (Ctrl/⌘ K)" onClick={link}>Link</button>
          <button type="button" className={TOOL} title="Bullet list" onClick={() => apply(bulletLines)}>• List</button>
          <span className="ml-auto pr-2 text-xs text-gray-500 tabular-nums">{value.length.toLocaleString()} / {NOTES_MAX.toLocaleString()}</span>
        </div>
        <Textarea
          ref={ref}
          aria-label="Notes"
          rows={14}
          maxLength={NOTES_MAX}
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          className="w-full flex-1 rounded-t-none leading-relaxed resize-y"
        />
      </div>
      <div className="flex flex-col min-w-0">
        <p className="h-9 flex items-center text-xs uppercase tracking-widest text-gray-500">How it reads once saved</p>
        <div className="flex-1 border border-dashed border-gray-300 rounded bg-white px-3 py-2">
          <NoteText text={value} />
        </div>
      </div>
    </div>
  )
}
