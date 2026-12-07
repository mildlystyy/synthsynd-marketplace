import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const source = await readFile(new URL("../src/lib/media-promotion.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const module = { exports: {} };
runInNewContext(js, { exports: module.exports, require: (name) => name === "server-only" ? {} : require(name), Buffer });
const { promotePendingListingMedia } = module.exports;
const listing = { id: "11111111-1111-4111-8111-111111111111", owner_id: "22222222-2222-4222-8222-222222222222" };
const stagedPath = `${listing.owner_id}/${listing.id}/cover.png`;
const media = { id: "33333333-3333-4333-8333-333333333333", listing_id: listing.id, bucket_id: "agent-media-staging", object_path: stagedPath, alt_text: "cover", sort_order: 0 };

function mockClient({ failUpload = false, failPublicVerify = false } = {}) {
  const objects = new Map([[`agent-media-staging:${stagedPath}`, new Blob(["cover-bytes"], { type: "image/png" })]]);
  const uploads = [];
  let verificationFailurePending = failPublicVerify;
  return {
    objects, uploads,
    storage: { from(bucket) {
      return {
        async download(path) {
          if (bucket === "agent-media" && verificationFailurePending) {
            verificationFailurePending = false;
            return { data: null, error: new Error("verification failed") };
          }
          const value = objects.get(`${bucket}:${path}`);
          return value ? { data: value, error: null } : { data: null, error: new Error("missing") };
        },
        async upload(path, blob) {
          uploads.push({ bucket, path });
          if (failUpload) return { error: new Error("upload rejected") };
          objects.set(`${bucket}:${path}`, blob);
          return { error: null };
        },
        async remove(paths) { for (const path of paths) objects.delete(`${bucket}:${path}`); return { error: null }; },
        getPublicUrl(path) { return { data: { publicUrl: `https://project.supabase.co/storage/v1/object/public/agent-media/${path}` } }; },
      };
    } },
  };
}

test("rejects a staged path owned by a different creator before reading it", async () => {
  const client = mockClient();
  await assert.rejects(() => promotePendingListingMedia(client, listing, [{ ...media, object_path: `other/${listing.id}/cover.png` }]), /ownership could not be verified/);
  assert.equal(client.uploads.length, 0);
});

test("promotes staged media and returns its publication manifest only after verifying the public copy", async () => {
  const client = mockClient();
  const result = await promotePendingListingMedia(client, listing, [media]);
  assert.match(result.iconPath, /agent-media\/.*\.png$/);
  assert.deepEqual(JSON.parse(JSON.stringify(result.media)), [{ id: media.id, object_path: client.uploads[0].path }]);
  assert.deepEqual(JSON.parse(JSON.stringify(result.stagingPaths)), [stagedPath]);
  assert.equal(client.uploads.length, 1);
});

test("a failed storage promotion leaves staging media and metadata untouched", async () => {
  const client = mockClient({ failUpload: true });
  await assert.rejects(() => promotePendingListingMedia(client, listing, [media]), /could not be promoted/);
  assert.equal(client.objects.has(`agent-media-staging:${stagedPath}`), true);
});

test("removes an unverified public copy while retaining the private staging source", async () => {
  const client = mockClient({ failPublicVerify: true });
  await assert.rejects(() => promotePendingListingMedia(client, listing, [media]), /could not be verified/);
  assert.equal(client.objects.has(`agent-media-staging:${stagedPath}`), true);
  assert.equal([...client.objects.keys()].some((key) => key.startsWith("agent-media:")), false);
});

test("promotion retries reuse one stable public object path after final database publication fails", async () => {
  const client = mockClient();
  const firstPromotion = await promotePendingListingMedia(client, listing, [media]);
  const firstPath = client.uploads[0].path;
  assert.ok(firstPromotion.media.length);
  // A failed atomic publish leaves the database media row in staging, so a
  // retry uses the same destination and safely overwrites the same object.
  await promotePendingListingMedia(client, listing, [media]);
  assert.equal(client.uploads.length, 2);
  assert.equal(client.uploads[1].path, firstPath);
  assert.equal([...client.objects.keys()].filter((key) => key.startsWith("agent-media:")).length, 1);
});

test("migration makes staging private and removes public-bucket listing and browser writes", async () => {
  const migration = await readFile(new URL("../supabase/migrations/202612070003_private_media_staging.sql", import.meta.url), "utf8");
  assert.match(migration, /values\s*\('agent-media-staging','agent-media-staging',false/i);
  assert.match(migration, /drop policy if exists "agent media is public"/i);
  assert.match(migration, /drop policy if exists "creator uploads own public media"/i);
  assert.match(migration, /create policy "owners read own unpublished staged media"/i);
  assert.match(migration, /storage\.foldername\(name\)\)\[1\]=auth\.uid\(\)::text/i);
  const uploadPolicy = migration.match(/create policy "owners upload own unpublished staged media"[\s\S]*?\);/i)?.[0] || "";
  assert.match(uploadPolicy, /l\.status in \('draft','rejected'\)/i);
  assert.doesNotMatch(uploadPolicy, /'pending'/i);
  assert.doesNotMatch(migration, /create policy[^;]+on storage\.objects for select[^;]+bucket_id\s*=\s*'agent-media'/i);
  assert.match(migration, /marketplace_publish_pending_listing[\s\S]*?auth\.role\(\)[\s\S]*?service_role/i);
  assert.match(migration, /grant execute on function public\.marketplace_publish_pending_listing\(uuid,jsonb,text\) to service_role/i);
  assert.doesNotMatch(migration, /^\s*(drop\s+table|truncate)\b|^\s*delete\s+from\b/im);
});

test("public listing projections stay published-only and do not expose staging metadata", async () => {
  const base = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
  const feature = await readFile(new URL("../supabase/migrations/202612070002_discovery_following_featured.sql", import.meta.url), "utf8");
  const baseView = base.match(/create or replace view public\.marketplace_listings_public as[\s\S]*?;/i)?.[0] || "";
  const featureView = feature.match(/create or replace view public\.marketplace_listings_public as[\s\S]*?;/i)?.[0] || "";
  assert.match(baseView, /where l\.status='published'/i);
  assert.match(featureView, /where l\.status='published'/i);
  assert.doesNotMatch(baseView, /marketplace_listing_media/i);
  assert.doesNotMatch(featureView, /marketplace_listing_media/i);
});

test("staged-media cleanup is authenticated, owner-scoped, and limited to draft or rejected", async () => {
  const route = await readFile(new URL("../src/app/api/listings/[id]/media/route.ts", import.meta.url), "utf8");
  assert.match(route, /client\.auth\.getUser\(\)/);
  assert.match(route, /\.eq\("owner_id", user\.id\)/);
  assert.match(route, /listing\.status === "draft" \|\| listing\.status === "rejected"/);
  assert.match(route, /\.eq\("bucket_id", "agent-media-staging"\)/);
  assert.doesNotMatch(route, /from\("agent-media"\)\.remove/);
});

test("moderation promotes and verifies covers before changing listing status", async () => {
  const route = await readFile(new URL("../src/app/api/admin/moderate/route.ts", import.meta.url), "utf8");
  const promoteAt = route.indexOf("await promotePendingListingMedia");
  const publishAt = route.indexOf('admin.rpc("marketplace_publish_pending_listing"');
  assert.ok(promoteAt >= 0 && publishAt > promoteAt);
  assert.match(route, /if \(updateError \|\| !published\)/);
  assert.match(route, /promotion\.newlyPromotedPaths/);
  assert.match(route, /admin\.storage\.from\("agent-media-staging"\)\.remove\(promotion\.stagingPaths\)/);
});
