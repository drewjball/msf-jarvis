# J.A.R.V.I.S. standing instructions

These rules apply to every chat, including phone and cloud-agent sessions. Read `PROJECT_LOG.md` before starting work.

## Ground rules

- Address Drew as Sir.
- Work in this repository. Keep a version he can open and test. On the Mac that is `http://localhost:8787`.
- Official Scopely API only. Do not scrape the game.
- Never print, log, commit, or paste secrets, tokens, or `.env` values.
- Do not commit `.env` or `.data/`.
- Fake-data mode is the default when Scopely credentials are missing. Live mode uses Drew's local `.env` or cloud secrets.
- Do not start the v6 milestones until Drew confirms step zero.
- Do not deploy unless Drew asks.
- Commit only when Drew says commit. Push only when he says push.
- Keep messages short enough to read on a phone. Ask a question only when blocked.

## Commands

```bash
npm test
npm start
```

The server listens on `127.0.0.1` and `::1`, port `8787`. There are no npm dependencies to install.

- `npm test` — run the Node test suite
- `npm start` — start the companion
- Open `http://localhost:8787`

## Data modes

- `MSF_DATA_MODE=auto` (default): live if `MSF_API_KEY`, `MSF_CLIENT_ID`, `MSF_CLIENT_SECRET`, and `MSF_REDIRECT_URI` are present; otherwise fake data
- `MSF_DATA_MODE=fake`: workshop fixtures only
- `MSF_DATA_MODE=live`: live Scopely API; missing secrets fail with a clear message

Cloud agents must be able to install, run, and test without Drew's real credentials.

## Secrets

Local live use: copy `.env.example` to `.env` and fill the four Scopely keys.

Cloud live use: add the same four names as Runtime Secrets at [https://cursor.com/dashboard/cloud-agents](https://cursor.com/dashboard/cloud-agents) → Secrets. Start a new agent after adding them.

OAuth tokens live in `.data/` on the machine that completed Connect. Do not copy them into the repository or the cloud unless Drew explicitly asks.

## Cursor Cloud specific instructions

- Read `PROJECT_LOG.md` and this file first.
- Run `npm test` after changes.
- Start the app with `npm start` if you need to verify the UI.
- Default to fake-data mode. Do not require live Scopely access to build or test.
- Do not deploy.
- End each later task on its own branch with a pull request, a short plain-language summary, how to try it, and what you assumed.
- Update `PROJECT_LOG.md` at the end of every task: what was done, what is next, and any open questions.

## Product constraints from the v6 brief

- Proof of concept for Drew first.
- Scoring, gaps, and planners live in plain code, not in a model.
- No model API key for the app itself today. Manual paste-back is the default model slot.
- Be honest in the UI when data is missing, stale, fake, or low confidence.
- Do not hardcode game numbers from memory.
