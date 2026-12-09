import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/auth-redirect.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const module = { exports: {} };
runInNewContext(compiled, { exports: module.exports, URL, Set });
const { getMarketplaceAuthOrigin, getRecoveryCallbackUrl, PRODUCTION_MARKETPLACE_ORIGIN } = module.exports;

test("production recovery always uses the canonical HTTPS website origin", () => {
  assert.equal(getMarketplaceAuthOrigin("http://localhost:3000", "production"), PRODUCTION_MARKETPLACE_ORIGIN);
  assert.equal(getRecoveryCallbackUrl("http://localhost:3000", "production"), "https://www.synthsyndworld.fun/auth/recovery/callback");
});

test("local development preserves loopback origin and port", () => {
  assert.equal(getRecoveryCallbackUrl("http://localhost:3100", "development"), "http://localhost:3100/auth/recovery/callback");
  assert.equal(getRecoveryCallbackUrl("http://127.0.0.1:3200", "development"), "http://127.0.0.1:3200/auth/recovery/callback");
});

test("non-local origins in development fall back to production", () => {
  assert.equal(getMarketplaceAuthOrigin("https://attacker.example", "development"), PRODUCTION_MARKETPLACE_ORIGIN);
  assert.equal(getMarketplaceAuthOrigin("not a url", "development"), PRODUCTION_MARKETPLACE_ORIGIN);
});
