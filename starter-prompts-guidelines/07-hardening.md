Harden the app in /Users/drewball/Desktop/Projects/msf-companion-tool without adding new product features.

Check and fix:
- Secrets never appear in logs, HTML, or git
- Server listens on 127.0.0.1 only
- Sequential API fetching, pagination, 472 retry, 401 revoke handling, 473 refresh gating
- Cache timestamps and a manual refresh
- README instructions for portal setup, .env, npm start, and disconnect
- A short note that the official API is beta and access can be revoked

Done when: a fresh clone can be configured from README alone, and the app fails safely when credentials or API access are missing.
