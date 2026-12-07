# Marketplace incremental migration plan

## Scope

- The base migration `migrations/202612070001_initial_marketplace.sql` has already been applied manually to the dedicated marketplace project. Do not run it again.
- The new, unapplied migration is `migrations/202612070002_discovery_following_featured.sql`.
- The incremental file assumes the base tables and `marketplace_is_admin()` function exist. Its opening preflight checks these dependencies before any DDL.
- It adds one table (`marketplace_creator_follows`), three listing columns for editorial featuring, public ranking/follower views, a bookmark-event trigger, an admin-only featured-resource RPC and a direct-update guard.
- It replaces `marketplace_listings_public` with the same existing columns in the same order, then appends `trend_score`, `is_featured` and `featured_at`.
- It does not modify storage buckets, Auth settings, existing marketplace rows, Solana data or the separate Solana backend. New listings default to unfeatured; existing listings also read as unfeatured.
- It contains no `DROP`, `TRUNCATE` or `DELETE` statements. All DDL is inside one transaction; any error before `COMMIT` rolls the migration back.

## Manual apply sequence

1. In Supabase Dashboard, open the project named **Synthsynd World Marketplace** and confirm the project reference is exactly `laxwqmyueoimfiboakok` in Project Settings → General.
2. Before proceeding, create/download a fresh database backup using the Dashboard’s backup/export workflow. Confirm the backup file opens and preserve its timestamp.
3. In Database → Migrations (or the project’s migration history), confirm the initial marketplace migration is already recorded/applied. Do not paste or rerun that initial file.
4. Open SQL Editor → New query. Copy the complete contents of `migrations/202612070002_discovery_following_featured.sql` into that query. Review that the first executable statement begins the transaction and the last statement commits it.
5. Confirm the Dashboard still shows reference `laxwqmyueoimfiboakok`, then run this incremental file once. Do not run it against either existing Solana project.
6. If any statement errors, stop. The transaction should roll back. Save the error text without credentials and inspect the live schema before attempting a correction; do not rerun the original migration.
7. After a successful run, manually verify the new table, its RLS policies, new listing columns, the two trigger names, the new RPC and the three public views. Then test follow/unfollow and featuring with normal and admin accounts.

This plan is documentation only. No Supabase command, migration, backup, remote setting or deployment was performed by the coding agent.
