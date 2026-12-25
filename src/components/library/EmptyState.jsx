// The dashed box a Library tab shows when it has nothing to list.
export function EmptyState({ message, children }) {
  return (
    <div className="text-center py-16 border-2 border-dashed border-gray-200 rounded-lg text-gray-500">
      <div className="text-sm mb-2">{message}</div>
      {children}
    </div>
  )
}
