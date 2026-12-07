import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/bookmarks.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
runInNewContext(compiled, { exports: loaded.exports });
const { isListingBookmarked, toggleListingBookmark, getBookmarkErrorMessage } = loaded.exports;

function mockClient(existingBookmark = null, operationError = null) {
  const calls = [];
  const client = {
    from(table) {
      calls.push({ method: "from", table });
      return {
        select(columns) {
          calls.push({ method: "select", columns });
          const query = { filters: [] };
          query.eq = (column, value) => { query.filters.push([column, value]); calls.push({ method: "eq", column, value }); return query; };
          query.maybeSingle = async () => ({ data: existingBookmark, error: operationError });
          return query;
        },
        delete() {
          calls.push({ method: "delete" });
          const query = { filters: [] };
          query.eq = (column, value) => { query.filters.push([column, value]); calls.push({ method: "eq", column, value }); return query; };
          query.then = (resolve, reject) => Promise.resolve({ error: operationError }).then(resolve, reject);
          return query;
        },
        insert(row) {
          calls.push({ method: "insert", row });
          return Promise.resolve({ error: operationError });
        },
      };
    },
  };
  return { client, calls };
}

test("save checks current user/listing row and inserts the schema's bookmark columns", async () => {
  const { client, calls } = mockClient();
  assert.equal(await isListingBookmarked(client, "user-1", "listing-1"), false);
  assert.equal(await toggleListingBookmark(client, "user-1", "listing-1"), true);
  assert.ok(calls.some(call => call.method === "insert" && call.row.user_id === "user-1" && call.row.listing_id === "listing-1"));
});

test("unsave deletes the existing user's bookmark using both key columns", async () => {
  const { client, calls } = mockClient({ listing_id: "listing-1" });
  assert.equal(await isListingBookmarked(client, "user-1", "listing-1"), true);
  assert.equal(await toggleListingBookmark(client, "user-1", "listing-1"), false);
  assert.ok(calls.some(call => call.method === "delete"));
  assert.ok(calls.filter(call => call.method === "eq").some(call => call.column === "user_id" && call.value === "user-1"));
  assert.ok(calls.filter(call => call.method === "eq").some(call => call.column === "listing_id" && call.value === "listing-1"));
});

test("bookmark failures retain Supabase error context and common database causes are actionable", async () => {
  const error = { code: "42501", message: "row-level security policy violation" };
  await assert.rejects(toggleListingBookmark(mockClient(null, error).client, "user-1", "listing-1"));
  assert.match(getBookmarkErrorMessage(error), /not allowed to change this bookmark/);
  assert.match(getBookmarkErrorMessage({ code: "23503" }), /profile or this listing is missing/);
  assert.match(getBookmarkErrorMessage({ code: "23505" }), /already exists/);
});

test("bookmark schema and RLS remain scoped to the authenticated user and published listings", async () => {
  const migration = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
  assert.match(migration, /create table public\.marketplace_bookmarks\s*\(\s*user_id uuid not null references public\.marketplace_profiles\(id\)[\s\S]*?listing_id uuid not null references public\.marketplace_listings\(id\)[\s\S]*?primary key \(user_id, listing_id\)/i);
  assert.match(migration, /create policy "users manage own bookmarks"[\s\S]*?using \(user_id=auth\.uid\(\)\) with check \(user_id=auth\.uid\(\)[\s\S]*?l\.status='published'/i);
});
