// A header or query value as one string: Node hands back an array when the
// name is repeated.
export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}
