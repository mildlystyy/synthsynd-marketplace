import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/collections.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const loaded = { exports: {} };
runInNewContext(compiled, { exports: loaded.exports });
const { updateOwnedCollection, deleteOwnedCollection, addPublishedResourcesToCollection, removeResourceFromCollection } = loaded.exports;

function mockClient({ data = { id: "collection-1" }, error = null } = {}) {
  const calls = [];
  const client = {
    from(table) {
      calls.push({ method: "from", table });
      const query = { filters: [] };
      query.eq = (column, value) => { query.filters.push([column, value]); calls.push({ method: "eq", table, column, value }); return query; };
      query.update = values => { calls.push({ method: "update", table, values }); return query; };
      query.delete = () => { calls.push({ method: "delete", table }); return query; };
      query.select = columns => { calls.push({ method: "select", table, columns }); return query; };
      query.maybeSingle = async () => ({ data, error });
      query.upsert = (rows, options) => {
        calls.push({ method: "upsert", table, rows, options });
        return { select: async columns => { calls.push({ method: "select", table, columns }); return { data: rows.map(row => ({ listing_id: row.listing_id })), error }; } };
      };
      return query;
    },
  };
  return { client, calls };
}

const callExists = (calls, method, table) => calls.some(call => call.method === method && call.table === table);
const hasFilter = (calls, column, value) => calls.some(call => call.method === "eq" && call.column === column && call.value === value);

test("editing collection title and description scopes the update to the owner and preserves items", async () => {
  const { client, calls } = mockClient();
  await updateOwnedCollection(client, "user-1", "collection-1", { title: "  Useful agents  ", description: "  A curated path.  " });
  const update = calls.find(call => call.method === "update");
  assert.deepEqual(JSON.parse(JSON.stringify(update.values)), { title: "Useful agents", description: "A curated path.", updated_at: update.values.updated_at });
  assert.ok(Number.isFinite(Date.parse(update.values.updated_at)));
  assert.ok(hasFilter(calls, "owner_id", "user-1"));
  assert.ok(!callExists(calls, "delete", "marketplace_collection_items"));
  assert.ok(!callExists(calls, "from", "marketplace_collection_items"));
});

test("deleting an owned collection filters by both collection and owner", async () => {
  const { client, calls } = mockClient();
  await deleteOwnedCollection(client, "user-1", "collection-1");
  assert.ok(callExists(calls, "delete", "marketplace_collections"));
  assert.ok(hasFilter(calls, "id", "collection-1"));
  assert.ok(hasFilter(calls, "owner_id", "user-1"));
  assert.ok(!callExists(calls, "delete", "marketplace_listings"));
});

test("adding and removing resources only changes collection-item links", async () => {
  const { client, calls } = mockClient();
  const added = await addPublishedResourcesToCollection(client, "collection-1", ["listing-1"], [], ["listing-1"]);
  await removeResourceFromCollection(client, "collection-1", "listing-1");
  assert.equal(added, 1);
  assert.ok(callExists(calls, "upsert", "marketplace_collection_items"));
  assert.ok(callExists(calls, "delete", "marketplace_collection_items"));
  assert.ok(hasFilter(calls, "collection_id", "collection-1"));
  assert.ok(hasFilter(calls, "listing_id", "listing-1"));
  assert.ok(!callExists(calls, "delete", "marketplace_listings"));
  assert.ok(!callExists(calls, "update", "marketplace_listings"));
});

test("duplicate and non-published choices are filtered, with conflict-safe upsert", async () => {
  const { client, calls } = mockClient();
  const added = await addPublishedResourcesToCollection(client, "collection-1", ["listing-1", "listing-1", "listing-2", "private-1"], ["listing-1"], ["listing-1", "listing-2"]);
  const insert = calls.find(call => call.method === "upsert");
  assert.equal(added, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(insert.rows)), [{ collection_id: "collection-1", listing_id: "listing-2", sort_order: 1 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(insert.options)), { onConflict: "collection_id,listing_id", ignoreDuplicates: true });
});

test("unauthorized collection changes fail when RLS returns no affected row", async () => {
  const { client, calls } = mockClient({ data: null });
  await assert.rejects(updateOwnedCollection(client, "other-user", "collection-1", { title: "New title", description: "" }), /not found or you do not have permission/);
  await assert.rejects(deleteOwnedCollection(client, "other-user", "collection-1"), /not found or you do not have permission/);
  assert.ok(hasFilter(calls, "owner_id", "other-user"));
  assert.ok(!callExists(calls, "upsert", "marketplace_collection_items"));
});

test("migration keeps owner-only policies and cascades only collection links on deletion", async () => {
  const migration = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
  assert.match(migration, /marketplace_collection_items\s*\([\s\S]*?collection_id uuid not null references public\.marketplace_collections\(id\) on delete cascade[\s\S]*?listing_id uuid not null references public\.marketplace_listings\(id\) on delete cascade/i);
  assert.match(migration, /create policy "owners manage collections"[\s\S]*?using \(owner_id=auth\.uid\(\)\) with check \(owner_id=auth\.uid\(\)\)/i);
  assert.match(migration, /create policy "owners manage collection items"[\s\S]*?c\.owner_id=auth\.uid\(\)/i);
  assert.match(migration, /l\.status='published' or l\.owner_id=auth\.uid\(\)/i);
});
