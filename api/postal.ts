import { VercelRequest, VercelResponse } from '@vercel/node'
import { postalOrigin } from './_lib/postal.js'

// A postal code's coordinates and place name, from the GeoNames postal code
// database (CC BY 4.0), for the Set Championships page's distance filter.
// GeoNames needs an account name on every call, so the lookup runs here.
const COUNTRY_RE = /^[A-Z]{2}$/
const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const { country, code } = req.query
  if (typeof country !== 'string' || !COUNTRY_RE.test(country)) return res.status(400).json({ error: 'Missing or invalid country' })
  if (typeof code !== 'string' || !CODE_RE.test(code)) return res.status(400).json({ error: 'Missing or invalid code' })
  const username = process.env.GEONAMES_USERNAME
  if (!username) return res.status(500).json({ error: 'GEONAMES_USERNAME is not set' })

  try {
    const query = new URLSearchParams({ postalcode: code, country, maxRows: '1', username })
    const response = await fetch(`https://secure.geonames.org/postalCodeSearchJSON?${query}`)
    if (!response.ok) return res.status(502).json({ error: 'GeoNames error', status: response.status })
    const origin = postalOrigin(await response.json())
    if (!origin) return res.status(404).json({ error: 'Postal code not found' })
    // A postal code does not move: a day in the browser, a month at the CDN.
    res.status(200).setHeader('Cache-Control', 'public, max-age=86400, s-maxage=2592000').json(origin)
  } catch (e) {
    console.error('postal lookup failed', country, code, e)
    res.status(502).json({ error: 'Postal code lookup failed', detail: String(e) })
  }
}
