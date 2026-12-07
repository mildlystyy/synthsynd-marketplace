-- Synthsynd World Marketplace: clean, free-first schema.
-- Historical base migration, reported manually applied by the project owner.
-- Do not rerun; post-apply changes belong in separate incremental migrations.
begin;

create extension if not exists pgcrypto with schema extensions;

create type public.marketplace_listing_kind as enum ('agent','prompt','tool','skill','bundle');
create type public.marketplace_listing_status as enum ('draft','pending','published','rejected','archived');
create type public.marketplace_report_status as enum ('open','reviewing','resolved','dismissed');

-- Enforce the same SemVer 2.0.0 shape used by the publishing UI for every database writer.
create or replace function public.marketplace_is_valid_semver(p_version text)
returns boolean language sql immutable strict
as $$ select p_version ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(-((0|[1-9][0-9]*)|([0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*))(\.((0|[1-9][0-9]*)|([0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)))*)?(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?$'; $$;

create table public.marketplace_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  bio text not null default '' check (char_length(bio) <= 1200),
  avatar_path text,
  website_url text check (website_url is null or website_url ~ '^https?://'),
  github_url text check (github_url is null or github_url ~ '^https?://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator','admin')),
  granted_at timestamptz not null default now(),
  granted_by uuid references auth.users(id) on delete set null,
  primary key (user_id, role)
);

create or replace function public.marketplace_is_staff()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.marketplace_user_roles r where r.user_id = auth.uid() and r.role in ('moderator','admin')); $$;

create or replace function public.marketplace_is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists (select 1 from public.marketplace_user_roles r where r.user_id = auth.uid() and r.role = 'admin'); $$;

revoke all on function public.marketplace_is_staff() from public;
revoke all on function public.marketplace_is_admin() from public;
grant execute on function public.marketplace_is_staff() to authenticated;
grant execute on function public.marketplace_is_admin() to authenticated;

create or replace function public.marketplace_create_profile()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare base_handle text;
begin
  base_handle := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'preferred_username', split_part(new.email, '@', 1), 'maker'), '[^a-z0-9_]+', '_', 'g'));
  base_handle := trim(both '_' from base_handle);
  if char_length(base_handle) < 3 then base_handle := 'maker_' || left(new.id::text, 8); end if;
  insert into public.marketplace_profiles(id, handle, display_name)
  values (new.id, left(base_handle, 22) || '_' || left(new.id::text, 6), left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email,'@',1), 'Creator'),80))
  on conflict (id) do nothing;
  return new;
end; $$;

create trigger marketplace_auth_user_created after insert on auth.users
for each row execute function public.marketplace_create_profile();

create table public.marketplace_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  slug text not null unique,
  title text not null check (char_length(title) between 3 and 100),
  summary text not null check (char_length(summary) between 10 and 300),
  description_md text not null default '' check (char_length(description_md) <= 30000),
  kind public.marketplace_listing_kind not null,
  status public.marketplace_listing_status not null default 'draft',
  category_id uuid references public.marketplace_categories(id) on delete set null,
  icon_path text,
  repository_url text check (repository_url is null or repository_url ~ '^https?://'),
  license text,
  current_version text check (current_version is null or public.marketplace_is_valid_semver(current_version)),
  rejection_reason text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index marketplace_listings_public_sort_idx on public.marketplace_listings(status, published_at desc) where status = 'published';
create index marketplace_listings_owner_idx on public.marketplace_listings(owner_id, updated_at desc);
create index marketplace_listings_kind_idx on public.marketplace_listings(kind, published_at desc) where status = 'published';

create table public.marketplace_listing_versions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  version text not null,
  changelog text not null default '',
  package_path text not null,
  package_filename text not null,
  package_mime text not null,
  package_bytes bigint not null check (package_bytes between 1 and 104857600),
  check (public.marketplace_is_valid_semver(version)),
  created_by uuid not null references public.marketplace_profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (package_path like created_by::text || '/%'),
  unique (listing_id, version)
);

create table public.marketplace_listing_media (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  object_path text not null unique,
  alt_text text not null default '' check (char_length(alt_text) <= 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.marketplace_tags (id uuid primary key default gen_random_uuid(), name text not null unique check (char_length(name) between 2 and 32));
create table public.marketplace_listing_tags (
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  tag_id uuid not null references public.marketplace_tags(id) on delete cascade,
  primary key (listing_id, tag_id)
);

create table public.marketplace_bundles (
  listing_id uuid primary key references public.marketplace_listings(id) on delete cascade,
  bundle_note text not null default ''
);
create table public.marketplace_bundle_items (
  bundle_id uuid not null references public.marketplace_bundles(listing_id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  sort_order integer not null default 0,
  primary key (bundle_id, listing_id),
  check (bundle_id <> listing_id)
);

create table public.marketplace_bookmarks (
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create table public.marketplace_downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.marketplace_profiles(id) on delete set null,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  version_id uuid not null references public.marketplace_listing_versions(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index marketplace_downloads_listing_idx on public.marketplace_downloads(listing_id, created_at desc);

create table public.marketplace_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (char_length(body) <= 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, listing_id)
);
create table public.marketplace_comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  parent_id uuid references public.marketplace_comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.marketplace_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  actor_id uuid references public.marketplace_profiles(id) on delete set null,
  listing_id uuid references public.marketplace_listings(id) on delete cascade,
  kind text not null check (kind in ('review','comment','bookmark','approved','rejected','version','system')),
  message text not null check (char_length(message) <= 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.marketplace_notify_listing_owner()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare resource_owner uuid;
begin
  select owner_id into resource_owner from public.marketplace_listings where id=new.listing_id;
  if resource_owner is not null and resource_owner<>new.user_id then
    insert into public.marketplace_notifications(user_id,actor_id,listing_id,kind,message)
    values(resource_owner,new.user_id,new.listing_id,case when tg_table_name='marketplace_reviews' then 'review' else 'comment' end,
      case when tg_table_name='marketplace_reviews' then 'A community member reviewed your resource.' else 'A community member commented on your resource.' end);
  end if;
  return new;
end; $$;
create trigger marketplace_review_notification after insert on public.marketplace_reviews for each row execute function public.marketplace_notify_listing_owner();
create trigger marketplace_comment_notification after insert on public.marketplace_comments for each row execute function public.marketplace_notify_listing_owner();

create table public.marketplace_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  listing_id uuid references public.marketplace_listings(id) on delete cascade,
  comment_id uuid references public.marketplace_comments(id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 2000),
  status public.marketplace_report_status not null default 'open',
  created_at timestamptz not null default now(),
  check (num_nonnulls(listing_id, comment_id) = 1)
);
create table public.marketplace_moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references public.marketplace_profiles(id) on delete restrict,
  listing_id uuid references public.marketplace_listings(id) on delete set null,
  report_id uuid references public.marketplace_reports(id) on delete set null,
  action text not null check (action in ('approve','reject','archive','restore','resolve_report','dismiss_report')),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now()
);

create table public.marketplace_collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  slug text not null,
  title text not null check (char_length(title) between 3 and 100),
  description text not null default '' check (char_length(description) <= 1200),
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);
create table public.marketplace_collection_items (
  collection_id uuid not null references public.marketplace_collections(id) on delete cascade,
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  sort_order integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (collection_id, listing_id)
);
create table public.marketplace_saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 80),
  filters jsonb not null default '{}'::jsonb check (jsonb_typeof(filters) = 'object'),
  created_at timestamptz not null default now()
);

create table public.marketplace_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  key_hash text not null unique,
  key_prefix text not null,
  scopes text[] not null default array['read:own','write:own'],
  last_used_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.marketplace_listing_events (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  actor_id uuid references public.marketplace_profiles(id) on delete set null,
  event text not null check (event in ('view','download','bookmark','unbookmark')),
  created_at timestamptz not null default now()
);
create index marketplace_events_analytics_idx on public.marketplace_listing_events(listing_id, event, created_at desc);
create table public.marketplace_rate_limits (
  bucket_key text primary key,
  hit_count integer not null,
  resets_at timestamptz not null
);
alter table public.marketplace_rate_limits enable row level security;
create or replace function public.marketplace_consume_rate_limit(p_bucket_key text,p_max_hits integer,p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = public, pg_temp
as $$
declare current_bucket public.marketplace_rate_limits%rowtype;
begin
  insert into public.marketplace_rate_limits(bucket_key,hit_count,resets_at)
  values(p_bucket_key,1,now()+make_interval(secs=>p_window_seconds))
  on conflict(bucket_key) do update set
    hit_count=case when marketplace_rate_limits.resets_at<=now() then 1 else marketplace_rate_limits.hit_count+1 end,
    resets_at=case when marketplace_rate_limits.resets_at<=now() then now()+make_interval(secs=>p_window_seconds) else marketplace_rate_limits.resets_at end
  returning * into current_bucket;
  return current_bucket.hit_count<=p_max_hits;
end; $$;
revoke all on function public.marketplace_consume_rate_limit(text,integer,integer) from public, anon, authenticated;
grant execute on function public.marketplace_consume_rate_limit(text,integer,integer) to service_role;

create or replace function public.marketplace_storage_quota_ok(p_user_id uuid,p_bucket_id text,p_max_files integer,p_max_bytes bigint)
returns boolean language plpgsql stable security definer set search_path = public, storage, pg_temp
as $$
declare used_files bigint; used_bytes bigint;
begin
  if auth.uid() is distinct from p_user_id then return false; end if;
  if p_bucket_id not in ('agent-packages','agent-media') then return false; end if;
  select count(*),coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end),0)
    into used_files,used_bytes
    from storage.objects o
    where o.bucket_id=p_bucket_id and (storage.foldername(o.name))[1]=p_user_id::text;
  return used_files<p_max_files and used_bytes<p_max_bytes;
end; $$;
revoke all on function public.marketplace_storage_quota_ok(uuid,text,integer,bigint) from public, anon;
grant execute on function public.marketplace_storage_quota_ok(uuid,text,integer,bigint) to authenticated;

-- This view intentionally exposes only published listings and non-sensitive aggregates.
-- It is a narrow public projection; all private tables remain RLS protected.
create or replace view public.marketplace_listings_public as
select l.id,l.slug,l.title,l.summary,l.kind,l.status,
  c.name as category,p.display_name as creator_name,p.handle as creator_handle,p.avatar_path as creator_avatar_url,
  l.icon_path as icon_url,
  (select avg(r.rating)::numeric(3,2) from public.marketplace_reviews r where r.listing_id=l.id) as rating_average,
  (select count(*)::integer from public.marketplace_reviews r where r.listing_id=l.id) as rating_count,
  (select count(*)::integer from public.marketplace_downloads d where d.listing_id=l.id) as download_count,
  l.updated_at,l.published_at,
  coalesce((select array_agg(t.name order by t.name) from public.marketplace_listing_tags lt join public.marketplace_tags t on t.id=lt.tag_id where lt.listing_id=l.id),array[]::text[]) as tags,
  l.description_md,l.repository_url,l.license,l.current_version
from public.marketplace_listings l
join public.marketplace_profiles p on p.id=l.owner_id
left join public.marketplace_categories c on c.id=l.category_id
where l.status='published';

create or replace view public.marketplace_listing_versions_public as
select v.id,v.listing_id,v.version,v.changelog,v.created_at
from public.marketplace_listing_versions v
join public.marketplace_listings l on l.id=v.listing_id
where l.status='published';

alter table public.marketplace_profiles enable row level security;
alter table public.marketplace_user_roles enable row level security;
alter table public.marketplace_categories enable row level security;
alter table public.marketplace_listings enable row level security;
alter table public.marketplace_listing_versions enable row level security;
alter table public.marketplace_listing_media enable row level security;
alter table public.marketplace_tags enable row level security;
alter table public.marketplace_listing_tags enable row level security;
alter table public.marketplace_bundles enable row level security;
alter table public.marketplace_bundle_items enable row level security;
alter table public.marketplace_bookmarks enable row level security;
alter table public.marketplace_downloads enable row level security;
alter table public.marketplace_reviews enable row level security;
alter table public.marketplace_comments enable row level security;
alter table public.marketplace_notifications enable row level security;
alter table public.marketplace_reports enable row level security;
alter table public.marketplace_moderation_actions enable row level security;
alter table public.marketplace_collections enable row level security;
alter table public.marketplace_collection_items enable row level security;
alter table public.marketplace_saved_searches enable row level security;
alter table public.marketplace_api_keys enable row level security;
alter table public.marketplace_listing_events enable row level security;
alter table public.marketplace_rate_limits enable row level security;

create policy "public profiles readable" on public.marketplace_profiles for select using (true);
create policy "profile owner update" on public.marketplace_profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
create policy "users read own roles" on public.marketplace_user_roles for select to authenticated using (user_id=auth.uid() or public.marketplace_is_admin());
create policy "categories readable" on public.marketplace_categories for select using (true);
create policy "published listings readable" on public.marketplace_listings for select using (status='published' or owner_id=auth.uid() or public.marketplace_is_staff());
create policy "creator creates listings" on public.marketplace_listings for insert to authenticated with check (owner_id=auth.uid() and status in ('draft','pending'));
create policy "creator edits own unpublished listing" on public.marketplace_listings for update to authenticated using (owner_id=auth.uid() and status in ('draft','rejected','pending')) with check (owner_id=auth.uid() and status in ('draft','pending'));
create policy "creator resubmits published listing for review" on public.marketplace_listings for update to authenticated using (owner_id=auth.uid() and status='published') with check (owner_id=auth.uid() and status='pending');
create policy "staff moderates listings" on public.marketplace_listings for update to authenticated using (public.marketplace_is_staff()) with check (public.marketplace_is_staff());
create policy "published versions readable" on public.marketplace_listing_versions for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owner adds versions" on public.marketplace_listing_versions for insert to authenticated with check (created_by=auth.uid() and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid() and l.status in ('draft','pending','published')));
create policy "published media readable" on public.marketplace_listing_media for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owner manages listing media" on public.marketplace_listing_media for all to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid())) with check (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid()));
create policy "tags readable" on public.marketplace_tags for select using (true);
create policy "listing tags readable" on public.marketplace_listing_tags for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owner manages listing tags" on public.marketplace_listing_tags for all to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid())) with check (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid()));
create policy "published bundles readable" on public.marketplace_bundles for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owners manage own bundles" on public.marketplace_bundles for all to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid() and l.kind='bundle')) with check (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid() and l.kind='bundle'));
create policy "bundle items readable" on public.marketplace_bundle_items for select using (exists(select 1 from public.marketplace_listings b where b.id=bundle_id and (b.status='published' or b.owner_id=auth.uid() or public.marketplace_is_staff())) and exists(select 1 from public.marketplace_listings item where item.id=listing_id and (item.status='published' or item.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owner manages bundle items" on public.marketplace_bundle_items for all to authenticated using (exists(select 1 from public.marketplace_listings b where b.id=bundle_id and b.owner_id=auth.uid()) and exists(select 1 from public.marketplace_listings item where item.id=listing_id and (item.status='published' or item.owner_id=auth.uid()))) with check (exists(select 1 from public.marketplace_listings b where b.id=bundle_id and b.owner_id=auth.uid() and b.kind='bundle') and exists(select 1 from public.marketplace_listings item where item.id=listing_id and (item.status='published' or item.owner_id=auth.uid())));
create policy "users manage own bookmarks" on public.marketplace_bookmarks for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid() and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published'));
create policy "users see own downloads" on public.marketplace_downloads for select to authenticated using (user_id=auth.uid());
create policy "reviews readable" on public.marketplace_reviews for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published'));
create policy "users manage own reviews" on public.marketplace_reviews for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid() and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published' and l.owner_id<>auth.uid()));
create policy "comments readable" on public.marketplace_comments for select using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published'));
create policy "users manage own comments" on public.marketplace_comments for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid() and exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.status='published'));
create policy "users read their notifications" on public.marketplace_notifications for select to authenticated using (user_id=auth.uid());
create policy "users mark own notifications read" on public.marketplace_notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "users create reports" on public.marketplace_reports for insert to authenticated with check (reporter_id=auth.uid());
create policy "users read own reports, staff read all" on public.marketplace_reports for select to authenticated using (reporter_id=auth.uid() or public.marketplace_is_staff());
create policy "staff update reports" on public.marketplace_reports for update to authenticated using (public.marketplace_is_staff()) with check (public.marketplace_is_staff());
create policy "staff read moderation history" on public.marketplace_moderation_actions for select to authenticated using (public.marketplace_is_staff());
create policy "public collections readable" on public.marketplace_collections for select using (visibility='public' or owner_id=auth.uid() or public.marketplace_is_staff());
create policy "owners manage collections" on public.marketplace_collections for all to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create policy "collection items follow collection visibility" on public.marketplace_collection_items for select using (exists(select 1 from public.marketplace_collections c where c.id=collection_id and (c.visibility='public' or c.owner_id=auth.uid() or public.marketplace_is_staff())) and exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid() or public.marketplace_is_staff())));
create policy "owners manage collection items" on public.marketplace_collection_items for all to authenticated using (exists(select 1 from public.marketplace_collections c where c.id=collection_id and c.owner_id=auth.uid())) with check (exists(select 1 from public.marketplace_collections c where c.id=collection_id and c.owner_id=auth.uid()) and exists(select 1 from public.marketplace_listings l where l.id=listing_id and (l.status='published' or l.owner_id=auth.uid())));
create policy "users manage saved searches" on public.marketplace_saved_searches for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "users read own api key metadata" on public.marketplace_api_keys for select to authenticated using (user_id=auth.uid());
create policy "users delete own api key metadata" on public.marketplace_api_keys for delete to authenticated using (user_id=auth.uid());
create policy "owners read analytics" on public.marketplace_listing_events for select to authenticated using (exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.owner_id=auth.uid()) or public.marketplace_is_staff());

insert into public.marketplace_categories(slug,name,sort_order) values
 ('research-analysis','Research & analysis',1),('writing-communication','Writing & communication',2),('software-development','Software development',3),('business-operations','Business operations',4),('data-automation','Data & automation',5),('creative-practice','Creative practice',6),('education-learning','Education & learning',7),('personal-workflows','Personal workflows',8)
on conflict (slug) do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('agent-packages','agent-packages',false,104857600,array['application/zip','application/x-zip-compressed','application/gzip','application/json','text/markdown','text/plain','application/octet-stream']),
 ('agent-media','agent-media',true,8388608,array['image/png','image/jpeg','image/webp','image/avif'])
on conflict (id) do nothing;

create policy "creator uploads private packages in own listing folder" on storage.objects for insert to authenticated with check (bucket_id='agent-packages' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid() and l.status in ('draft','pending','published')) and public.marketplace_storage_quota_ok(auth.uid(),'agent-packages',30,536870912));
create policy "creator reads own private packages" on storage.objects for select to authenticated using (bucket_id='agent-packages' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid()));
create policy "creator deletes own private packages" on storage.objects for delete to authenticated using (bucket_id='agent-packages' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid()));
create policy "agent media is public" on storage.objects for select using (bucket_id='agent-media');
create policy "creator uploads own public media" on storage.objects for insert to authenticated with check (bucket_id='agent-media' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid()) and public.marketplace_storage_quota_ok(auth.uid(),'agent-media',100,268435456));
create policy "creator updates own public media" on storage.objects for update to authenticated using (bucket_id='agent-media' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid())) with check (bucket_id='agent-media' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid()));
create policy "creator deletes own public media" on storage.objects for delete to authenticated using (bucket_id='agent-media' and (storage.foldername(name))[1]=auth.uid()::text and exists(select 1 from public.marketplace_listings l where l.id::text=(storage.foldername(name))[2] and l.owner_id=auth.uid()));

grant select on public.marketplace_listings_public to anon, authenticated;
grant select on public.marketplace_listing_versions_public to anon, authenticated;
grant select on public.marketplace_profiles, public.marketplace_categories, public.marketplace_tags to anon, authenticated;
grant select, insert, update on public.marketplace_profiles to authenticated;
grant select, insert, update on public.marketplace_listings to authenticated;
grant select, insert on public.marketplace_listing_versions, public.marketplace_listing_media, public.marketplace_listing_tags, public.marketplace_bundles, public.marketplace_bundle_items to authenticated;
grant select, insert, delete on public.marketplace_bookmarks to authenticated;
grant select, insert, update, delete on public.marketplace_reviews, public.marketplace_comments to authenticated;
grant select, update on public.marketplace_notifications to authenticated;
grant select, insert, update on public.marketplace_reports to authenticated;
grant select on public.marketplace_moderation_actions to authenticated;
grant select, insert, update, delete on public.marketplace_collections, public.marketplace_collection_items, public.marketplace_saved_searches to authenticated;
grant select, delete on public.marketplace_api_keys to authenticated;
grant select on public.marketplace_listing_events to authenticated;
grant select on public.marketplace_downloads to authenticated;
grant select on public.marketplace_listing_versions to authenticated;

grant all on public.marketplace_profiles,public.marketplace_user_roles,public.marketplace_categories,public.marketplace_listings,public.marketplace_listing_versions,public.marketplace_listing_media,public.marketplace_tags,public.marketplace_listing_tags,public.marketplace_bundles,public.marketplace_bundle_items,public.marketplace_bookmarks,public.marketplace_downloads,public.marketplace_reviews,public.marketplace_comments,public.marketplace_notifications,public.marketplace_reports,public.marketplace_moderation_actions,public.marketplace_collections,public.marketplace_collection_items,public.marketplace_saved_searches,public.marketplace_api_keys,public.marketplace_listing_events,public.marketplace_rate_limits to service_role;

alter table public.marketplace_notifications replica identity full;
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime')
     and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='marketplace_notifications') then
    alter publication supabase_realtime add table public.marketplace_notifications;
  end if;
end $$;

commit;
