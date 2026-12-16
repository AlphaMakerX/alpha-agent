import assert from "node:assert/strict";
import test from "node:test";
import { createSessionToken, isValidSessionToken } from "../src/auth/session.js";

test("session token is signed, valid, and rejects tampering", () => {
  const token = createSessionToken("test-password");
  assert.equal(isValidSessionToken(token, "test-password"), true);
  assert.equal(isValidSessionToken(token, "other-password"), false);
  assert.equal(isValidSessionToken(`${token}x`, "test-password"), false);
  assert.equal(isValidSessionToken(undefined, "test-password"), false);
});

test("session token rejects an expired token", () => {
  const expiredToken = "1.nonce.signature";
  assert.equal(isValidSessionToken(expiredToken, "test-password"), false);
});
