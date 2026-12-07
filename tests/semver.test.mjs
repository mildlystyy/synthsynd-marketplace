import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const validatorSource = await readFile(new URL("../src/lib/semver.ts", import.meta.url), "utf8");
const validatorJs = ts.transpileModule(validatorSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const validatorModule = { exports: {} };
runInNewContext(validatorJs, { exports: validatorModule.exports });
const { isValidSemver, SEMVER_PATTERN } = validatorModule.exports;
const migration = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
const postgresPattern = migration.match(/p_version\s*~\s*'([^']+)'/)?.[1];
assert.ok(postgresPattern, "Migration must retain its database-side SemVer constraint.");
const databaseRule = new RegExp(postgresPattern, "u");
const htmlRule = new RegExp(`^(?:${SEMVER_PATTERN})$`, "u");

test("accepts valid SemVer 2.0.0 versions in the app and migration rule", () => {
  for (const version of ["1.0.0", "0.1.2", "12.34.56", "1.0.0-alpha", "1.0.0-alpha.1", "1.0.0+build.123", "1.0.0-beta+exp.sha.5114f85"]) {
    assert.equal(isValidSemver(version), true, version);
    assert.equal(htmlRule.test(version), true, `HTML input pattern: ${version}`);
    assert.equal(databaseRule.test(version), true, `Migration check expression: ${version}`);
  }
});

test("rejects malformed SemVer in the app and migration rule", () => {
  for (const version of ["", " 1.0.0", "v1.0.0", "1.0", "1.0.0.1", "01.0.0", "1.01.0", "1.0.00", "1.0.0-", "1.0.0+", "1.0.0-01", "1.0.0-alpha..1"]) {
    assert.equal(isValidSemver(version), false, version);
    assert.equal(htmlRule.test(version), false, `HTML input pattern: ${version}`);
    assert.equal(databaseRule.test(version), false, `Migration check expression: ${version}`);
  }
});
