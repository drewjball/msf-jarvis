Add official Scopely Marvel Strike Force API authentication to the existing local app in /Users/drewball/Desktop/Projects/msf-companion-tool. Use only https://api.marvelstrikeforce.com and the OAuth endpoints documented in the MSF API spec:
- authorization: https://hydra-public.prod.m3.scopelypv.com/oauth2/auth
- token: https://hydra-public.prod.m3.scopelypv.com/oauth2/token

Read credentials from .env. Never commit .env. Never send MSF_API_KEY, client secret, access token, or refresh token to the browser.

Implement:
- GET /auth/login — start authorization-code + PKCE. Request scopes: openid offline m3p.f.pr.pro m3p.f.pr.ros m3p.f.pr.inv
- GET /auth/callback — exchange the code, store tokens in .data/tokens.json with file mode 600
- POST /auth/logout — delete local tokens
- GET /api/session — return { configured, signedIn, scopes } with no secrets
- A server-side helper that can obtain a client-credentials token for game-data calls
- A server-side MSF fetch helper that always sends x-api-key, User-Agent, and Authorization Bearer
- Token refresh that does not reuse a refresh token within 20 seconds; handle 473 GATED by waiting and retrying once
- UI: Connect button starts login; show Signed in / Signed out / Not configured / Access revoked

Constraints:
- Official API only. Do not scrape marvelstrikeforce.com, msf.gg, or api-prod.marvelstrikeforce.com.
- If .env is missing, fail clearly and do not invent credentials.
- Do not fetch the roster yet.

Done when: with valid .env, Connect completes Scopely sign-in and /api/session reports signedIn true; logout clears the session; a missing or revoked token shows a clear error.
