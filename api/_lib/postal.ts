// The origin the Set Championships page measures from: the first place in a
// GeoNames postalCodeSearchJSON response, or null when it lists none.
// GeoNames reports its own errors (bad username, quota) as a `status` object
// in a 200 response.
export function postalOrigin(data: any): { lat: number, lon: number, label: string } | null {
  if (data.status) throw new Error(`GeoNames: ${data.status.message}`)
  const place = data.postalCodes[0]
  if (!place) return null
  return { lat: place.lat, lon: place.lng, label: [place.placeName, place.adminName1].filter(Boolean).join(', ') }
}
