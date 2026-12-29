Add roster fetching to the app in /Users/drewball/Desktop/Projects/msf-companion-tool using only the official API.

Implement server routes:
- GET /api/roster — if signed in, page through GET /player/v1/roster until complete. Use perPage around 25. Fetch pages sequentially with a short delay. If the API returns 472 RESPONSE_TOO_LARGE, retry with a smaller page size.
- Join each roster entry to character metadata from GET /game/v1/characters, also paginated, using a client-credentials or player token as the spec requires.
- Cache the joined result in .data/roster-cache.json with fetchedAt.
- GET /api/roster?refresh=1 forces a new fetch.
- On 401, clear the session and tell the UI that access was revoked or expired.

Return a display model per character: id, name, power, level, yellow stars, red stars or diamonds, gear tier, ability levels, Iso-8 class/level if present, traits if available.

Do not scrape. Do not use datamines. Do not call undocumented website endpoints.

Done when: a signed-in request to /api/roster returns Drew’s live roster JSON from the official API, and a second request can be served from cache.
