// The one reader and writer of JSON kept in localStorage.

const kindOf = value => (Array.isArray(value) ? 'array' : typeof value)

// The value stored under `key`, or `empty` when the key is missing, its text is
// not JSON, storage cannot be read, or the value is not the kind `empty` is: an
// array for an array, a plain object for an object, a number for a number, and
// so on. Pass null as `empty` for "an object, or nothing". A stored null always
// reads as `empty`.
export function readJson(key, empty) {
  let value
  try {
    value = JSON.parse(localStorage.getItem(key))
  } catch {
    return empty
  }
  return value !== null && kindOf(value) === kindOf(empty) ? value : empty
}

// Stores `value` under `key` as JSON. Throws when storage refuses the write.
export function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}
