The project directory already exists and is empty: /Users/drewball/Desktop/Projects/msf-companion-tool
Do not create a new directory. Do not create msf, msf-companion, or any other folder. Do not scaffold in the home directory or anywhere else.

Do this first:
- cd /Users/drewball/Desktop/Projects/msf-companion-tool
- Confirm you are in that directory. All later work happens inside it.
- If git is not already initialized there, run git init.
- Create the first files listed below. Do not assume any of them already exist.

Then scaffold a local project for a personal Marvel Strike Force companion. Do not call any network APIs yet.

Requirements:
- Stack: Node.js local server + plain HTML/CSS/JS UI. No React unless already necessary. No cloud deploy.
- Bind only to 127.0.0.1, default port 8787.
- Create this structure inside /Users/drewball/Desktop/Projects/msf-companion-tool:
  - package.json with a start script
  - server/ with a small HTTP server
  - public/ with index.html, styles.css, app.js
  - .env.example listing MSF_API_KEY, MSF_CLIENT_ID, MSF_CLIENT_SECRET, MSF_REDIRECT_URI, PORT
  - .gitignore covering .env, .data/, node_modules/
  - README.md with local run steps only
- The home page should show: app name, “Not connected”, and a disabled Connect button with the note “Auth arrives in the next step.”
- Add GET /health that returns JSON { ok: true }.
- Add a npm script so `npm start` runs the server.
- Do not commit secrets.
- Do not scrape Marvel Strike Force websites. Do not add placeholder roster data that pretends to be live.

Done when: /Users/drewball/Desktop/Projects/msf-companion-tool contains those first files, git is initialized, and `npm start` serves the page on http://127.0.0.1:8787 and /health returns ok.
