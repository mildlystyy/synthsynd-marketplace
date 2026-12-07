import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const base = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
const incremental = await readFile(new URL("../supabase/migrations/202612070002_discovery_following_featured.sql", import.meta.url), "utf8");

test("the applied base migration stays separate from post-apply schema changes", () => {
  assert.doesNotMatch(base, /marketplace_creator_follows|marketplace_creator_leaderboard_public|marketplace_set_listing_featured|trend_score|is_featured/);
  assert.match(incremental, /(?:^|\n)begin;\s/i);
  assert.match(incremental.trimEnd(), /commit;$/i);
});

test("incremental SQL is additive and rejects missing base dependencies before DDL", () => {
  assert.match(incremental, /to_regclass\('public\.marketplace_profiles'\)/);
  assert.match(incremental, /to_regprocedure\('public\.marketplace_is_admin\(\)'\)/);
  assert.match(incremental, /create table public\.marketplace_creator_follows/i);
  assert.match(incremental, /alter table public\.marketplace_creator_follows enable row level security/i);
  assert.match(incremental, /users read own creator follows/i);
  assert.match(incremental, /users follow public creator profiles/i);
  assert.match(incremental, /users unfollow creators/i);
  assert.doesNotMatch(incremental, /^\s*(drop|truncate)\b|^\s*delete\s+from\b/im);
});

test("featured writes require the admin function and direct field edits are guarded", () => {
  assert.match(incremental, /marketplace_guard_featured_listing_fields/i);
  assert.match(incremental, /not coalesce\(public\.marketplace_is_admin\(\),false\)/i);
  assert.match(incremental, /before insert or update of is_featured,featured_at,featured_by/i);
  assert.match(incremental, /marketplace_set_listing_featured\(p_listing_id uuid,p_is_featured boolean\)/i);
  assert.match(incremental, /grant execute on function public\.marketplace_set_listing_featured\(uuid,boolean\) to authenticated/i);
});
