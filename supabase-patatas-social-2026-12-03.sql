-- Patatas 4차 (B묶음): 서버 아이콘·배너, 소개·환영·규칙 동의, 공개 서버 찾기, 내 상태·소개, 글 전달
-- 1차(2026-12-02), 2차(media), 3차(roles) 파일이 먼저 실행돼 있어야 해요. 여러 번 실행해도 안전해요.

-- ───────────── 서버: 아이콘·배너·소개·규칙·공개 ─────────────
alter table public.ptt_servers add column if not exists icon_path text;
alter table public.ptt_servers add column if not exists banner_path text;
alter table public.ptt_servers add column if not exists description text not null default '';
alter table public.ptt_servers add column if not exists welcome text not null default '';
alter table public.ptt_servers add column if not exists rules text not null default '';
alter table public.ptt_servers add column if not exists require_rules boolean not null default false;
alter table public.ptt_servers add column if not exists is_public boolean not null default false;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='ptt_servers_text_len') then
    alter table public.ptt_servers add constraint ptt_servers_text_len check (char_length(description)<=200 and char_length(welcome)<=500 and char_length(rules)<=1500);
  end if;
end $$;
create index if not exists ptt_servers_public on public.ptt_servers(is_public) where is_public;

-- ───────────── 멤버: 규칙 동의 ─────────────
alter table public.ptt_members add column if not exists agreed_at timestamptz;
update public.ptt_members set agreed_at=joined_at where agreed_at is null;
create or replace function public.ptt_member_before() returns trigger
language plpgsql security definer set search_path=public as
$$ begin
  new.agreed_at:=case when exists(select 1 from public.ptt_servers where id=new.server_id and require_rules) and new.role='member' then null else now() end;
  return new;
end $$;
drop trigger if exists ptt_member_before on public.ptt_members;
create trigger ptt_member_before before insert on public.ptt_members for each row execute function public.ptt_member_before();

-- ───────────── 글: 전달 표시 ─────────────
alter table public.ptt_msgs add column if not exists fwd_name text;
create or replace function public.ptt_msg_b() returns trigger
language plpgsql security definer set search_path=public as
$$ begin
  if coalesce(current_setting('ptt.fwd',true),'')<>'1' then new.fwd_name:=null; else new.fwd_name:=left(new.fwd_name,40); end if;
  if exists(select 1 from public.ptt_servers s join public.ptt_members m on m.server_id=s.id and m.user_id=new.user_id
            where s.id=new.server_id and s.require_rules and m.role='member' and m.agreed_at is null) then raise exception 'rules'; end if;
  return new;
end $$;
drop trigger if exists ptt_msg_b on public.ptt_msgs;
create trigger ptt_msg_b before insert on public.ptt_msgs for each row execute function public.ptt_msg_b();

-- ───────────── 내 상태·소개 ─────────────
create table if not exists public.ptt_profiles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null default 'online' check (status in ('online','away','dnd','invisible')),
  status_msg text not null default '' check (char_length(status_msg)<=60),
  bio text not null default '' check (char_length(bio)<=190),
  updated_at timestamptz not null default now()
);
alter table public.ptt_profiles enable row level security;
create or replace function public.ptt_shares(uid uuid) returns boolean
language sql stable security definer set search_path=public as
$$ select uid=auth.uid() or exists(select 1 from public.ptt_members a join public.ptt_members b on b.server_id=a.server_id where a.user_id=auth.uid() and b.user_id=uid) $$;
drop policy if exists ptt_profiles_sel on public.ptt_profiles;
create policy ptt_profiles_sel on public.ptt_profiles for select to authenticated using (public.ptt_shares(user_id));

create or replace function public.ptt_set_profile(sstatus text, smsg text, sbio text) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if sstatus not in ('online','away','dnd','invisible') then raise exception 'perm'; end if;
  insert into public.ptt_profiles(user_id,status,status_msg,bio) values(me,sstatus,left(trim(coalesce(smsg,'')),60),left(trim(coalesce(sbio,'')),190))
    on conflict(user_id) do update set status=excluded.status,status_msg=excluded.status_msg,bio=excluded.bio,updated_at=now();
end $$;

-- ───────────── 서버 소개·그림·공개 설정 ─────────────
create or replace function public.ptt_set_info(sid uuid, sdesc text, swelcome text, srules text, sreq boolean, spublic boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_servers; begin
  select * into s from public.ptt_servers where id=sid;
  if s.id is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if coalesce(spublic,false)<>s.is_public and public.ptt_role(sid)<>'owner' then raise exception 'perm'; end if;
  if coalesce(spublic,false) and char_length(trim(coalesce(sdesc,'')))=0 then raise exception 'desc'; end if;
  update public.ptt_servers set description=left(trim(coalesce(sdesc,'')),200), welcome=left(trim(coalesce(swelcome,'')),500), rules=left(trim(coalesce(srules,'')),1500),
    require_rules=coalesce(sreq,false), is_public=coalesce(spublic,false) where id=sid;
  perform public.ptt_log(sid,'server_edit','소개');
end $$;

create or replace function public.ptt_set_art(sid uuid, kind text, spath text) returns text
language plpgsql security definer set search_path=public,storage as
$$ declare old text; begin
  if not public.ptt_is_admin(sid) or kind not in ('icon','banner') then raise exception 'perm'; end if;
  if spath is not null then
    if spath not like sid::text||'/'||kind||'/%' or public.ptt_obj_sid(spath) is null
       or not exists(select 1 from storage.objects where bucket_id='ptt' and name=spath) then raise exception 'path'; end if;
  end if;
  if kind='icon' then select icon_path into old from public.ptt_servers where id=sid; update public.ptt_servers set icon_path=spath where id=sid;
  else select banner_path into old from public.ptt_servers where id=sid; update public.ptt_servers set banner_path=spath where id=sid; end if;
  perform public.ptt_log(sid,'server_edit',kind);
  return old;
end $$;

create or replace function public.ptt_agree(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  update public.ptt_members set agreed_at=now() where server_id=sid and user_id=public.ptt_uid() and agreed_at is null;
end $$;

-- ───────────── 공개 서버 찾기 ─────────────
create or replace function public.ptt_discover(q text default '', lim int default 30) returns table(id uuid, name text, color text, icon_path text, description text, members int, joined boolean)
language sql stable security definer set search_path=public as
$$ select s.id,s.name,s.color,s.icon_path,s.description,
    (select count(*)::int from public.ptt_members m where m.server_id=s.id),
    exists(select 1 from public.ptt_members m where m.server_id=s.id and m.user_id=auth.uid())
  from public.ptt_servers s
  where s.is_public and auth.uid() is not null
    and not exists(select 1 from public.ptt_bans b where b.server_id=s.id and b.user_id=auth.uid())
    and (coalesce(q,'')='' or s.name ilike '%'||replace(replace(replace(left(q,40),'\','\\'),'%','\%'),'_','\_')||'%' or s.description ilike '%'||replace(replace(replace(left(q,40),'\','\\'),'%','\%'),'_','\_')||'%')
  order by 6 desc, s.created_at desc
  limit least(greatest(coalesce(lim,30),1),50) $$;

create or replace function public.ptt_join_public(sid uuid) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if not exists(select 1 from public.ptt_servers where id=sid and is_public) then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_members where server_id=sid and user_id=me) then return sid; end if;
  if exists(select 1 from public.ptt_bans where server_id=sid and user_id=me) then raise exception 'banned'; end if;
  if (select count(*) from public.ptt_members where user_id=me)>=20 then raise exception 'too many joined'; end if;
  if (select count(*) from public.ptt_members where server_id=sid)>=500 then raise exception 'full'; end if;
  insert into public.ptt_members(server_id,user_id,role) values(sid,me,'member');
  insert into public.ptt_reads(user_id,channel_id,last_id)
    select me,c.id,coalesce((select max(m.id) from public.ptt_msgs m where m.channel_id=c.id),0) from public.ptt_channels c where c.server_id=sid and not c.private
    on conflict do nothing;
  return sid;
end $$;

-- ───────────── 글 전달 (같은 서버의 채널로, 글과 스티커만) ─────────────
create or replace function public.ptt_forward(mid bigint, cid uuid) returns bigint
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; c public.ptt_channels; me uuid:=public.ptt_uid(); nm text; nid bigint; begin
  select * into m from public.ptt_msgs where id=mid;
  select * into c from public.ptt_channels where id=cid;
  if m.id is null or c.id is null or c.server_id<>m.server_id or not public.ptt_can_view(m.channel_id) or not public.ptt_can_view(cid) then raise exception 'perm'; end if;
  if m.kind<>'sticker' and char_length(coalesce(m.body,''))=0 then raise exception 'fwdimg'; end if;
  select coalesce(mb.nick,p.display_name,p.username,'알 수 없음') into nm from public.ptt_members mb left join public.profiles p on p.id=mb.user_id where mb.server_id=m.server_id and mb.user_id=m.user_id;
  perform set_config('ptt.fwd','1',true);
  insert into public.ptt_msgs(channel_id,server_id,user_id,body,kind,image_path,fwd_name,mentions)
    values(cid,m.server_id,me,m.body,case when m.kind='sticker' then 'sticker' else 'text' end,case when m.kind='sticker' then m.image_path end,coalesce(nm,'알 수 없음'),'{}') returning id into nid;
  perform set_config('ptt.fwd','',true);
  return nid;
end $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function public.ptt_member_before(), public.ptt_msg_b(), public.ptt_shares(uuid) from public, anon;
revoke all on function public.ptt_set_profile(text,text,text), public.ptt_set_info(uuid,text,text,text,boolean,boolean), public.ptt_set_art(uuid,text,text), public.ptt_agree(uuid),
  public.ptt_discover(text,int), public.ptt_join_public(uuid), public.ptt_forward(bigint,uuid) from public, anon;
grant execute on function public.ptt_shares(uuid), public.ptt_set_profile(text,text,text), public.ptt_set_info(uuid,text,text,text,boolean,boolean), public.ptt_set_art(uuid,text,text), public.ptt_agree(uuid),
  public.ptt_discover(text,int), public.ptt_join_public(uuid), public.ptt_forward(bigint,uuid) to authenticated;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_profiles'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
