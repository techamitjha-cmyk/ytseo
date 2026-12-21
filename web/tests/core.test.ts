import assert from "node:assert/strict";

process.env.AUTH_SESSION_SECRET ||= "unit-test-session-secret-32chars!!";
process.env.STREAM_KEY_ENCRYPTION_SECRET ||= "unit-test-encryption-secret-32chars";

async function main() {
  const { computePlanTotalInr, buildUpiUri } = await import("../src/lib/plans");
  const { checkRateLimit, resetRateLimit } = await import("../src/lib/rate-limit");
  const { encryptStreamKey } = await import("../src/lib/crypto");
  const {
    signSessionToken,
    verifySessionToken,
    hashOtpCode,
    canUserAccessPage,
    sanitizeAllowedPages,
  } = await import("../src/lib/auth");

  // 1. Plan pricing discounts
  const m = computePlanTotalInr("DIAMOND", "monthly");
  assert.equal(m.totalInr, 799);
  const y = computePlanTotalInr("GOLD", "yearly");
  assert.equal(y.discountPct, 25);
  assert.equal(y.months, 12);
  assert.ok(y.totalInr < 299 * 12);

  // 2. UPI URI generation
  const upi = buildUpiUri(799, "YTStream DIAMOND monthly");
  assert.ok(upi.startsWith("upi://pay?"));
  assert.ok(upi.includes("am=799"));
  assert.ok(upi.includes("cu=INR"));

  // 3. Rate limiter & reset
  const k = `test-key-${Date.now()}`;
  assert.equal(checkRateLimit(k, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(k, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(k, 2, 60_000).allowed, false);
  resetRateLimit(k);
  assert.equal(checkRateLimit(k, 2, 60_000).allowed, true);

  // 4. Stream key encryption format (iv:tag:cipher)
  const encrypted = encryptStreamKey("abcd-1234-efgh-5678");
  const parts = encrypted.split(":");
  assert.equal(parts.length, 3);
  assert.ok(parts.every((p) => /^[0-9a-f]+$/i.test(p)));

  // 5. Session token sign + verify + tamper detection & OTP hash
  const token = signSessionToken({
    id: "user-123",
    email: "creator@example.com",
    name: "Creator",
  });
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified?.userId, "user-123");
  assert.equal(verifySessionToken(`${token}x`), null);

  const otpA = hashOtpCode("User@Example.com", "123456");
  const otpB = hashOtpCode("user@example.com ", " 123456");
  assert.equal(otpA, otpB);

  // 6. Access control
  assert.equal(
    canUserAccessPage({ role: "USER", allowedPages: ["analytics"] }, "users"),
    false
  );
  assert.equal(
    canUserAccessPage({ role: "USER", allowedPages: ["analytics"] }, "analytics"),
    true
  );
  assert.equal(
    canUserAccessPage({ role: "ADMIN", allowedPages: [] }, "system"),
    true
  );
  assert.deepEqual(sanitizeAllowedPages(["invalid-page"]), [
    "overview",
    "analytics",
    "profile",
  ]);

  console.log("WEB_UNIT_TESTS_PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
