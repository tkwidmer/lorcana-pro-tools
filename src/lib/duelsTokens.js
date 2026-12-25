// Pure helpers over the duels.ink token list duelsApi.js keeps
// ({ id, label, token, username, userId }).

// The token requests are made with: the one marked active, else the first.
export function activeToken(tokens, activeId) {
  return tokens.find(t => t.id === activeId) ?? tokens[0] ?? null
}

// A token as dots, one per character up to 40.
export const maskToken = (token) => '•'.repeat(Math.min(token.length, 40))
