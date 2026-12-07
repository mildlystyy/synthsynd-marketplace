-- Incremental Synthsynd World Marketplace changes.
-- Prerequisite: 202612070001_initial_marketplace.sql was applied to this dedicated project.
-- Draft only. Review and apply manually; never rerun the initial migration.
begin;

do $$
begin
  if to_regclass('public.marketplace_profiles') is null
     or to_regclass('public.marketplace_listings') is null
     or to_regclass('public.marketplace_bookmarks') is null
     or to_regclass('public.marketplace_listing_events') is null
     or to_regclass('public.marketplace_reviews') is null
     or to_regclass('public.marketplace_downloads') is null
     or to_regclass('public.marketplace_listing_tags') is null
     or to_regclass('public.marketplace_tags') is null
     or to_regclass('public.marketplace_categories') is null
     or to_regclass('public.marketplace_listings_public') is null then
    raise exception 'Marketplace initial migration is incomplete; no changes were applied.';
  end if;
  if to_regprocedure('public.marketplace_is_admin()') is null then
    raise exception 'Expected marketplace admin authorization function is missing; no changes were applied.';
  end if;
end;
$$;

-- Editorial featuring is controlled through the admin-only RPC below.
alter table public.marketplace_listings
  add column is_featured boolean not null default false,
  add column featured_at timestamptz,
  add column featured_by uuid references public.marketplace_profiles(id) on delete set null,
  add constraint marketplace_featured_metadata_consistent check (
    (is_featured and featured_at is not null and featured_by is not null)
    or (not is_featured and featured_at is null and featured_by is null)
  );
create index marketplace_listings_featured_idx
  on public.marketplace_listings(featured_at desc)
  where status='published' and is_featured=true;

-- Followers can read and change only their own relationship. Public readers receive counts only.
create table public.marketplace_creator_follows (
  user_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  followed_profile_id uuid not null references public.marketplace_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, followed_profile_id),
  check (user_id <> followed_profile_id)
);
create index marketplace_creator_follows_target_idx
  on public.marketplace_creator_follows(followed_profile_id, created_at desc);
alter table public.marketplace_creator_follows enable row level security;
create policy "users read own creator follows" on public.marketplace_creator_follows
  for select to authenticated using (user_id=auth.uid());
create policy "users follow public creator profiles" on public.marketplace_creator_follows
  for insert to authenticated with check (
    user_id=auth.uid() and user_id<>followed_profile_id
    and exists(select 1 from public.marketplace_profiles p where p.id=followed_profile_id)
  );
create policy "users unfollow creators" on public.marketplace_creator_follows
  for delete to authenticated using (user_id=auth.uid());
grant select, insert, delete on public.marketplace_creator_follows to authenticated;

-- Record bookmark transitions in the activity stream used by the real 30-day trend score.
create or replace function public.marketplace_record_bookmark_event()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
begin
  if tg_op='INSERT' then
    insert into public.marketplace_listing_events(listing_id,actor_id,event)
      values(new.listing_id,new.user_id,'bookmark');
    return new;
  end if;
  insert into public.marketplace_listing_events(listing_id,actor_id,event)
    values(old.listing_id,old.user_id,'unbookmark');
  return old;
end;
$$;
revoke all on function public.marketplace_record_bookmark_event() from public,anon,authenticated;
create trigger marketplace_bookmark_activity
  after insert or delete on public.marketplace_bookmarks
  for each row execute function public.marketplace_record_bookmark_event();

-- Appended view columns preserve the initial migration's public column order.
create or replace view public.marketplace_listings_public as
select l.id,l.slug,l.title,l.summary,l.kind,l.status,
  c.name as category,p.display_name as creator_name,p.handle as creator_handle,p.avatar_path as creator_avatar_url,
  l.icon_path as icon_url,
  (select avg(r.rating)::numeric(3,2) from public.marketplace_reviews r where r.listing_id=l.id) as rating_average,
  (select count(*)::integer from public.marketplace_reviews r where r.listing_id=l.id) as rating_count,
  (select count(*)::integer from public.marketplace_downloads d where d.listing_id=l.id) as download_count,
  l.updated_at,l.published_at,
  coalesce((select array_agg(t.name order by t.name) from public.marketplace_listing_tags lt join public.marketplace_tags t on t.id=lt.tag_id where lt.listing_id=l.id),array[]::text[]) as tags,
  l.description_md,l.repository_url,l.license,l.current_version,
  coalesce((select sum(case e.event when 'view' then 1 when 'download' then 4 when 'bookmark' then 2 else 0 end)::bigint
    from public.marketplace_listing_events e
    where e.listing_id=l.id and e.created_at>=now()-interval '30 days'),0) as trend_score,
  l.is_featured,l.featured_at
from public.marketplace_listings l
join public.marketplace_profiles p on p.id=l.owner_id
left join public.marketplace_categories c on c.id=l.category_id
where l.status='published';
grant select on public.marketplace_listings_public to anon,authenticated;

create or replace view public.marketplace_creator_leaderboard_public as
select p.handle,p.display_name,p.avatar_path as avatar_url,
  count(l.id)::integer as published_count,
  coalesce(sum(l.download_count),0)::bigint as download_count,
  coalesce(sum(l.rating_count),0)::bigint as rating_count,
  case when sum(l.rating_count)>0
    then (sum(coalesce(l.rating_average,0)*l.rating_count)/sum(l.rating_count))::numeric(3,2)
    else null end as rating_average,
  coalesce(sum(l.trend_score),0)::bigint as trend_score,
  min(l.published_at) as first_published_at
from public.marketplace_profiles p
join public.marketplace_listings_public l on l.creator_handle=p.handle
group by p.handle,p.display_name,p.avatar_path;
grant select on public.marketplace_creator_leaderboard_public to anon,authenticated;

create or replace view public.marketplace_creator_follow_counts_public as
select followed_profile_id as profile_id,count(*)::bigint as follower_count
from public.marketplace_creator_follows
group by followed_profile_id;
grant select on public.marketplace_creator_follow_counts_public to anon,authenticated;

-- Prevent normal creator/moderator updates from changing editorial fields directly.
create or replace function public.marketplace_guard_featured_listing_fields()
returns trigger language plpgsql set search_path=public,pg_temp
as $$
begin
  if tg_op='INSERT' then
    if (new.is_featured is distinct from false or new.featured_at is not null or new.featured_by is not null)
       and not coalesce(public.marketplace_is_admin(),false) then
      raise exception 'Only an authorized marketplace admin may curate featured resources.' using errcode='42501';
    end if;
    return new;
  end if;
  if (old.is_featured is distinct from new.is_featured
      or old.featured_at is distinct from new.featured_at
      or old.featured_by is distinct from new.featured_by)
     and not coalesce(public.marketplace_is_admin(),false) then
    raise exception 'Only an authorized marketplace admin may curate featured resources.' using errcode='42501';
  end if;
  return new;
end;
$$;
create trigger marketplace_featured_fields_admin_only
  before insert or update of is_featured,featured_at,featured_by on public.marketplace_listings
  for each row execute function public.marketplace_guard_featured_listing_fields();
revoke all on function public.marketplace_guard_featured_listing_fields() from public,anon,authenticated;

create or replace function public.marketplace_set_listing_featured(p_listing_id uuid,p_is_featured boolean)
returns boolean language plpgsql security definer set search_path=public,pg_temp
as $$
declare changed integer;
begin
  if auth.uid() is null or not coalesce(public.marketplace_is_admin(),false) then
    raise exception 'Marketplace admin authorization required.' using errcode='42501';
  end if;
  update public.marketplace_listings
    set is_featured=p_is_featured,
        featured_at=case when p_is_featured then now() else null end,
        featured_by=case when p_is_featured then auth.uid() else null end,
        updated_at=now()
    where id=p_listing_id and status='published';
  get diagnostics changed=row_count;
  return changed=1;
end;
$$;
revoke all on function public.marketplace_set_listing_featured(uuid,boolean) from public,anon;
grant execute on function public.marketplace_set_listing_featured(uuid,boolean) to authenticated;

commit;
