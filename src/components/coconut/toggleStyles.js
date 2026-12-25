// The deck builder's two on/off looks: a bordered chip, and one segment of a
// joined button group.
export function chipTone(active) {
  return active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 text-gray-600 hover:border-gray-500'
}

export function segmentTone(active, idle = 'text-gray-600') {
  return active ? 'bg-gray-900 text-white' : `bg-white ${idle} hover:bg-gray-50`
}
