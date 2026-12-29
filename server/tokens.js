const fs = require("fs");
const path = require("path");
const { ROOT } = require("./env");

const DATA_DIR = path.join(ROOT, ".data");
const TOKENS_PATH = path.join(DATA_DIR, "tokens.json");
const STATE_PATH = path.join(DATA_DIR, "session-state.json");

function ensureDataDir() {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function writeSecretJson(filePath, value) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.chmodSync(filePath, 0o600);
}

function readTokens() {
  return readJson(TOKENS_PATH);
}

function writeTokens(tokenResponse) {
  const expiresIn = Number(tokenResponse.expires_in) || 3600;
  const record = {
    access_token: tokenResponse.access_token,
    refresh_token: tokenResponse.refresh_token || null,
    token_type: tokenResponse.token_type || "Bearer",
    scope: tokenResponse.scope || "",
    expires_at: Date.now() + expiresIn * 1000,
    obtained_at: Date.now(),
  };
  writeSecretJson(TOKENS_PATH, record);
  writeSessionState({ revoked: false, lastError: null });
  return record;
}

function clearTokens() {
  if (fs.existsSync(TOKENS_PATH)) fs.unlinkSync(TOKENS_PATH);
}

function readSessionState() {
  return readJson(STATE_PATH) || { revoked: false, lastError: null };
}

function writeSessionState(state) {
  writeSecretJson(STATE_PATH, state);
}

function markRevoked(message) {
  clearTokens();
  writeSessionState({
    revoked: true,
    lastError: message || "Access revoked or token rejected",
  });
}

function clearRevoked() {
  writeSessionState({ revoked: false, lastError: null });
}

module.exports = {
  DATA_DIR,
  TOKENS_PATH,
  readTokens,
  writeTokens,
  writeSecretJson,
  clearTokens,
  readSessionState,
  writeSessionState,
  markRevoked,
  clearRevoked,
};
