# MSF Companion

Local Marvel Strike Force companion. Authentication uses the official Scopely API only.

## Configure credentials

1. Create an app in the MSF developer portal at [https://www.marvelstrikeforce.com/developer](https://www.marvelstrikeforce.com/developer) and register this exact redirect URI:

```text
http://localhost:8787/auth/callback
```

The website **Login** button is the generic Scopely site login. After that login, Scopely returns the code to its own page, `https://marvelstrikeforce.com/login-oauth`. That does not authorize this local app. Start sign-in from the local **Connect** button instead.

2. Copy the example env file and fill in the values:

```bash
cp .env.example .env
```

Required keys: `MSF_API_KEY`, `MSF_CLIENT_ID`, `MSF_CLIENT_SECRET`, `MSF_REDIRECT_URI`.

Do not commit `.env` or `.data/`.

## Run locally

```bash
npm start
```

The server listens on `127.0.0.1` and `::1`, port `8787`.

Open [http://localhost:8787](http://localhost:8787) and click **Connect**. That sends Scopely to the official authorization endpoint with `redirect_uri=http://localhost:8787/auth/callback`.

- **Not configured** — `.env` is missing or incomplete
- **Signed out** — credentials are present, but no Scopely session is stored
- **Signed in** — Scopely sign-in completed
- **Access revoked** — the stored token was rejected

Disconnect clears the local tokens.

After sign-in, **Sync roster** loads the live roster from the official API through the local server. The table can be filtered by name, trait, minimum gear, and minimum power, and sorted by power, name, level, or gear.

**Teams** builds five-character squads from owned characters for a chosen trait. **Upgrades** ranks the next official level, gear, ability, and Iso-8 spends for that recommended team. The local interface is a J.A.R.V.I.S. workshop console: dark HUD styling, system readouts, and the same roster, teams, and upgrades behaviour. The official API is beta, and Scopely may revoke access.
