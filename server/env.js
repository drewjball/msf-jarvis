const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ENV_PATH = path.join(ROOT, ".env");

const REQUIRED_KEYS = [
  "MSF_API_KEY",
  "MSF_CLIENT_ID",
  "MSF_CLIENT_SECRET",
  "MSF_REDIRECT_URI",
];

const OPTIONAL_KEYS = ["PORT", "MSF_DATA_MODE"];
const REGISTERED_REDIRECT_URI = "http://localhost:8787/auth/callback";
const DATA_MODES = new Set(["auto", "fake", "live"]);

function isAllowedRedirectUri(uri) {
  return uri === REGISTERED_REDIRECT_URI;
}

function parseEnvFile(contents) {
  const values = {};
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

function envFilePath() {
  return process.env.MSF_ENV_PATH || ENV_PATH;
}

function readProcessValue(key) {
  const value = process.env[key];
  if (value == null || value === "") return undefined;
  return value;
}

function mergeEnvValues(fileValues) {
  const values = { ...fileValues };
  for (const key of [...REQUIRED_KEYS, ...OPTIONAL_KEYS]) {
    const fromProcess = readProcessValue(key);
    if (fromProcess !== undefined) values[key] = fromProcess;
  }
  return values;
}

function requestedDataMode(values) {
  const raw = String(values.MSF_DATA_MODE || "auto")
    .trim()
    .toLowerCase();
  return DATA_MODES.has(raw) ? raw : "auto";
}

function liveConfigError({ missingFile, missingKeys, redirectUriInvalid }) {
  if (redirectUriInvalid) {
    return `Live mode needs MSF_REDIRECT_URI set to ${REGISTERED_REDIRECT_URI}. Copy .env.example to .env on this computer, or add that name in the Cursor Cloud Agents dashboard under Secrets.`;
  }
  if (missingFile && missingKeys.length === REQUIRED_KEYS.length) {
    return "Live mode needs Scopely credentials. Copy .env.example to .env on this computer, or add MSF_API_KEY, MSF_CLIENT_ID, MSF_CLIENT_SECRET, and MSF_REDIRECT_URI in the Cursor Cloud Agents dashboard under Secrets. Fake-data mode runs automatically when those secrets are absent.";
  }
  if (missingKeys.length) {
    return `Live mode is missing ${missingKeys.join(", ")}. Add the missing names to .env or to the Cursor Cloud Agents Secrets tab. Never commit secret values.`;
  }
  return null;
}

function loadEnv() {
  const filePath = envFilePath();
  const missingFile = !fs.existsSync(filePath);
  const fileValues = missingFile ? {} : parseEnvFile(fs.readFileSync(filePath, "utf8"));
  const values = mergeEnvValues(fileValues);
  const missingKeys = REQUIRED_KEYS.filter((key) => !values[key]);
  const redirectUriInvalid = Boolean(values.MSF_REDIRECT_URI) && !isAllowedRedirectUri(values.MSF_REDIRECT_URI);
  const liveConfigured = missingKeys.length === 0 && !redirectUriInvalid;
  const requestedMode = requestedDataMode(values);
  const dataMode = requestedMode === "auto" ? (liveConfigured ? "live" : "fake") : requestedMode;
  const fakeData = dataMode === "fake";
  const configured = fakeData || liveConfigured;
  const configError = configured
    ? null
    : liveConfigError({ missingFile, missingKeys, redirectUriInvalid });

  return {
    configured,
    liveConfigured,
    fakeData,
    dataMode,
    requestedMode,
    missingFile,
    missingKeys,
    redirectUriInvalid,
    configError,
    values,
  };
}

function getConfig() {
  const env = loadEnv();
  const port = Number(env.values.PORT || process.env.PORT) || 8787;
  return {
    ...env,
    apiKey: env.values.MSF_API_KEY || "",
    clientId: env.values.MSF_CLIENT_ID || "",
    clientSecret: env.values.MSF_CLIENT_SECRET || "",
    redirectUri: env.values.MSF_REDIRECT_URI || REGISTERED_REDIRECT_URI,
    redirectUriInvalid: Boolean(env.redirectUriInvalid),
    port,
    apiBase: "https://api.marvelstrikeforce.com",
    authUrl: "https://hydra-public.prod.m3.scopelypv.com/oauth2/auth",
    tokenUrl: "https://hydra-public.prod.m3.scopelypv.com/oauth2/token",
    userAgent: "MSFCompanion/0.1 (Server)",
    scopes: ["openid", "offline", "m3p.f.pr.pro", "m3p.f.pr.ros", "m3p.f.pr.inv"],
  };
}

module.exports = {
  ROOT,
  ENV_PATH,
  REQUIRED_KEYS,
  REGISTERED_REDIRECT_URI,
  isAllowedRedirectUri,
  loadEnv,
  getConfig,
};
