Build the roster view UI for the app in /Users/drewball/Desktop/Projects/msf-companion-tool. This is the MVP.

The page should:
- Show connection state and last sync time
- Provide Sync roster
- Render a table of the signed-in roster
- Columns: name, power, level, stars, red stars/diamonds, gear tier, abilities, Iso-8
- Filters: name search, trait if present, min gear, min power
- Sort by power, name, level, gear
- Empty, loading, error, revoked-access, and not-configured states
- Work entirely against the local server routes; the browser must not call the Scopely API directly

Keep the visual design simple and readable. No team recommendations yet.

Done when: after sign-in, Sync roster displays the live roster in the browser, filters work, and errors are readable.
