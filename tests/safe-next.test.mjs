import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/safe-next.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
runInNewContext(compiled, { exports: loaded.exports, URL, decodeURIComponent });
const { safeNext } = loaded.exports;
const origin = "https://marketplace.example";
const callback = `${origin}/auth/callback`;

test("preserves safe internal paths, query parameters, and fragments", () => {
  assert.equal(safeNext("/dashboard", callback), "/dashboard");
  assert.equal(safeNext("/account/reset-password?from=email&step=2#form", callback), "/account/reset-password?from=email&step=2#form");
  assert.equal(safeNext("/search?q=100%25", callback), "/search?q=100%25");
});

test("rejects protocol-relative and absolute external URLs", () => {
  for (const value of ["//evil.example/path", "///evil.example/path", "https://evil.example/path", "http://evil.example", "javascript:alert(1)"]) {
    assert.equal(safeNext(value, callback), "/dashboard", value);
  }
});

test("rejects literal, encoded, and multiply encoded backslashes", () => {
  for (const value of ["/\\\\evil.example", "/%5C%5Cevil.example", "/%255C%255Cevil.example", "/%25255C%25255Cevil.example"]) {
    assert.equal(safeNext(value, callback), "/dashboard", value);
  }
});

test("rejects encoded protocol-relative paths and any changed resolved origin", () => {
  assert.equal(safeNext("/%2f%2fevil.example/path", callback), "/dashboard");
  assert.equal(safeNext("/\\\\evil.example/path", callback), "/dashboard");
});

test("rejects raw and encoded control characters", () => {
  for (const value of ["/dashboard\n", "/dashboard\u0000", "/dashboard%0d%0aLocation", "/dashboard%257fheader"]) {
    assert.equal(safeNext(value, callback), "/dashboard", JSON.stringify(value));
  }
});

test("uses the fallback for absent or non-path input", () => {
  for (const value of [null, "", "dashboard", "https://evil.example"]) {
    assert.equal(safeNext(value, callback), "/dashboard", String(value));
  }
});

test("callback still exchanges the auth code before redirecting and keeps recovery routing", async () => {
  const route = await readFile(new URL("../src/app/auth/callback/route.ts", import.meta.url), "utf8");
  assert.match(route, /exchangeCodeForSession\(code\)/);
  assert.match(route, /safeNext\(request\.nextUrl\.searchParams\.get\("next"\),request\.url\)/);
  assert.match(route, /\/sign-in\?error=confirmation/);
});
