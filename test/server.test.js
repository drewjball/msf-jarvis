const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const os = require("os");
const path = require("path");

process.env.MSF_ENV_PATH = path.join(os.tmpdir(), `msf-server-missing-env-${process.pid}`);
process.env.PORT = "18787";
delete process.env.MSF_API_KEY;
delete process.env.MSF_CLIENT_ID;
delete process.env.MSF_CLIENT_SECRET;
delete process.env.MSF_REDIRECT_URI;
delete process.env.MSF_DATA_MODE;

const { createAppServer } = require("../server/index");
const { getLogoutCsrfToken } = require("../server/auth");
const { getConfig } = require("../server/env");

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    server.listen(port, host, () => resolve(server.address()));
    server.on("error", reject);
  });
}

describe("local server in default fake-data mode", () => {
  let ipv4;
  let ipv6;
  let port;

  before(async () => {
    port = getConfig().port;
    ipv4 = createAppServer();
    await listen(ipv4, port, "127.0.0.1");
    try {
      ipv6 = createAppServer();
      await listen(ipv6, port, "::1");
    } catch {
      ipv6 = null;
    }
  });

  after(async () => {
    await Promise.all(
      [ipv4, ipv6].filter(Boolean).map(
        (server) =>
          new Promise((resolve) => {
            server.close(() => resolve());
          })
      )
    );
  });

  async function request(pathname, options = {}) {
    const host = options.host || "127.0.0.1";
    const response = await fetch(`http://${host === "::1" ? "[::1]" : host}:${port}${pathname}`, {
      method: options.method || "GET",
      headers: options.headers || {},
      redirect: "manual",
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { response, text, json };
  }

  it("serves health on IPv4 loopback", async () => {
    const { response, json } = await request("/health");
    assert.equal(response.status, 200);
    assert.deepEqual(json, { ok: true });
  });

  it("serves health on IPv6 loopback when available", async (t) => {
    if (!ipv6) {
      t.skip("IPv6 loopback unavailable");
      return;
    }
    const { response, json } = await request("/health", { host: "::1" });
    assert.equal(response.status, 200);
    assert.deepEqual(json, { ok: true });
  });

  it("sets basic security headers", async () => {
    const { response } = await request("/health");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("content-security-policy") || "", /default-src 'self'/);
  });

  it("defaults to fake data when credentials are missing", async () => {
    const session = await request("/api/session");
    assert.equal(session.response.status, 200);
    assert.equal(session.json.configured, true);
    assert.equal(session.json.signedIn, true);
    assert.equal(session.json.fakeData, true);
    assert.equal(session.json.dataMode, "fake");
    assert.equal(typeof session.json.csrfToken, "string");
    assert.equal("access_token" in session.json, false);
    assert.equal("refresh_token" in session.json, false);

    const roster = await request("/api/roster");
    assert.equal(roster.response.status, 200);
    assert.equal(roster.json.ok, true);
    assert.equal(roster.json.source, "fake-data");
    assert.equal(roster.json.characters.some((character) => character.name === "Workshop Dummy Alpha"), true);

    const teams = await request("/api/teams?trait=Cosmic");
    assert.equal(teams.response.status, 200);
    assert.equal(teams.json.ok, true);
    assert.equal(teams.json.squads[0].members.length, 5);

    const upgrades = await request("/api/upgrades?trait=Cosmic");
    assert.equal(upgrades.response.status, 200);
    assert.equal(upgrades.json.ok, true);
    assert.equal(Array.isArray(upgrades.json.spends), true);

    const login = await request("/auth/login");
    assert.equal(login.response.status, 302);
    assert.match(login.response.headers.get("location") || "", /Fake-data/);
  });

  it("fails live mode safely when credentials are missing", async () => {
    process.env.MSF_DATA_MODE = "live";
    try {
      const session = await request("/api/session");
      assert.equal(session.response.status, 200);
      assert.equal(session.json.configured, false);
      assert.equal(session.json.signedIn, false);
      assert.equal(session.json.fakeData, false);
      assert.match(session.json.error, /Live mode needs Scopely credentials/);

      const roster = await request("/api/roster");
      assert.equal(roster.response.status, 400);
      assert.equal(roster.json.ok, false);
      assert.match(roster.json.error, /Live mode needs Scopely credentials/);

      const login = await request("/auth/login");
      assert.equal(login.response.status, 302);
      assert.match(login.response.headers.get("location") || "", /error=/);
    } finally {
      delete process.env.MSF_DATA_MODE;
    }
  });

  it("does not echo OAuth error_description", async () => {
    const { response } = await request(
      "/auth/callback?error=access_denied&error_description=provider-secret-detail"
    );
    assert.equal(response.status, 302);
    const location = response.headers.get("location") || "";
    assert.equal(location.includes("provider-secret-detail"), false);
    assert.equal(location.includes("error_description"), false);
    assert.match(location, /Sign-in/);
  });

  it("rejects logout without a CSRF token", async () => {
    const { response, json } = await request("/auth/logout", { method: "POST" });
    assert.equal(response.status, 403);
    assert.equal(json.ok, false);
  });

  it("accepts logout with the issued CSRF token", async () => {
    const { response, json } = await request("/auth/logout", {
      method: "POST",
      headers: { "x-csrf-token": getLogoutCsrfToken() },
    });
    assert.equal(response.status, 200);
    assert.equal(json.signedIn, true);
    assert.equal(json.fakeData, true);
  });

  it("rejects a non-local Host header", async () => {
    const status = await new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port,
          path: "/health",
          headers: { Host: "example.com" },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        }
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(status, 400);
  });

  it("rejects path traversal", async () => {
    const { response } = await request("/../.env");
    assert.equal(response.status === 400 || response.status === 404, true);
  });
});
