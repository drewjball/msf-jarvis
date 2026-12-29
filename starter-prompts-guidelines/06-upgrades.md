Add an Upgrades view to the app in /Users/drewball/Desktop/Projects/msf-companion-tool using official API data only.

Requirements:
- Read inventory from GET /player/v1/inventory if the signed-in scopes allow it
- Read upgrade costs from official game endpoints such as /game/v1/upgradeData
- For characters on a chosen recommended team, list the next useful spends: level, gear tier, abilities, Iso-8
- Rank those spends by whether inventory can pay for them now, then by impact on the selected team
- If inventory scope is missing, still show the next targets, and say that affordability is unknown
- Paginate, cache, and handle revoked access the same way as the roster

Do not scrape farming guides. Do not invent costs.

Done when: after roster sync, Upgrades shows a ranked list of next spends for a selected team, grounded in official upgrade data.
