// A titled stat table of a Deck Doctor section. `columns` are the header
// labels: the first left-aligned, the rest right-aligned numbers. The rows
// (`<tr>`s) are the children.
export function StatTable({ title, columns, children }) {
  return (
    <div>
      <h3 className="font-display uppercase tracking-wide text-sm text-gray-900 mb-2">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
              {columns.map((label, i) => (
                <th
                  key={label}
                  className={`py-1 ${i < columns.length - 1 ? 'pr-3 ' : ''}font-semibold${i > 0 ? ' text-right' : ''}`}
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  )
}
