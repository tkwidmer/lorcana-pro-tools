import { parseNotes } from '../../lib/noteMarkup'

// Coaching Log notes, formatted. Renders noteMarkup's tree as elements, so
// nothing a note contains is ever treated as HTML.
export function NoteText({ text, className = '' }) {
  return (
    <div className={`space-y-3 text-gray-800 leading-relaxed ${className}`}>
      {parseNotes(text).map((block, i) => block.type === 'ul' ? (
        <ul key={i} className="list-disc pl-5 space-y-1">
          {block.items.map((item, j) => <li key={j}>{inline(item)}</li>)}
        </ul>
      ) : (
        <p key={i}>
          {block.lines.map((line, j) => <span key={j}>{j > 0 && <br />}{inline(line)}</span>)}
        </p>
      ))}
    </div>
  )
}

function inline(nodes) {
  return nodes.map((node, i) => {
    if (typeof node === 'string') return node
    if (node.type === 'strong') return <strong key={i}>{inline(node.children)}</strong>
    if (node.type === 'em') return <em key={i}>{inline(node.children)}</em>
    return <a key={i} href={node.href} target="_blank" rel="noreferrer" className="text-forge-ink underline break-words">{node.text}</a>
  })
}
