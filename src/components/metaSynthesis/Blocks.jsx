// Renders a synthesis block sequence — plain paragraphs and labeled bullet
// lists — from metaSynthesis.js's { type: 'text' | 'list', ... } shape.
export function Blocks({ blocks }) {
  return blocks.map((b, i) => b.type === 'list' ? (
    <div key={i}>
      <p className="text-gray-800 leading-relaxed mb-1">{b.intro}</p>
      <ul className="list-disc list-inside space-y-0.5 text-gray-800 pl-1">
        {b.items.map((item, j) => <li key={j}>{item}</li>)}
      </ul>
    </div>
  ) : (
    <p key={i} className="text-gray-800 leading-relaxed">{b.text}</p>
  ))
}
