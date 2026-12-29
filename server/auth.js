const crypto = require("crypto");
const { getConfig } = require("./env");
const { fakeMsfFetch } = require("./fake-data");
const {
  readTokens,
  writeTokens,
  clearTokens,
  readSessionState,
  markRevoked,
  clearRevoked,
} = require("./tokens");

const pendingLogins = new Map();
const REFRESH_GATE_MS = 20_000;
const PENDING_LOGIN_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_LOGINS = 20;
const logoutCsrfToken = base64Url(crypto.randomBytes(32));

let clientCredentialsCache = null;
let refreshInFlight = null;
let lastRefreshAt = 0;
let lastRefreshTokenUsed = null;

function base64Url(buffer) {
  return Buffer.from(buffer)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function createPkcePair() {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

function basicAuthHeader(clientId, clientSecret) {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
}

function parseScopes(scopeValue) {
  if (!scopeValue) return [];
  if (Array.isArray(scopeValue)) return scopeValue;
  return String(scopeValue)
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function prunePendingLogins(now = Date.now()) {
  for (const [state, pending] of pendingLogins.entries()) {
    if (!pending || now - pending.createdAt > PENDING_LOGIN_TTL_MS) {
      pendingLogins.delete(state);
    }
  }
}

function boundPendingLogins() {
  prunePendingLogins();
  while (pendingLogins.size >= MAX_PENDING_LOGINS) {
    let oldestState = null;
    let oldestAt = Infinity;
    for (const [state, pending] of pendingLogins.entries()) {
      if (pending.createdAt < oldestAt) {
        oldestAt = pending.createdAt;
        oldestState = state;
      }
    }
    if (oldestState == null) break;
    pendingLogins.delete(oldestState);
  }
}

function rememberPendingLogin(state, verifier, createdAt = Date.now()) {
  boundPendingLogins();
  pendingLogins.set(state, { verifier, createdAt });
}

function consumePendingLogin(state, now = Date.now()) {
  prunePendingLogins(now);
  const pending = pendingLogins.get(state);
  pendingLogins.delete(state);
  if (!pending) return null;
  if (now - pending.createdAt > PENDING_LOGIN_TTL_MS) return null;
  return pending;
}

function getLogoutCsrfToken() {
  return logoutCsrfToken;
}

function isValidLogoutCsrf(candidate) {
  if (typeof candidate !== "string" || !candidate) return false;
  const left = Buffer.from(candidate);
  const right = Buffer.from(logoutCsrfToken);
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function getSession() {
  const config = getConfig();
  if (config.fakeData) {
    return {
      configured: true,
      signedIn: true,
      scopes: ["fake-data"],
      revoked: false,
      missingFile: config.missingFile,
      missingKeys: config.missingKeys,
      error: null,
      csrfToken: logoutCsrfToken,
      dataMode: "fake",
      fakeData: true,
    };
  }
  const tokens = readTokens();
  const state = readSessionState();
  const signedIn = Boolean(config.configured && tokens && tokens.access_token && !state.revoked);
  return {
    configured: config.configured,
    signedIn,
    scopes: signedIn ? parseScopes(tokens.scope) : [],
    revoked: Boolean(state.revoked),
    missingFile: config.missingFile,
    missingKeys: config.missingKeys,
    error: config.configured ? state.lastError : config.configError,
    csrfToken: logoutCsrfToken,
    dataMode: config.dataMode,
    fakeData: false,
  };
}

function startLogin() {
  const config = getConfig();
  if (config.fakeData) {
    const error = new Error("Fake-data mode is active. Live Scopely sign-in is not used.");
    error.code = "FAKE_DATA";
    throw error;
  }
  if (!config.configured) {
    const error = new Error(config.configError || "Not configured: .env is missing or incomplete");
    error.code = "NOT_CONFIGURED";
    throw error;
  }

  const state = base64Url(crypto.randomBytes(16));
  const { verifier, challenge } = createPkcePair();
  rememberPendingLogin(state, verifier);

  const url = new URL(config.authUrl);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("scope", config.scopes.join(" "));
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

async function postForm(url, body, headers = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "User-Agent": getConfig().userAgent,
      ...headers,
    },
    body: new URLSearchParams(body),
  });

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { response, json };
}

async function exchangeCode({ code, state }) {
  const config = getConfig();
  if (config.fakeData) {
    const error = new Error("Fake-data mode is active. Live Scopely sign-in is not used.");
    error.code = "FAKE_DATA";
    throw error;
  }
  if (!config.configured) {
    const error = new Error(config.configError || "Not configured: .env is missing or incomplete");
    error.code = "NOT_CONFIGURED";
    throw error;
  }

  const pending = consumePendingLogin(state);
  if (!pending) {
    const error = new Error("Login state was missing or expired. Start Connect again.");
    error.code = "BAD_STATE";
    throw error;
  }

  const { response, json } = await postForm(
    config.tokenUrl,
    {
      grant_type: "authorization_code",
      code,
      redirect_uri: config.redirectUri,
      client_id: config.clientId,
      code_verifier: pending.verifier,
    },
    {
      Authorization: basicAuthHeader(config.clientId, config.clientSecret),
    }
  );

  if (!response.ok || !json || !json.access_token) {
    const error = new Error("Sign-in failed. Start Connect again.");
    error.code = "TOKEN_EXCHANGE_FAILED";
    error.status = response.status;
    throw error;
  }

  clearRevoked();
  return writeTokens(json);
}

function logout() {
  if (getConfig().fakeData) return;
  clearTokens();
  clearRevoked();
  clientCredentialsCache = null;
}

async function getClientCredentialsToken() {
  const config = getConfig();
  if (!config.configured) {
    const error = new Error("Not configured: .env is missing or incomplete");
    error.code = "NOT_CONFIGURED";
    throw error;
  }

  if (
    clientCredentialsCache &&
    clientCredentialsCache.expires_at > Date.now() + 30_000
  ) {
    return clientCredentialsCache.access_token;
  }

  const { response, json } = await postForm(
    config.tokenUrl,
    {
      grant_type: "client_credentials",
      client_id: config.clientId,
    },
    {
      Authorization: basicAuthHeader(config.clientId, config.clientSecret),
    }
  );

  if (!response.ok || !json || !json.access_token) {
    const error = new Error("Client credentials token request failed");
    error.code = "CLIENT_CREDENTIALS_FAILED";
    error.status = response.status;
    throw error;
  }

  const expiresIn = Number(json.expires_in) || 3600;
  clientCredentialsCache = {
    access_token: json.access_token,
    expires_at: Date.now() + expiresIn * 1000,
  };
  return clientCredentialsCache.access_token;
}

async function refreshPlayerToken() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const config = getConfig();
    const tokens = readTokens();
    if (!tokens || !tokens.refresh_token) {
      markRevoked("Access revoked or refresh token missing");
      const error = new Error("Access revoked or refresh token missing");
      error.code = "REVOKED";
      throw error;
    }

    const elapsed = Date.now() - lastRefreshAt;
    if (lastRefreshTokenUsed === tokens.refresh_token && elapsed < REFRESH_GATE_MS) {
      await new Promise((resolve) => setTimeout(resolve, REFRESH_GATE_MS - elapsed));
      const latest = readTokens();
      if (latest && latest.access_token && latest.expires_at > Date.now() + 15_000) {
        return latest;
      }
    }

    const attemptRefresh = async () => {
      lastRefreshAt = Date.now();
      lastRefreshTokenUsed = tokens.refresh_token;
      return postForm(
        `${config.apiBase}/util/v1/gatedRefresh`,
        {
          grant_type: "refresh_token",
          client_id: config.clientId,
          redirect_uri: config.redirectUri,
          refresh_token: tokens.refresh_token,
        },
        {
          Authorization: basicAuthHeader(config.clientId, config.clientSecret),
          "x-api-key": config.apiKey,
        }
      );
    };

    let { response, json } = await attemptRefresh();
    if (response.status === 473) {
      await new Promise((resolve) => setTimeout(resolve, REFRESH_GATE_MS));
      ({ response, json } = await attemptRefresh());
    }

    if (response.status === 401 || response.status === 403) {
      markRevoked("Access revoked");
      const error = new Error("Access revoked");
      error.code = "REVOKED";
      throw error;
    }

    if (!response.ok || !json || !json.access_token) {
      markRevoked("Access revoked or token refresh failed");
      const error = new Error("Access revoked or token refresh failed");
      error.code = "REVOKED";
      error.status = response.status;
      throw error;
    }

    return writeTokens({
      ...json,
      refresh_token: json.refresh_token || tokens.refresh_token,
      scope: json.scope || tokens.scope,
    });
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

async function getPlayerAccessToken() {
  const tokens = readTokens();
  const state = readSessionState();
  if (state.revoked) {
    const error = new Error(state.lastError || "Access revoked");
    error.code = "REVOKED";
    throw error;
  }
  if (!tokens || !tokens.access_token) {
    const error = new Error("Signed out");
    error.code = "SIGNED_OUT";
    throw error;
  }
  if (tokens.expires_at <= Date.now() + 30_000) {
    const refreshed = await refreshPlayerToken();
    return refreshed.access_token;
  }
  return tokens.access_token;
}

async function msfFetch(pathname, { method = "GET", tokenType = "player", query } = {}) {
  const config = getConfig();
  if (config.fakeData) {
    return fakeMsfFetch(pathname, { method, tokenType, query });
  }
  if (!config.configured) {
    const error = new Error(config.configError || "Not configured: .env is missing or incomplete");
    error.code = "NOT_CONFIGURED";
    throw error;
  }

  const token =
    tokenType === "client"
      ? await getClientCredentialsToken()
      : await getPlayerAccessToken();

  const url = new URL(pathname, config.apiBase);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    }
  }

  const response = await fetch(url, {
    method,
    headers: {
      "x-api-key": config.apiKey,
      "User-Agent": config.userAgent,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (response.status === 401) {
    if (tokenType === "player") markRevoked("Access revoked");
    const error = new Error("Access revoked");
    error.code = "REVOKED";
    error.status = 401;
    throw error;
  }

  return response;
}

module.exports = {
  getSession,
  startLogin,
  exchangeCode,
  logout,
  getClientCredentialsToken,
  getPlayerAccessToken,
  refreshPlayerToken,
  msfFetch,
  prunePendingLogins,
  rememberPendingLogin,
  consumePendingLogin,
  pendingLoginCount: () => pendingLogins.size,
  getLogoutCsrfToken,
  isValidLogoutCsrf,
  PENDING_LOGIN_TTL_MS,
  MAX_PENDING_LOGINS,
};
