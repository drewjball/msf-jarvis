const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  REGISTERED_REDIRECT_URI,
  isAllowedRedirectUri,
  loadEnv,
} = require("../server/env");

describe("redirect URI", () => {
  it("accepts only the registered localhost callback", () => {
    assert.equal(REGISTERED_REDIRECT_URI, "http://localhost:8787/auth/callback");
    assert.equal(isAllowedRedirectUri("http://localhost:8787/auth/callback"), true);
    assert.equal(isAllowedRedirectUri("http://127.0.0.1:8787/auth/callback"), false);
    assert.equal(isAllowedRedirectUri("https://example.com/auth/callback"), false);
  });
});

describe("missing credentials", () => {
  it("fails closed when .env is absent", () => {
    const env = loadEnv();
    if (env.missingFile) {
      assert.equal(env.configured, false);
      assert.deepEqual(env.missingKeys, [
        "MSF_API_KEY",
        "MSF_CLIENT_ID",
        "MSF_CLIENT_SECRET",
        "MSF_REDIRECT_URI",
      ]);
    } else {
      assert.equal(typeof env.configured, "boolean");
    }
  });
});
