const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  rememberPendingLogin,
  consumePendingLogin,
  prunePendingLogins,
  pendingLoginCount,
  isValidLogoutCsrf,
  getLogoutCsrfToken,
  PENDING_LOGIN_TTL_MS,
  MAX_PENDING_LOGINS,
} = require("../server/auth");

describe("pending OAuth logins", () => {
  beforeEach(() => {
    prunePendingLogins(Date.now() + PENDING_LOGIN_TTL_MS + 1);
  });

  it("expires a pending login after the TTL", () => {
    rememberPendingLogin("old-state", "verifier", Date.now() - PENDING_LOGIN_TTL_MS - 1);
    assert.equal(consumePendingLogin("old-state"), null);
  });

  it("keeps a fresh pending login", () => {
    rememberPendingLogin("fresh-state", "verifier");
    const pending = consumePendingLogin("fresh-state");
    assert.equal(pending.verifier, "verifier");
  });

  it("bounds the pending login map", () => {
    for (let index = 0; index < MAX_PENDING_LOGINS + 5; index += 1) {
      rememberPendingLogin(`state-${index}`, `verifier-${index}`, Date.now() + index);
    }
    assert.equal(pendingLoginCount() <= MAX_PENDING_LOGINS, true);
    assert.equal(consumePendingLogin("state-0"), null);
    assert.equal(consumePendingLogin(`state-${MAX_PENDING_LOGINS + 4}`).verifier, `verifier-${MAX_PENDING_LOGINS + 4}`);
  });
});

describe("logout CSRF", () => {
  it("accepts only the issued token", () => {
    assert.equal(isValidLogoutCsrf(getLogoutCsrfToken()), true);
    assert.equal(isValidLogoutCsrf("wrong-token"), false);
    assert.equal(isValidLogoutCsrf(""), false);
  });
});
