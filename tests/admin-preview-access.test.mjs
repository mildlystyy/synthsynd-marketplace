import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const helperSource = await readFile(new URL("../src/lib/admin-preview-access.ts", import.meta.url), "utf8");
const helperJs = ts.transpileModule(helperSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const helperModule = { exports: {} };
runInNewContext(helperJs, { exports: helperModule.exports });
const { isMarketplaceStaffPreviewAllowed } = helperModule.exports;

test("allows admin staff after authentication and successful staff verification", () => {
  assert.equal(isMarketplaceStaffPreviewAllowed(true, true, true), true);
});

test("allows moderator staff after authentication and successful staff verification", () => {
  assert.equal(isMarketplaceStaffPreviewAllowed(true, true, true), true);
});

test("denies an authenticated normal user", () => {
  assert.equal(isMarketplaceStaffPreviewAllowed(true, true, false), false);
});

test("denies an unauthenticated visitor", () => {
  assert.equal(isMarketplaceStaffPreviewAllowed(false, true, true), false);
});

test("denies access when the server-side staff check errors", () => {
  assert.equal(isMarketplaceStaffPreviewAllowed(true, false, true), false);
});
