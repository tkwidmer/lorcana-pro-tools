// A bordered box under a small caps caption: the page's charts and tables.
export function Panel({ title, children }) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div className="bg-gray-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
        {title}
      </div>
      {children}
    </div>
  )
}

// A Panel holding a table; `columns` are the header labels, the first
// left-aligned and the rest right, the last hidden on phones.
export function TablePanel({ title, columns, children }) {
  return (
    <Panel title={title}>
      <table className="w-full text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-400">
          <tr>
            {columns.map((label, i) => (
              <th
                key={label}
                className={i === 0 ? 'text-left px-4 py-2' : `text-right px-4 py-2${i === columns.length - 1 ? ' hidden sm:table-cell' : ''}`}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </Panel>
  )
}
