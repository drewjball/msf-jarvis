const http = require("http");
const fs = require("fs");
const path = require("path");
const { getConfig } = require("./env");
const { getSession, startLogin, exchangeCode, logout } = require("./auth");
const { getRoster } = require("./roster");
const { buildTeams } = require("./teams");
const { buildUpgrades } = require("./upgrades");

const HOSTS = ["127.0.0.1", "::1"];
const PUBLIC_DIR = path.join(__dirname, "..", "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function readUrl(req) {
  return new URL(req.url || "/", "http://localhost");
}

function safePublicPath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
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
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Content-Length": data.length,
    });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}

function createAppServer() {
  return http.createServer(async (req, res) => {
  const url = readUrl(req);
  const pathname = url.pathname;

  try {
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
          error: session.missingFile
            ? "Not configured: .env is missing"
            : `Not configured: missing ${session.missingKeys.join(", ")}`,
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
          error: session.missingFile
            ? "Not configured: .env is missing"
            : `Not configured: missing ${session.missingKeys.join(", ")}`,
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
          error: session.missingFile
            ? "Not configured: .env is missing"
            : `Not configured: missing ${session.missingKeys.join(", ")}`,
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
        if (error.code === "NOT_CONFIGURED") {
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
        redirect(
          res,
          `/?error=${encodeURIComponent(
            url.searchParams.get("error_description") || errorParam
          )}`
        );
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
        redirect(res, `/?error=${encodeURIComponent(error.message)}`);
      }
      return;
    }

    if (req.method === "POST" && pathname === "/auth/logout") {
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

if (!config.configured) {
  console.log(
    config.missingFile
      ? "Not configured: .env is missing"
      : `Not configured: missing ${config.missingKeys.join(", ")}`
  );
}
console.log(`OAuth redirect URI: ${config.redirectUri}`);
