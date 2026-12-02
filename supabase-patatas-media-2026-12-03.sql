-- Patatas 2차: 서버 이모티콘 · 스티커 · 글 사진 (Supabase Storage)
-- 먼저 1차 파일(supabase-patatas-2026-12-02.sql)이 실행돼 있어야 해요.
-- Supabase > SQL Editor 에 통째로 붙여넣고 Run 한 번. 여러 번 실행해도 안전해요.

-- ───────────── 저장 칸 (사진 버킷) ─────────────
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('ptt','ptt',true,2097152,array['image/webp','image/png','image/jpeg','image/gif'])
on conflict(id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/webp','image/png','image/jpeg','image/gif'];

-- ───────────── 테이블 ─────────────
create table if not exists public.ptt_emojis(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  name text not null check (name ~ '^[A-Za-z0-9_]{2,20}$'),
  path text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(server_id,name)
);
create table if not exists public.ptt_stickers(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  path text not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ptt_stickers_server on public.ptt_stickers(server_id);

alter table public.ptt_msgs add column if not exists image_path text;
alter table public.ptt_msgs add column if not exists kind text not null default 'text';
alter table public.ptt_msgs drop constraint if exists ptt_msgs_kind_check;
alter table public.ptt_msgs add constraint ptt_msgs_kind_check check (kind in ('text','sticker'));
alter table public.ptt_msgs drop constraint if exists ptt_msgs_body_check;
alter table public.ptt_msgs add constraint ptt_msgs_body_check check (char_length(body)<=2000 and (char_length(body)>=1 or image_path is not null));
alter table public.ptt_reacts drop constraint if exists ptt_reacts_emoji_check;
alter table public.ptt_reacts add constraint ptt_reacts_emoji_check check (char_length(emoji) between 1 and 24);

alter table public.ptt_emojis enable row level security;
alter table public.ptt_stickers enable row level security;
drop policy if exists ptt_emojis_sel on public.ptt_emojis;
create policy ptt_emojis_sel on public.ptt_emojis for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_stickers_sel on public.ptt_stickers;
create policy ptt_stickers_sel on public.ptt_stickers for select to authenticated using (public.ptt_is_member(server_id));

-- ───────────── 사진 올리기 규칙 (경로: 서버번호/emoji|sticker|img/파일) ─────────────
create or replace function public.ptt_obj_sid(oname text) returns uuid
language sql immutable as
$$ select case when oname ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(emoji|sticker|img)/[A-Za-z0-9._-]{1,80}$' then split_part(oname,'/',1)::uuid end $$;

create or replace function public.ptt_obj_ok(oname text) returns boolean
language plpgsql stable security definer set search_path=public,storage as
$$ declare sid uuid:=public.ptt_obj_sid(oname); kind text:=split_part(oname,'/',2); used bigint; begin
  if sid is null or auth.uid() is null then return false; end if;
  if kind in ('emoji','sticker') then return public.ptt_is_admin(sid); end if;
  if not public.ptt_is_member(sid) then return false; end if;
  select coalesce(sum((metadata->>'size')::bigint),0) into used from storage.objects where bucket_id='ptt' and name like sid::text||'/%';
  return used < 200*1024*1024;   -- 서버당 사진 저장 200MB
end $$;

create or replace function public.ptt_obj_member(oname text) returns boolean
language sql stable security definer set search_path=public as
$$ select public.ptt_obj_sid(oname) is not null and public.ptt_is_member(public.ptt_obj_sid(oname)) $$;

create or replace function public.ptt_obj_admin(oname text) returns boolean
language sql stable security definer set search_path=public as
$$ select public.ptt_obj_sid(oname) is not null and public.ptt_is_admin(public.ptt_obj_sid(oname)) $$;

drop policy if exists ptt_obj_ins on storage.objects;
create policy ptt_obj_ins on storage.objects for insert to authenticated with check (bucket_id='ptt' and public.ptt_obj_ok(name));
drop policy if exists ptt_obj_sel on storage.objects;
create policy ptt_obj_sel on storage.objects for select to authenticated using (bucket_id='ptt' and public.ptt_obj_member(name));
drop policy if exists ptt_obj_del on storage.objects;
create policy ptt_obj_del on storage.objects for delete to authenticated using (bucket_id='ptt' and (owner=auth.uid() or public.ptt_obj_admin(name)));

-- ───────────── 이모티콘 · 스티커 관리 ─────────────
create or replace function public.ptt_add_emoji(sid uuid, ename text, epath text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if epath not like sid::text||'/emoji/%' or public.ptt_obj_sid(epath) is null then raise exception 'path'; end if;
  if (select count(*) from public.ptt_emojis where server_id=sid)>=50 then raise exception 'emojis'; end if;
  if exists(select 1 from public.ptt_emojis where server_id=sid and lower(name)=lower(ename)) then raise exception 'dup'; end if;
  insert into public.ptt_emojis(server_id,name,path,created_by) values(sid,ename,epath,auth.uid()) returning ptt_emojis.id into id;
  return id;
end $$;

create or replace function public.ptt_del_emoji(eid uuid) returns text
language plpgsql security definer set search_path=public as
$$ declare e public.ptt_emojis; begin
  select * into e from public.ptt_emojis where id=eid;
  if e.id is null or not public.ptt_is_admin(e.server_id) then raise exception 'perm'; end if;
  delete from public.ptt_emojis where id=eid;
  return e.path;
end $$;

create or replace function public.ptt_add_sticker(sid uuid, sname text, spath text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; n text:=left(trim(coalesce(sname,'')),20); begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if spath not like sid::text||'/sticker/%' or public.ptt_obj_sid(spath) is null then raise exception 'path'; end if;
  if (select count(*) from public.ptt_stickers where server_id=sid)>=20 then raise exception 'stickers'; end if;
  insert into public.ptt_stickers(server_id,name,path,created_by) values(sid,n,spath,auth.uid()) returning ptt_stickers.id into id;
  return id;
end $$;

create or replace function public.ptt_del_sticker(stid uuid) returns text
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_stickers; begin
  select * into s from public.ptt_stickers where id=stid;
  if s.id is null or not public.ptt_is_admin(s.server_id) then raise exception 'perm'; end if;
  delete from public.ptt_stickers where id=stid;
  return s.path;
end $$;

-- ───────────── 글 보내기 검사 (사진·스티커 포함으로 교체) ─────────────
create or replace function public.ptt_msg_before() returns trigger
language plpgsql security definer set search_path=public as
$$ declare ch public.ptt_channels; mb public.ptt_members; rt public.ptt_msgs; begin
  select * into ch from public.ptt_channels where id=new.channel_id;
  if ch.id is null or ch.server_id<>new.server_id then raise exception 'channel'; end if;
  select * into mb from public.ptt_members where server_id=new.server_id and user_id=new.user_id;
  if mb.user_id is null then raise exception 'perm'; end if;
  if mb.role='member' then
    if mb.muted_until is not null and mb.muted_until>now() then raise exception 'muted'; end if;
    if ch.write_role='admin' then raise exception 'readonly'; end if;
    if ch.slow>0 and exists(select 1 from public.ptt_msgs where channel_id=ch.id and user_id=new.user_id and created_at>now()-make_interval(secs=>ch.slow)) then raise exception 'slow'; end if;
  end if;
  if new.kind='sticker' then
    if new.image_path is null or not exists(select 1 from public.ptt_stickers where server_id=new.server_id and path=new.image_path) then raise exception 'path'; end if;
  elsif new.image_path is not null then
    if new.image_path not like new.server_id::text||'/img/%' or public.ptt_obj_sid(new.image_path) is null then raise exception 'path'; end if;
  end if;
  if new.reply_to is not null then
    select * into rt from public.ptt_msgs where id=new.reply_to;
    if rt.id is null or rt.channel_id<>new.channel_id then new.reply_to:=null; end if;
  end if;
  new.pinned:=false; new.edited_at:=null;
  new.mentions:=coalesce((select array_agg(u) from (select distinct u from unnest(new.mentions) u
     where exists(select 1 from public.ptt_members x where x.server_id=new.server_id and x.user_id=u) limit 20) t),'{}');
  return new;
end $$;

create or replace function public.ptt_edit_msg(mid bigint, newbody text, newmentions uuid[] default '{}') returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; b text:=trim(coalesce(newbody,'')); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or m.user_id<>public.ptt_uid() or not public.ptt_is_member(m.server_id) or m.kind='sticker' then raise exception 'perm'; end if;
  if char_length(b)>2000 or (char_length(b)<1 and m.image_path is null) then raise exception 'body'; end if;
  update public.ptt_msgs set body=b, edited_at=now(),
    mentions=coalesce((select array_agg(u) from (select distinct u from unnest(newmentions) u
      where exists(select 1 from public.ptt_members x where x.server_id=m.server_id and x.user_id=u) limit 20) t),'{}')
    where id=mid;
end $$;

-- 글 지울 때 사진 경로를 돌려줘요 (브라우저가 파일도 같이 지워요)
drop function if exists public.ptt_delete_msg(bigint);
create or replace function public.ptt_delete_msg(mid bigint) returns text
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null then return null; end if;
  if m.user_id<>public.ptt_uid() and not public.ptt_is_admin(m.server_id) then raise exception 'perm'; end if;
  delete from public.ptt_msgs where id=mid;
  return case when m.kind='text' then m.image_path end;
end $$;

-- 반응: 서버 이모티콘(:이름:)도 가능
create or replace function public.ptt_react(mid bigint, emo text) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; me uuid:=public.ptt_uid(); e text:=left(trim(coalesce(emo,'')),24); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_is_member(m.server_id) or e='' then raise exception 'perm'; end if;
  if e ~ '^:[A-Za-z0-9_]{2,20}:$' then
    if not exists(select 1 from public.ptt_emojis where server_id=m.server_id and name=substr(e,2,char_length(e)-2)) then raise exception 'perm'; end if;
  elsif char_length(e)>8 then raise exception 'perm'; end if;
  if exists(select 1 from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e) then
    delete from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e;
  else
    if (select count(distinct emoji) from public.ptt_reacts where msg_id=mid)>=20 then raise exception 'reacts'; end if;
    insert into public.ptt_reacts(msg_id,server_id,user_id,emoji) values(mid,m.server_id,me,e);
  end if;
end $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function
  public.ptt_obj_sid(text), public.ptt_obj_ok(text), public.ptt_obj_member(text), public.ptt_obj_admin(text),
  public.ptt_add_emoji(uuid,text,text), public.ptt_del_emoji(uuid), public.ptt_add_sticker(uuid,text,text), public.ptt_del_sticker(uuid),
  public.ptt_msg_before(), public.ptt_edit_msg(bigint,text,uuid[]), public.ptt_delete_msg(bigint), public.ptt_react(bigint,text)
  from public, anon;
grant execute on function
  public.ptt_obj_sid(text), public.ptt_obj_ok(text), public.ptt_obj_member(text), public.ptt_obj_admin(text),
  public.ptt_add_emoji(uuid,text,text), public.ptt_del_emoji(uuid), public.ptt_add_sticker(uuid,text,text), public.ptt_del_sticker(uuid),
  public.ptt_edit_msg(bigint,text,uuid[]), public.ptt_delete_msg(bigint), public.ptt_react(bigint,text)
  to authenticated;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_emojis','ptt_stickers'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
