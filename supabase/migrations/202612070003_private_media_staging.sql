begin;

do $$
begin
  if to_regclass('public.marketplace_listings') is null
    or to_regclass('public.marketplace_listing_media') is null
    or to_regprocedure('public.marketplace_storage_quota_ok(uuid,text,integer,bigint)') is null
    or to_regclass('storage.objects') is null
    or to_regclass('storage.buckets') is null then
    raise exception 'Marketplace base schema and Supabase Storage are required before private media staging';
  end if;
end;
$$;

-- Existing media rows remain associated with their existing public objects.
alter table public.marketplace_listing_media
  add column if not exists bucket_id text not null default 'agent-media';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='public.marketplace_listing_media'::regclass
      and conname='marketplace_listing_media_bucket_id_check'
  ) then
    alter table public.marketplace_listing_media
      add constraint marketplace_listing_media_bucket_id_check
      check (bucket_id in ('agent-media','agent-media-staging'));
  end if;
end;
$$;

-- A conflict is safe here: this migration owns the dedicated staging bucket
-- configuration and must ensure it is private even if it was pre-created.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('agent-media-staging','agent-media-staging',false,8388608,array['image/png','image/jpeg','image/webp','image/avif'])
on conflict (id) do update set
  name=excluded.name,
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

create or replace function public.marketplace_storage_quota_ok(p_user_id uuid,p_bucket_id text,p_max_files integer,p_max_bytes bigint)
returns boolean language plpgsql stable security definer set search_path = public, storage, pg_temp
as $$
declare used_files bigint; used_bytes bigint;
begin
  if auth.uid() is distinct from p_user_id then return false; end if;
  if p_bucket_id not in ('agent-packages','agent-media','agent-media-staging') then return false; end if;
  select count(*),coalesce(sum(case when (o.metadata->>'size') ~ '^[0-9]+$' then (o.metadata->>'size')::bigint else 0 end),0)
    into used_files,used_bytes
    from storage.objects o
    where o.bucket_id=p_bucket_id and (storage.foldername(o.name))[1]=p_user_id::text;
  return used_files<p_max_files and used_bytes<p_max_bytes;
end; $$;
revoke all on function public.marketplace_storage_quota_ok(uuid,text,integer,bigint) from public, anon;
grant execute on function public.marketplace_storage_quota_ok(uuid,text,integer,bigint) to authenticated;

-- Public bucket URLs remain available for already-approved resources, but
-- authenticated clients can no longer list or write objects in that bucket.
drop policy if exists "agent media is public" on storage.objects;
drop policy if exists "creator uploads own public media" on storage.objects;
drop policy if exists "creator updates own public media" on storage.objects;
drop policy if exists "creator deletes own public media" on storage.objects;

create policy "owners read own unpublished staged media" on storage.objects
for select to authenticated using (
  bucket_id='agent-media-staging'
  and (storage.foldername(name))[1]=auth.uid()::text
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(name))[2]
      and l.owner_id=auth.uid()
      and l.status in ('draft','pending','rejected')
  )
);

create policy "owners upload own unpublished staged media" on storage.objects
for insert to authenticated with check (
  bucket_id='agent-media-staging'
  and (storage.foldername(name))[1]=auth.uid()::text
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(name))[2]
      and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
  and public.marketplace_storage_quota_ok(auth.uid(),'agent-media-staging',100,268435456)
);

-- Owners may remove staging objects while a release is editable. There is no
-- policy allowing them to delete an approved public cover through this path.
create policy "owners delete own editable staged media" on storage.objects
for delete to authenticated using (
  bucket_id='agent-media-staging'
  and (storage.foldername(name))[1]=auth.uid()::text
  and exists (
    select 1 from public.marketplace_listings l
    where l.id::text=(storage.foldername(name))[2]
      and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
);

drop policy if exists "owner manages listing media" on public.marketplace_listing_media;
create policy "owners add own staged listing media" on public.marketplace_listing_media
for insert to authenticated with check (
  bucket_id='agent-media-staging'
  and object_path like auth.uid()::text || '/' || listing_id::text || '/%'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
);
create policy "owners update own editable staged media records" on public.marketplace_listing_media
for update to authenticated using (
  bucket_id='agent-media-staging'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
) with check (
  bucket_id='agent-media-staging'
  and object_path like auth.uid()::text || '/' || listing_id::text || '/%'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
);
create policy "owners delete own editable staged media records" on public.marketplace_listing_media
for delete to authenticated using (
  bucket_id='agent-media-staging'
  and exists (
    select 1 from public.marketplace_listings l
    where l.id=listing_id and l.owner_id=auth.uid()
      and l.status in ('draft','rejected')
  )
);
grant select, insert, update, delete on public.marketplace_listing_media to authenticated;

-- icon_path is server-controlled. This prevents an owner from publishing an
-- arbitrary URL or a staging path by directly updating their listing row.
create or replace function public.marketplace_guard_listing_icon_path()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    if (tg_op='INSERT' and new.icon_path is not null)
      or (tg_op='UPDATE' and new.icon_path is distinct from old.icon_path) then
      raise exception 'Listing cover paths are managed by the marketplace server';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.marketplace_guard_listing_icon_path() from public, anon, authenticated;
drop trigger if exists marketplace_guard_listing_icon_path on public.marketplace_listings;
create trigger marketplace_guard_listing_icon_path
before insert or update of icon_path on public.marketplace_listings
for each row execute function public.marketplace_guard_listing_icon_path();

-- Storage promotion is completed and verified by the server first. This
-- service-role-only function then makes media metadata, icon_path and listing
-- publication visible in one PostgreSQL transaction.
create or replace function public.marketplace_publish_pending_listing(
  p_listing_id uuid,
  p_media jsonb,
  p_icon_path text
)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare
  listing_owner uuid;
  expected_count integer;
  provided_count integer;
  media_entry record;
  affected integer;
  first_media_path text;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Only the marketplace server may publish a listing';
  end if;
  if p_media is null or jsonb_typeof(p_media) <> 'array' then
    raise exception 'Invalid media promotion manifest';
  end if;

  select owner_id into listing_owner
    from public.marketplace_listings
    where id=p_listing_id and status='pending'
    for update;
  if listing_owner is null then return false; end if;

  select count(*) into expected_count
    from public.marketplace_listing_media where listing_id=p_listing_id;
  provided_count := jsonb_array_length(p_media);
  if provided_count <> expected_count then
    raise exception 'Media changed during listing approval';
  end if;
  if (select count(distinct item.id) from jsonb_to_recordset(p_media) as item(id uuid)) <> provided_count then
    raise exception 'Media manifest contains duplicate entries';
  end if;

  for media_entry in
    select id,object_path
    from jsonb_to_recordset(p_media) as item(id uuid,object_path text)
  loop
    if media_entry.object_path is null
      or media_entry.object_path not like listing_owner::text || '/' || p_listing_id::text || '/%'
      or position(chr(92) in media_entry.object_path)>0
      or media_entry.object_path like '%/../%'
      or media_entry.object_path like '../%'
      or media_entry.object_path like '%//%' then
      raise exception 'Media ownership could not be verified';
    end if;
    update public.marketplace_listing_media
      set bucket_id='agent-media',object_path=media_entry.object_path
      where id=media_entry.id and listing_id=p_listing_id;
    get diagnostics affected = row_count;
    if affected <> 1 then raise exception 'Media manifest does not match listing'; end if;
  end loop;

  select object_path into first_media_path
    from public.marketplace_listing_media
    where listing_id=p_listing_id
    order by sort_order,id
    limit 1;
  if first_media_path is null then
    if p_icon_path is not null then raise exception 'A listing without media cannot have a cover URL'; end if;
  elsif p_icon_path is null or position('/storage/v1/object/public/agent-media/' || first_media_path in p_icon_path)=0 then
    raise exception 'Cover URL does not match the promoted listing media';
  end if;

  update public.marketplace_listings
    set status='published',published_at=now(),rejection_reason=null,icon_path=p_icon_path,updated_at=now()
    where id=p_listing_id and status='pending';
  get diagnostics affected = row_count;
  return affected=1;
end; $$;
revoke all on function public.marketplace_publish_pending_listing(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.marketplace_publish_pending_listing(uuid,jsonb,text) to service_role;

commit;
