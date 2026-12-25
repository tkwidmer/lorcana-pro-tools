import { describe, it, expect } from 'vitest'
import { metafyAuthorizeUrl, METAFY_REDIRECT_URI } from '../metafyConnect'

describe('metafyAuthorizeUrl', () => {
  const url = new URL(metafyAuthorizeUrl('client-1', 'a.b c+d'))

  it('points at Metafy\'s authorize page', () => {
    expect(url.origin + url.pathname).toBe('https://metafy.gg/auth/authorize')
  })

  it('carries the OAuth parameters, the access token as state', () => {
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'client-1',
      redirect_uri: 'https://www.inkbornforge.com/api/metafy?endpoint=callback',
      scope: 'profile purchases',
      state: 'a.b c+d',
    })
  })

  it('always sends the one registered redirect URI', () => {
    expect(METAFY_REDIRECT_URI).toBe('https://www.inkbornforge.com/api/metafy?endpoint=callback')
    expect(metafyAuthorizeUrl('x', 'y')).toContain(encodeURIComponent(METAFY_REDIRECT_URI))
  })
})
