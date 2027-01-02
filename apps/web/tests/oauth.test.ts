import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGoogleAuthUrl,
  generatePkcePair,
  sanitizeCallbackUrl,
  timingSafeEqualStr,
} from "../src/lib/auth/oauth.ts";

test("sanitizeCallbackUrl allows safe relative paths and blocks open redirects", () => {
  assert.equal(sanitizeCallbackUrl("/exams"), "/exams");
  assert.equal(sanitizeCallbackUrl("/exams/123/edit?tab=code"), "/exams/123/edit?tab=code");
  assert.equal(sanitizeCallbackUrl(null), "/");
  assert.equal(sanitizeCallbackUrl(undefined, "/exams"), "/exams");
  assert.equal(sanitizeCallbackUrl("https://evil.com/phish"), "/");
  assert.equal(sanitizeCallbackUrl("//evil.com/phish"), "/");
  assert.equal(sanitizeCallbackUrl("/\\evil.com"), "/");
  assert.equal(sanitizeCallbackUrl("/ok\r\nSet-Cookie: a=1"), "/");
});

test("generatePkcePair returns non-empty distinct verifier and S256 challenge", () => {
  const pair1 = generatePkcePair();
  const pair2 = generatePkcePair();
  assert.ok(pair1.verifier.length >= 32);
  assert.ok(pair1.challenge.length >= 32);
  assert.notEqual(pair1.verifier, pair1.challenge);
  assert.notEqual(pair1.verifier, pair2.verifier);
});

test("timingSafeEqualStr compares strings accurately", () => {
  assert.equal(timingSafeEqualStr("abc123", "abc123"), true);
  assert.equal(timingSafeEqualStr("abc123", "abc124"), false);
  assert.equal(timingSafeEqualStr("abc", "abcd"), false);
});

test("buildGoogleAuthUrl constructs OAuth 2.0 PKCE URL with minimal scopes", () => {
  const raw = buildGoogleAuthUrl({
    clientId: "test-client-id.apps.googleusercontent.com",
    redirectUri: "http://localhost:3000/api/auth/google/callback",
    state: "state-xyz",
    codeChallenge: "challenge-abc",
  });
  const url = new URL(raw);
  assert.equal(url.origin, "https://accounts.google.com");
  assert.equal(url.pathname, "/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("client_id"), "test-client-id.apps.googleusercontent.com");
  assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3000/api/auth/google/callback");
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("state"), "state-xyz");
  assert.equal(url.searchParams.get("code_challenge"), "challenge-abc");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
});
