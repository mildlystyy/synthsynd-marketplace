import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { createHmac, timingSafeEqual } from "node:crypto";

function loadTypeScript(path, dependencies = {}, globals = {}) {
  return readFile(new URL(`../${path}`, import.meta.url), "utf8").then(source => {
    const compiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    runInNewContext(compiled, { exports: module.exports, URL, Set, require: id => dependencies[id], ...globals });
    return module.exports;
  });
}

const csrf = await loadTypeScript("src/lib/csrf-origin.ts");
const authRedirect = await loadTypeScript("src/lib/auth-redirect.ts");
const diagnosticOutput = [];
const proofEnvironment = { MARKETPLACE_RECOVERY_PROOF_SECRET: "unit-test-only-secret-material-at-least-thirty-two-bytes" };
const recoveryDiagnostics = await loadTypeScript("src/lib/recovery-diagnostics.ts", {}, {
  console: { info: (...args) => diagnosticOutput.push(args) },
});
const recoverySession = await loadTypeScript("src/lib/recovery-session.ts", {
  "server-only": {},
  "node:crypto": { createHmac, timingSafeEqual },
}, { Buffer, process: { env: proofEnvironment } });
const recoveryOrigin = await loadTypeScript("src/lib/recovery-origin.ts", {
  "@/lib/csrf-origin": csrf,
  "@/lib/auth-redirect": authRedirect,
});
const { validateRecoveryMutationRequest } = recoveryOrigin;
const { safeRecoveryErrorCode } = recoveryDiagnostics;
const production = "https://www.synthsyndworld.fun";

test("production recovery mutation endpoints accept only the canonical origin and JSON", () => {
  assert.equal(validateRecoveryMutationRequest(production, "application/json", "production").ok, true);
  assert.equal(validateRecoveryMutationRequest("http://localhost:3000", "application/json", "production").ok, false);
  assert.equal(validateRecoveryMutationRequest("https://evil.example", "application/json", "production").ok, false);
  assert.equal(validateRecoveryMutationRequest(production, "text/plain", "production").status, 415);
  assert.equal(validateRecoveryMutationRequest(null, "application/json", "production").status, 403);
});

test("development recovery mutation endpoints allow loopback only", () => {
  assert.equal(validateRecoveryMutationRequest("http://localhost:3100", "application/json", "development").ok, true);
  assert.equal(validateRecoveryMutationRequest("http://127.0.0.1:3100", "application/json", "development").ok, true);
  assert.equal(validateRecoveryMutationRequest("https://www.synthsyndworld.fun", "application/json", "development").ok, false);
  assert.equal(validateRecoveryMutationRequest("http://localhost.attacker.example", "application/json", "development").ok, false);
});

test("diagnostics retain only allowlisted Auth error codes, never raw credentials", () => {
  assert.equal(safeRecoveryErrorCode("otp_expired"), "otp_expired");
  assert.equal(safeRecoveryErrorCode("access_denied"), "access_denied");
  assert.equal(safeRecoveryErrorCode("arbitrary-provider-text"), "unclassified");
  assert.equal(safeRecoveryErrorCode("eyJhbGciOiJ..."), "unclassified");
  assert.equal(safeRecoveryErrorCode(null), "none");
});

test("proof signing fails closed without a dedicated sufficiently long server secret", () => {
  const configured = proofEnvironment.MARKETPLACE_RECOVERY_PROOF_SECRET;
  delete proofEnvironment.MARKETPLACE_RECOVERY_PROOF_SECRET;
  assert.equal(recoverySession.createRecoveryProof("recovery-user-1"), null);
  assert.equal(recoverySession.verifyRecoveryProof("forged", "recovery-user-1"), false);
  proofEnvironment.MARKETPLACE_RECOVERY_PROOF_SECRET = "too-short";
  assert.equal(recoverySession.createRecoveryProof("recovery-user-1"), null);
  assert.equal(recoverySession.verifyRecoveryProof("forged", "recovery-user-1"), false);
  proofEnvironment.MARKETPLACE_RECOVERY_PROOF_SECRET = configured;
});

test("proof signing key is server-only and not NEXT_PUBLIC", async () => {
  const source = await readFile(new URL("../src/lib/recovery-session.ts", import.meta.url), "utf8");
  assert.match(source, /import "server-only"/);
  assert.match(source, /MARKETPLACE_RECOVERY_PROOF_SECRET/);
  assert.doesNotMatch(source, /NEXT_PUBLIC/);
});

test("signed recovery proof is valid only for its user and before expiry", () => {
  const issuedAt = 1_800_000_000;
  const proof = recoverySession.createRecoveryProof("recovery-user-1", issuedAt);
  assert.equal(typeof proof, "string");
  assert.equal(recoverySession.verifyRecoveryProof(proof, "recovery-user-1", issuedAt + 1), true);
  assert.equal(recoverySession.verifyRecoveryProof(proof, "recovery-user-2", issuedAt + 1), false);
  assert.equal(recoverySession.verifyRecoveryProof(proof, "recovery-user-1", issuedAt + 900), false);
});

test("missing, forged, and invalid-signature recovery proofs are rejected", () => {
  const issuedAt = 1_800_000_000;
  const validProof = recoverySession.createRecoveryProof("recovery-user-1", issuedAt);
  assert.equal(recoverySession.verifyRecoveryProof(undefined, "recovery-user-1", issuedAt), false);
  assert.equal(recoverySession.verifyRecoveryProof("manually-forged-cookie", "recovery-user-1", issuedAt), false);

  assert.equal(typeof validProof, "string");
  const [payload, signature] = validProof.split(".");
  const replacement = signature[0] === "A" ? "B" : "A";
  const tamperedProof = payload + "." + replacement + signature.slice(1);
  assert.equal(recoverySession.verifyRecoveryProof(tamperedProof, "recovery-user-1", issuedAt), false);
});

test("an ordinary authenticated user cannot use a forged recovery marker", async () => {
  const ordinaryUserId = "ordinary-authenticated-user";
  assert.equal(recoverySession.verifyRecoveryProof("forged-marker", ordinaryUserId), false);
  const route = await readFile(new URL("../src/app/api/auth/recovery/password/route.ts", import.meta.url), "utf8");
  assert.match(route, /verifyRecoveryProof\(recoveryProof, user\.id\)/);
  assert.ok(route.indexOf("verifyRecoveryProof(recoveryProof, user.id)") < route.indexOf("client.auth.updateUser({ password })"));
});

test("diagnostic logger drops personal data, arbitrary labels, and unapproved values", () => {
  const { logRecoveryDiagnostic } = recoveryDiagnostics;
  logRecoveryDiagnostic("email_request", {
    httpStatus: 429,
    authStatus: 400,
    authErrorCode: "otp_expired",
    hasError: true,
    hasValidRecoveryProof: true,
    redirectOrigin: "https://private.example",
    email: "person@example.com",
    otp: "one-time-code",
    authorizationCode: "pkce-code",
    cookie: "session-cookie",
    token: "secret-token",
    result: "failure",
    reason: "arbitrary text",
    status: 999,
  });

  assert.equal(diagnosticOutput.length, 1);
  assert.equal(
    JSON.stringify(diagnosticOutput[0]),
    JSON.stringify(["[auth-recovery:email_request]", {
      httpStatus: 429,
      authStatus: 400,
      authErrorCode: "otp_expired",
      hasError: true,
      hasValidRecoveryProof: true,
    }]),
  );

  logRecoveryDiagnostic("email_request", { httpStatus: 900, hasCode: true });
  assert.equal(
    JSON.stringify(diagnosticOutput[1]),
    JSON.stringify(["[auth-recovery:email_request]", { hasCode: true }]),
  );
});

test("password reset request uses the dedicated callback and server-set recovery intent", async () => {
  const form = await readFile(new URL("../src/components/auth-form.tsx", import.meta.url), "utf8");
  const callback = await readFile(new URL("../src/app/auth/recovery/callback/route.ts", import.meta.url), "utf8");
  const intent = await readFile(new URL("../src/app/api/auth/recovery/intent/route.ts", import.meta.url), "utf8");
  assert.match(form, /getRecoveryCallbackUrl\(window\.location\.origin, process\.env\.NODE_ENV\)/);
  assert.match(form, /\/api\/auth\/recovery\/intent/);
  assert.ok(intent.indexOf("if (!guard.ok)") < intent.indexOf("response.cookies.set("));
  assert.match(intent, /httpOnly: true/);
  assert.match(intent, /sameSite: "lax"/);
  assert.match(intent, /maxAge: RECOVERY_INTENT_TTL_SECONDS/);
  assert.match(callback, /request\.cookies\.get\(RECOVERY_INTENT_COOKIE\)/);
  assert.match(callback, /exchangeCodeForSession\(code\)/);
  assert.ok(callback.indexOf("if (!code || !recoveryIntent)") < callback.indexOf("exchangeCodeForSession(code)"));
  assert.match(callback, /client\.auth\.getUser\(\)/);
  assert.equal((callback.match(/exchangeCodeForSession\(code\)/g) || []).length, 1);
  assert.match(callback, /providerErrorCode: safeRecoveryErrorCode\(providerErrorCode\)/);
  assert.match(callback, /hasCode: Boolean\(code\)/);
  assert.match(callback, /createRecoveryProof\(verified\.user\.id\)/);
  assert.match(callback, /httpOnly: true/);
  assert.match(callback, /secure: process\.env\.NODE_ENV === "production"/);
  assert.match(callback, /sameSite: "lax"/);
  assert.match(callback, /maxAge: RECOVERY_SESSION_TTL_SECONDS/);
  assert.ok(callback.indexOf("createRecoveryProof(verified.user.id)") > callback.indexOf("client.auth.getUser()"));
  assert.doesNotMatch(form + callback, /redirectOrigin|source:|result:|reason:/);
  assert.doesNotMatch(callback, /console\.(?:log|info|warn|error)\([^\n]*\bcode\b\s*[,)]/);
});

test("reset page and password mutation require a verified server recovery session", async () => {
  const page = await readFile(new URL("../src/app/account/reset-password/page.tsx", import.meta.url), "utf8");
  const route = await readFile(new URL("../src/app/api/auth/recovery/password/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(page, /RecoveryErrorDiagnostics/);
  assert.match(page, /cookieStore\.get\(RECOVERY_SESSION_COOKIE\)/);
  assert.match(page, /client\.auth\.getUser\(\)/);
  assert.match(page, /verifyRecoveryProof\(recoveryProof, user\.id\)/);
  assert.match(route, /validateRecoveryMutationRequest\(/);
  assert.match(route, /request\.cookies\.get\(RECOVERY_SESSION_COOKIE\)/);
  assert.match(route, /verifyRecoveryProof\(recoveryProof, user\.id\)/);
  assert.match(route, /client\.auth\.getUser\(\)/);
  assert.ok(route.indexOf("client.auth.getUser()") < route.indexOf("client.auth.updateUser({ password })"));
  assert.match(route, /client\.auth\.signOut\(\{ scope: "local" \}\)/);
  assert.doesNotMatch(route, /service_role|SUPABASE_SECRET_KEY/i);
});

test("password form handles matching, length limits, feedback, and success redirect", async () => {
  const form = await readFile(new URL("../src/components/password-reset-form.tsx", import.meta.url), "utf8");
  assert.match(form, /password !== confirmation/);
  assert.match(form, /password\.length < 8/);
  assert.match(form, /password\.length > 128/);
  assert.match(form, /Show new password/);
  assert.match(form, /Show password confirmation/);
  assert.match(form, /window\.location\.assign\("\/sign-in"\)/);
});
