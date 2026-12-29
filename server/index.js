const http = require("http");
const fs = require("fs");
const path = require("path");
const { getConfig } = require("./env");
const {
  getSession,
  startLogin,
  exchangeCode,
  logout,
  isValidLogoutCsrf,
} = require("./auth");
const { getRoster } = require("./roster");
const { buildTeams } = require("./teams");
const { buildUpgrades } = require("./upgrades");

const HOSTS = ["127.0.0.1", "::1"];
const PUBLIC_DIR = path.join(__dirname, "..", "public");
const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  "Cache-Control": "no-store",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function withSecurityHeaders(headers = {}) {
  return { ...SECURITY_HEADERS, ...headers };
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(
    status,
    withSecurityHeaders({
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": Buffer.byteLength(payload),
    })
  );
  res.end(payload);
}

function redirect(res, location) {
  res.writeHead(302, withSecurityHeaders({ Location: location }));
  res.end();
}

function readUrl(req) {
  return new URL(req.url || "/", "http://localhost");
}

function isLocalHostHeader(hostHeader, port) {
  if (!hostHeader) return false;
  const allowed = new Set([
    `localhost:${port}`,
    `127.0.0.1:${port}`,
    `[::1]:${port}`,
  ]);
  return allowed.has(String(hostHeader).toLowerCase());
}

function isLocalOrigin(origin, port) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const originPort = url.port || (url.protocol === "https:" ? "443" : "80");
    return (
      (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1") &&
      String(originPort) === String(port)
    );
  } catch {
    return false;
  }
}

function safePublicPath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]);
  } catch {
    return null;
  }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const resolved = path.resolve(PUBLIC_DIR, relative);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== PUBLIC_DIR) {
    return null;
  }
  return resolved;
}

function servePublic(req, res, pathname) {
  const filePath = safePublicPath(pathname);
  if (!filePath) {
    sendJson(res, 400, { ok: false, error: "Invalid path" });
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendJson(res, 404, { ok: false, error: "Not found" });
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(
      200,
      withSecurityHeaders({
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Content-Length": data.length,
      })
    );
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

function publicAuthError(error) {
  if (error && (error.code === "NOT_CONFIGURED" || error.code === "BAD_STATE")) {
    return error.message;
  }
  return "Sign-in failed. Start Connect again.";
}

function createAppServer() {
  return http.createServer(async (req, res) => {
    const config = getConfig();
    const url = readUrl(req);
    const pathname = url.pathname;

    try {
      if (!isLocalHostHeader(req.headers.host, config.port)) {
        sendJson(res, 400, { ok: false, error: "Invalid host" });
        return;
      }

      if (req.method === "GET" && pathname === "/health") {
        sendJson(res, 200, { ok: true });
        return;
      }

      if ((req.method === "GET" || req.method === "HEAD") && pathname === "/privacy") {
        servePublic(req, res, "/privacy-policy.html");
        return;
      }

      if ((req.method === "GET" || req.method === "HEAD") && pathname === "/tos") {
        servePublic(req, res, "/tos.html");
        return;
      }

      if (req.method === "GET" && pathname === "/api/session") {
        sendJson(res, 200, getSession());
        return;
      }

      if (req.method === "GET" && pathname === "/api/roster") {
        const session = getSession();
        if (!session.configured) {
          sendJson(res, 400, {
            ok: false,
            error: session.error || "Not configured: .env is missing or incomplete",
          });
          return;
        }
        if (session.revoked) {
          sendJson(res, 401, {
            ok: false,
            error: session.error || "Access revoked or expired. Connect again.",
          });
          return;
        }
        if (!session.signedIn) {
          sendJson(res, 401, { ok: false, error: "Signed out. Connect to sync the roster." });
          return;
        }

        try {
          const roster = await getRoster({ refresh: url.searchParams.get("refresh") === "1" });
          sendJson(res, 200, { ok: true, ...roster });
        } catch (error) {
          if (error.code === "REVOKED") {
            sendJson(res, 401, {
              ok: false,
              error: "Access revoked or expired. Connect again.",
            });
            return;
          }
          sendJson(res, error.status && error.status >= 400 ? error.status : 502, {
            ok: false,
            error: error.message || "Roster fetch failed",
          });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/teams") {
        const session = getSession();
        if (!session.configured) {
          sendJson(res, 400, {
            ok: false,
            error: session.error || "Not configured: .env is missing or incomplete",
          });
          return;
        }
        if (session.revoked || !session.signedIn) {
          sendJson(res, 401, {
            ok: false,
            error: session.revoked
              ? session.error || "Access revoked or expired. Connect again."
              : "Signed out. Connect to analyse teams.",
          });
          return;
        }

        try {
          const teams = await buildTeams({
            trait: url.searchParams.get("trait") || "",
            refreshRoster: url.searchParams.get("refresh") === "1",
          });
          sendJson(res, 200, { ok: true, ...teams });
        } catch (error) {
          if (error.code === "REVOKED") {
            sendJson(res, 401, {
              ok: false,
              error: "Access revoked or expired. Connect again.",
            });
            return;
          }
          sendJson(res, error.status && error.status >= 400 ? error.status : 502, {
            ok: false,
            error: error.message || "Team analysis failed",
          });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/upgrades") {
        const session = getSession();
        if (!session.configured) {
          sendJson(res, 400, {
            ok: false,
            error: session.error || "Not configured: .env is missing or incomplete",
          });
          return;
        }
        if (session.revoked || !session.signedIn) {
          sendJson(res, 401, {
            ok: false,
            error: session.revoked
              ? session.error || "Access revoked or expired. Connect again."
              : "Signed out. Connect to view upgrades.",
          });
          return;
        }

        try {
          const upgrades = await buildUpgrades({
            trait: url.searchParams.get("trait") || "",
            refresh: url.searchParams.get("refresh") === "1",
          });
          sendJson(res, 200, { ok: true, ...upgrades });
        } catch (error) {
          if (error.code === "REVOKED") {
            sendJson(res, 401, {
              ok: false,
              error: "Access revoked or expired. Connect again.",
            });
            return;
          }
          sendJson(res, error.status && error.status >= 400 ? error.status : 502, {
            ok: false,
            error: error.message || "Upgrade analysis failed",
          });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/auth/login") {
        try {
          redirect(res, startLogin());
        } catch (error) {
          if (error.code === "NOT_CONFIGURED" || error.code === "FAKE_DATA") {
            redirect(res, `/?error=${encodeURIComponent(error.message)}`);
            return;
          }
          throw error;
        }
        return;
      }

      if (req.method === "GET" && pathname === "/auth/callback") {
        const errorParam = url.searchParams.get("error");
        if (errorParam) {
          redirect(res, "/?error=Sign-in%20failed.%20Start%20Connect%20again.");
          return;
        }

        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        if (!code || !state) {
          redirect(res, "/?error=Missing%20authorization%20code");
          return;
        }

        try {
          await exchangeCode({ code, state });
          redirect(res, "/");
        } catch (error) {
          redirect(res, `/?error=${encodeURIComponent(publicAuthError(error))}`);
        }
        return;
      }

      if (req.method === "POST" && pathname === "/auth/logout") {
        if (!isLocalOrigin(req.headers.origin, config.port)) {
          sendJson(res, 403, { ok: false, error: "Logout rejected" });
          return;
        }
        if (!isValidLogoutCsrf(req.headers["x-csrf-token"])) {
          sendJson(res, 403, { ok: false, error: "Logout rejected" });
          return;
        }
        logout();
        sendJson(res, 200, getSession());
        return;
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        sendJson(res, 405, { ok: false, error: "Method not allowed" });
        return;
      }

      servePublic(req, res, pathname);
    } catch (error) {
      sendJson(res, 500, { ok: false, error: "Unexpected server error" });
    }
  });
}

function startServers() {
  const config = getConfig();
  for (const host of HOSTS) {
    const server = createAppServer();
    server.listen(config.port, host, () => {
      console.log(`MSF companion listening on http://${host}:${config.port}`);
    });
    server.on("error", (error) => {
      if (host === "::1") {
        console.log(`IPv6 loopback unavailable: ${error.message}`);
        return;
      }
      throw error;
    });
  }

  if (config.fakeData) {
    console.log("Fake-data mode is active. Live Scopely credentials are not required.");
  } else if (!config.configured) {
    console.log(config.configError || "Not configured: .env is missing or incomplete");
  }
  console.log(`OAuth redirect URI: ${config.redirectUri}`);
}

if (require.main === module) {
  startServers();
}

module.exports = {
  HOSTS,
  createAppServer,
  startServers,
  isLocalHostHeader,
  isLocalOrigin,
};
