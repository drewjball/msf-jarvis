const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  REGISTERED_REDIRECT_URI,
  isAllowedRedirectUri,
  loadEnv,
} = require("../server/env");

const ORIGINAL_ENV = { ...process.env };

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in ORIGINAL_ENV)) delete process.env[key];
  }
  for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
    process.env[key] = value;
  }
}

describe("redirect URI", () => {
  it("accepts only the registered localhost callback", () => {
    assert.equal(REGISTERED_REDIRECT_URI, "http://localhost:8787/auth/callback");
    assert.equal(isAllowedRedirectUri("http://localhost:8787/auth/callback"), true);
    assert.equal(isAllowedRedirectUri("http://127.0.0.1:8787/auth/callback"), false);
    assert.equal(isAllowedRedirectUri("https://example.com/auth/callback"), false);
  });
});

describe("data mode", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("defaults to fake data when credentials are missing", () => {
    process.env.MSF_ENV_PATH = path.join(os.tmpdir(), `msf-missing-env-${process.pid}`);
    delete process.env.MSF_API_KEY;
    delete process.env.MSF_CLIENT_ID;
    delete process.env.MSF_CLIENT_SECRET;
    delete process.env.MSF_REDIRECT_URI;
    delete process.env.MSF_DATA_MODE;
    const env = loadEnv();
    assert.equal(env.missingFile, true);
    assert.equal(env.liveConfigured, false);
    assert.equal(env.dataMode, "fake");
    assert.equal(env.fakeData, true);
    assert.equal(env.configured, true);
    assert.equal(env.configError, null);
  });

  it("fails live mode with a friendly message when a secret is missing", () => {
    process.env.MSF_ENV_PATH = path.join(os.tmpdir(), `msf-missing-env-${process.pid}`);
    process.env.MSF_DATA_MODE = "live";
    delete process.env.MSF_API_KEY;
    delete process.env.MSF_CLIENT_ID;
    delete process.env.MSF_CLIENT_SECRET;
    delete process.env.MSF_REDIRECT_URI;
    const env = loadEnv();
    assert.equal(env.configured, false);
    assert.equal(env.fakeData, false);
    assert.match(env.configError, /Live mode needs Scopely credentials/);
    assert.match(env.configError, /MSF_API_KEY/);
    assert.equal(env.configError.includes("="), false);
  });

  it("reads cloud-style process secrets without a .env file", () => {
    const envPath = path.join(os.tmpdir(), `msf-live-env-${process.pid}`);
    if (fs.existsSync(envPath)) fs.unlinkSync(envPath);
    process.env.MSF_ENV_PATH = envPath;
    process.env.MSF_DATA_MODE = "live";
    process.env.MSF_API_KEY = "test-api-key";
    process.env.MSF_CLIENT_ID = "test-client-id";
    process.env.MSF_CLIENT_SECRET = "test-client-secret";
    process.env.MSF_REDIRECT_URI = REGISTERED_REDIRECT_URI;
    const env = loadEnv();
    assert.equal(env.missingFile, true);
    assert.equal(env.liveConfigured, true);
    assert.equal(env.dataMode, "live");
    assert.equal(env.configured, true);
  });

  it("keeps live mode when workshop credentials are already present", () => {
    restoreEnv();
    delete process.env.MSF_ENV_PATH;
    delete process.env.MSF_DATA_MODE;
    const env = loadEnv();
    if (env.missingFile) {
      assert.equal(env.dataMode, "fake");
      return;
    }
    if (env.liveConfigured) {
      assert.equal(env.dataMode, "live");
      assert.equal(env.fakeData, false);
      assert.equal(env.configured, true);
    }
  });
});
