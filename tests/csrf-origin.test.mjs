import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/csrf-origin.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
runInNewContext(compiled, { exports: loaded.exports, URL });
const { validateMarketplaceOrigin, hasJsonContentType, validateCookieMutationRequest } = loaded.exports;

const trusted = "https://marketplace.example";

test("accepts only the configured canonical origin", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(validateMarketplaceOrigin(trusted, trusted))), { ok: true });
  assert.deepEqual(JSON.parse(JSON.stringify(validateMarketplaceOrigin(trusted, `${trusted}/`))), { ok: true });
});

test("rejects foreign and sibling-domain origins", () => {
  for (const origin of ["https://evil.example", "https://marketplace.example.attacker.test", "https://admin.marketplace.example"]) {
    assert.equal(validateMarketplaceOrigin(origin, trusted).ok, false, origin);
  }
});

test("rejects missing, opaque, malformed, and non-origin Origin values", () => {
  for (const origin of [null, "", "null", "not a url", "https://marketplace.example/path", "https://marketplace.example/?x=1", " https://marketplace.example"]) {
    assert.equal(validateMarketplaceOrigin(origin, trusted).ok, false, String(origin));
  }
});

test("fails closed with a configuration error when canonical origin is absent or invalid", () => {
  for (const configured of [undefined, "", "not a url", "https://user:pass@marketplace.example", "https://marketplace.example/app"]) {
    assert.equal(validateMarketplaceOrigin(trusted, configured).status, 503, String(configured));
  }
});

test("accepts application/json with parameters and rejects text/plain JSON", () => {
  assert.equal(hasJsonContentType("application/json"), true);
  assert.equal(hasJsonContentType("Application/JSON; charset=utf-8"), true);
  assert.equal(hasJsonContentType("text/plain"), false);
  assert.equal(hasJsonContentType("application/jsonp"), false);
  assert.equal(hasJsonContentType(null), false);
  assert.equal(validateCookieMutationRequest(trusted, "text/plain", trusted).status, 415);
  assert.equal(validateCookieMutationRequest(trusted, "application/json", trusted).ok, true);
});

test("rejected origin or content type cannot pass the shared gate to a mutation", () => {
  let mutationCount = 0;
  for (const [origin, contentType] of [["https://evil.example", "application/json"], [null, "application/json"], [trusted, "text/plain"]]) {
    const check = validateCookieMutationRequest(origin, contentType, trusted);
    if (check.ok) mutationCount += 1;
  }
  assert.equal(mutationCount, 0);
});

test("every cookie-authenticated mutation route gates business writes first", async () => {
  const route = async path => readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const moderate = await route("src/app/api/admin/moderate/route.ts");
  assert.ok(moderate.indexOf('validateCookieMutationRequest(request.headers') < moderate.indexOf('admin.from("marketplace_listings").update'));
  assert.ok(moderate.indexOf('validateCookieMutationRequest(request.headers') < moderate.indexOf('marketplace_consume_rate_limit'));

  const featured = await route("src/app/api/admin/featured/route.ts");
  assert.ok(featured.indexOf('validateCookieMutationRequest(request.headers') < featured.indexOf('marketplace_set_listing_featured'));
  assert.ok(featured.indexOf('validateCookieMutationRequest(request.headers') < featured.indexOf('enforceMarketplaceRateLimit(request, "admin-featured"'));

  const keys = await route("src/app/api/account/keys/route.ts");
  assert.ok(keys.indexOf('validateCookieMutationRequest(request.headers') < keys.indexOf('.from("marketplace_api_keys").insert'));
  assert.ok(keys.indexOf('validateCookieMutationRequest(request.headers') < keys.indexOf('.from("marketplace_api_keys").update'));
  assert.ok(keys.indexOf('validateCookieMutationRequest(request.headers') < keys.indexOf('enforceMarketplaceRateLimit(request, "api-key-create"'));

  const listings = await route("src/app/api/v1/listings/route.ts");
  assert.ok(listings.indexOf("hasJsonContentType") < listings.indexOf("resolveMarketplaceApiUser(request, \"write:own\")"));
  assert.ok(listings.indexOf("const originCheck = validateMarketplaceOrigin") < listings.indexOf("resolveMarketplaceApiUser(request, \"write:own\")"));
  assert.ok(listings.includes("if (!usesBearerToken)"), "bearer API clients bypass cookie-origin validation");
  assert.ok(listings.indexOf("validateMarketplaceOrigin") < listings.indexOf('.from("marketplace_listings").insert'));

  const views = await route("src/app/api/listings/[id]/view/route.ts");
  assert.ok(views.indexOf("const originCheck=validateMarketplaceOrigin") < views.indexOf('enforceMarketplaceRateLimit(request,"listing-view"'));
  assert.ok(views.indexOf("const originCheck=validateMarketplaceOrigin") < views.indexOf('.from("marketplace_listing_events").insert'));

  const downloads = await route("src/app/api/listings/[id]/download/route.ts");
  assert.ok(downloads.indexOf("const originCheck=validateMarketplaceOrigin") < downloads.indexOf('marketplace_consume_rate_limit'));
  assert.ok(downloads.indexOf("const originCheck=validateMarketplaceOrigin") < downloads.indexOf('.from("marketplace_downloads").insert'));
  assert.ok(downloads.includes("if(origin)"), "originless public downloads do not use cookie identity");
});
