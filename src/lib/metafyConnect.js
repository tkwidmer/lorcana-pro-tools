// Fixed rather than derived from window.location.origin: this deployment
// has several valid aliases (inkbornforge.com, www.inkbornforge.com, the
// various *-tkwidmers-projects.vercel.app preview
// ones, ...), but Metafy's OAuth app only accepts the one exact
// redirect_uri registered in its dashboard
// (metafy.gg/account/settings/oauth) — so this must always send that same
// one regardless of which alias the visitor happens to be on.
export const METAFY_REDIRECT_URI = 'https://www.inkbornforge.com/api/metafy?endpoint=callback'

// Where Connect Metafy sends the browser. `state` carries the Supabase access
// token so the callback knows which account to link.
export function metafyAuthorizeUrl(clientId, accessToken) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: METAFY_REDIRECT_URI,
    scope: 'profile purchases',
    state: accessToken,
  })
  return `https://metafy.gg/auth/authorize?${params.toString()}`
}
