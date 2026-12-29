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

function loadEnv() {
  if (!fs.existsSync(ENV_PATH)) {
    return {
      configured: false,
      missingFile: true,
      missingKeys: REQUIRED_KEYS.slice(),
      values: {},
    };
  }

  const values = parseEnvFile(fs.readFileSync(ENV_PATH, "utf8"));
  const missingKeys = REQUIRED_KEYS.filter((key) => !values[key]);
  return {
    configured: missingKeys.length === 0,
    missingFile: false,
    missingKeys,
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
    redirectUri:
      env.values.MSF_REDIRECT_URI || "http://localhost:8787/auth/callback",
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
  loadEnv,
  getConfig,
};
