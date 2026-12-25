// The deck builder's sheet-style dialog: bottom sheet on a phone, centered
// card from `sm` up, closing on a click outside it.
export function Modal({ title, maxWidthClass, footerClassName, footer, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-0 sm:p-4" onClick={onClose}>
      <div
        className={`bg-white w-full ${maxWidthClass} rounded-t-2xl sm:rounded-xl border border-gray-200 max-h-[90vh] flex flex-col`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 shrink-0">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none px-1">×</button>
        </div>
        {children}
        <div className={`px-4 py-3 border-t border-gray-200 shrink-0 flex ${footerClassName}`}>
          {footer}
        </div>
      </div>
    </div>
  )
}
