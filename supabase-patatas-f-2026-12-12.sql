-- Patatas F묶음: 서버 관리 — 상단 공지, 긴급 잠금, 신규 멤버 제한, 가입 승인, 자동 환영·역할, 입장/퇴장 글, 규칙 다시 동의,
--                 서버별 프로필 사진, 서버 템플릿, 관리자 정리 도구, 저장 용량, 서버 통계, 채널 즐겨찾기·내 순서
-- 앞의 SQL 7개와 E묶음(supabase-patatas-e-2026-12-12.sql) 다음에 Supabase SQL Editor에서 한 번 실행해요. 여러 번 실행해도 괜찮아요.

-- ───────────── 열 추가 ─────────────
alter table public.ptt_servers add column if not exists locked boolean not null default false;
alter table public.ptt_servers add column if not exists notice text not null default '';
alter table public.ptt_servers add column if not exists notice_at timestamptz;
alter table public.ptt_servers add column if not exists rules_at timestamptz not null default 'epoch';
alter table public.ptt_servers add column if not exists newbie_min int not null default 0;
alter table public.ptt_servers add column if not exists join_approval boolean not null default false;
alter table public.ptt_servers add column if not exists auto_role uuid references public.ptt_roles(id) on delete set null;
alter table public.ptt_servers add column if not exists welcome_ch uuid references public.ptt_channels(id) on delete set null;
alter table public.ptt_servers add column if not exists welcome_auto boolean not null default false;
alter table public.ptt_servers add column if not exists join_msg boolean not null default false;
alter table public.ptt_servers add column if not exists leave_msg boolean not null default false;
do $$ begin
  alter table public.ptt_servers add constraint ptt_servers_notice_len check (char_length(notice)<=200 and newbie_min between 0 and 10080);
exception when duplicate_object then null; end $$;
alter table public.ptt_members add column if not exists avatar_path text;

-- 저장소 경로 규칙에 서버별 프로필 사진(avatar) 추가
create or replace function public.ptt_obj_sid(oname text) returns uuid
language sql immutable as
$$ select case when oname ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(emoji|sticker|img|icon|banner|file|avatar)/[A-Za-z0-9._-]{1,80}$' then split_part(oname,'/',1)::uuid end $$;

-- ───────────── 서버 설정 저장 ─────────────
create or replace function public.ptt_set_notice(sid uuid, txt text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  update public.ptt_servers set notice=left(trim(coalesce(txt,'')),200), notice_at=case when trim(coalesce(txt,''))='' then null else now() end where id=sid;
  perform public.ptt_log(sid,'server_edit','상단 공지');
end $$;

create or replace function public.ptt_set_lock(sid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  update public.ptt_servers set locked=coalesce(v,false) where id=sid;
  perform public.ptt_log(sid,'server_edit',case when coalesce(v,false) then '긴급 잠금 켬' else '긴급 잠금 끔' end);
end $$;

create or replace function public.ptt_set_access(sid uuid, nmin int, approval boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  update public.ptt_servers set newbie_min=least(greatest(coalesce(nmin,0),0),10080), join_approval=coalesce(approval,false) where id=sid;
  perform public.ptt_log(sid,'server_edit','가입 설정');
end $$;

create or replace function public.ptt_set_welcome(sid uuid, wch uuid, wauto boolean, jmsg boolean, lmsg boolean, arole uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if wch is not null and not exists(select 1 from public.ptt_channels where id=wch and server_id=sid and kind='text') then raise exception 'channel'; end if;
  if arole is not null and not exists(select 1 from public.ptt_roles where id=arole and server_id=sid) then raise exception 'perm'; end if;
  update public.ptt_servers set welcome_ch=wch, welcome_auto=coalesce(wauto,false), join_msg=coalesce(jmsg,false), leave_msg=coalesce(lmsg,false), auto_role=arole where id=sid;
  perform public.ptt_log(sid,'server_edit','자동 환영');
end $$;

-- 규칙이 바뀌면 다시 동의가 필요해요
create or replace function public.ptt_set_info(sid uuid, sdesc text, swelcome text, srules text, sreq boolean, spublic boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_servers; nr text:=left(trim(coalesce(srules,'')),1500); begin
  select * into s from public.ptt_servers where id=sid;
  if s.id is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if coalesce(spublic,false)<>s.is_public and public.ptt_role(sid)<>'owner' then raise exception 'perm'; end if;
  if coalesce(spublic,false) and char_length(trim(coalesce(sdesc,'')))=0 then raise exception 'desc'; end if;
  update public.ptt_servers set description=left(trim(coalesce(sdesc,'')),200), welcome=left(trim(coalesce(swelcome,'')),500), rules=nr,
    require_rules=coalesce(sreq,false), is_public=coalesce(spublic,false),
    rules_at=case when coalesce(sreq,false) and nr is distinct from s.rules then now() else rules_at end where id=sid;
  perform public.ptt_log(sid,'server_edit','소개');
end $$;

create or replace function public.ptt_rules_reset(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  update public.ptt_servers set rules_at=now() where id=sid;
  perform public.ptt_log(sid,'server_edit','규칙 다시 동의 요청');
end $$;

create or replace function public.ptt_agree(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  update public.ptt_members m set agreed_at=now() where m.server_id=sid and m.user_id=public.ptt_uid()
    and (m.agreed_at is null or m.agreed_at<coalesce((select s.rules_at from public.ptt_servers s where s.id=sid),'epoch'));
end $$;

-- 글쓰기 제한: 긴급 잠금, 신규 멤버 대기 시간, 규칙 다시 동의 (일반 멤버만. 웹훅·시스템 글은 건너뛰어요)
create or replace function public.ptt_msg_f() returns trigger
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_servers; mb public.ptt_members; begin
  if coalesce(current_setting('ptt.sys',true),'')='1' or coalesce(current_setting('ptt.bot',true),'')='1' then return new; end if;
  select * into mb from public.ptt_members where server_id=new.server_id and user_id=new.user_id;
  if mb.user_id is null or mb.role<>'member' then return new; end if;
  select * into s from public.ptt_servers where id=new.server_id;
  if s.locked then raise exception 'locked'; end if;
  if s.newbie_min>0 and mb.joined_at>now()-make_interval(mins=>s.newbie_min) then raise exception 'newbie'; end if;
  if s.require_rules and mb.agreed_at is not null and mb.agreed_at<s.rules_at then raise exception 'rules'; end if;
  return new;
end $$;
drop trigger if exists ptt_msg_f on public.ptt_msgs;
create trigger ptt_msg_f before insert on public.ptt_msgs for each row execute function public.ptt_msg_f();

-- ───────────── 가입: 잠금 · 승인 ─────────────
create table if not exists public.ptt_join_requests(
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(server_id,user_id)
);
alter table public.ptt_join_requests enable row level security;

create or replace function public.ptt_do_join(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if exists(select 1 from public.ptt_members where server_id=sid and user_id=uid) then return; end if;
  if exists(select 1 from public.ptt_bans where server_id=sid and user_id=uid) then raise exception 'banned'; end if;
  if (select count(*) from public.ptt_members where user_id=uid)>=20 then raise exception 'too many joined'; end if;
  if (select count(*) from public.ptt_members where server_id=sid)>=500 then raise exception 'full'; end if;
  insert into public.ptt_members(server_id,user_id,role) values(sid,uid,'member');
  insert into public.ptt_reads(user_id,channel_id,last_id)
    select uid,c.id,coalesce((select max(m.id) from public.ptt_msgs m where m.channel_id=c.id),0) from public.ptt_channels c where c.server_id=sid
    on conflict do nothing;
end $$;

create or replace function public.ptt_join(icode text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); i public.ptt_invites; s public.ptt_servers; begin
  select * into i from public.ptt_invites where code=icode for update;
  if i.code is null then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_members where server_id=i.server_id and user_id=me) then return i.server_id; end if;
  if i.revoked or (i.expires_at is not null and i.expires_at<=now()) or (i.max_uses is not null and i.uses>=i.max_uses) then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_bans where server_id=i.server_id and user_id=me) then raise exception 'banned'; end if;
  select * into s from public.ptt_servers where id=i.server_id;
  if s.locked then raise exception 'sealed'; end if;
  if s.join_approval then
    if (select count(*) from public.ptt_join_requests where server_id=s.id)>=200 then raise exception 'full'; end if;
    insert into public.ptt_join_requests(server_id,user_id) values(s.id,me) on conflict do nothing;
    return null;
  end if;
  perform public.ptt_do_join(i.server_id,me);
  update public.ptt_invites set uses=uses+1 where code=i.code;
  return i.server_id;
end $$;

create or replace function public.ptt_join_public(sid uuid) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); s public.ptt_servers; begin
  select * into s from public.ptt_servers where id=sid and is_public;
  if s.id is null then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_members where server_id=sid and user_id=me) then return sid; end if;
  if exists(select 1 from public.ptt_bans where server_id=sid and user_id=me) then raise exception 'banned'; end if;
  if s.locked then raise exception 'sealed'; end if;
  if s.join_approval then
    if (select count(*) from public.ptt_join_requests where server_id=sid)>=200 then raise exception 'full'; end if;
    insert into public.ptt_join_requests(server_id,user_id) values(sid,me) on conflict do nothing;
    return null;
  end if;
  perform public.ptt_do_join(sid,me);
  return sid;
end $$;

create or replace function public.ptt_invite_info(icode text) returns json
language plpgsql security definer set search_path=public as $$ declare i public.ptt_invites; s public.ptt_servers; ok boolean; begin
  perform public.ptt_uid();
  select * into i from public.ptt_invites where code=icode;
  if i.code is null then return json_build_object('valid',false); end if;
  select * into s from public.ptt_servers where id=i.server_id;
  ok:=not i.revoked and (i.expires_at is null or i.expires_at>now()) and (i.max_uses is null or i.uses<i.max_uses);
  return json_build_object('valid',ok,'server_id',s.id,'name',s.name,'color',s.color,
    'members',(select count(*) from public.ptt_members where server_id=s.id),
    'joined',exists(select 1 from public.ptt_members where server_id=s.id and user_id=auth.uid()),
    'banned',exists(select 1 from public.ptt_bans where server_id=s.id and user_id=auth.uid()),
    'approval',s.join_approval,'locked',s.locked,
    'pending',exists(select 1 from public.ptt_join_requests where server_id=s.id and user_id=auth.uid()));
end $$;

create or replace function public.ptt_join_list(sid uuid) returns table(user_id uuid, created_at timestamptz)
language sql stable security definer set search_path=public as
$$ select r.user_id,r.created_at from public.ptt_join_requests r where r.server_id=sid and public.ptt_has(sid,'members') order by r.created_at limit 200 $$;

create or replace function public.ptt_join_decide(sid uuid, uid uuid, ok boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_has(sid,'members') then raise exception 'perm'; end if;
  if not exists(select 1 from public.ptt_join_requests where server_id=sid and user_id=uid) then return; end if;
  if coalesce(ok,false) then perform public.ptt_do_join(sid,uid); end if;
  delete from public.ptt_join_requests where server_id=sid and user_id=uid;
  perform public.ptt_log(sid,'server_edit',case when coalesce(ok,false) then '가입 승인' else '가입 거절' end,uid::text);
end $$;

-- ───────────── 자동 역할 · 환영 · 입장/퇴장 글 ─────────────
create or replace function public.ptt_member_in() returns trigger
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_servers; begin
  if new.role<>'member' then return new; end if;
  select * into s from public.ptt_servers where id=new.server_id;
  if s.id is null then return new; end if;
  if s.auto_role is not null then
    insert into public.ptt_member_roles(server_id,user_id,role_id) select s.id,new.user_id,s.auto_role
      where exists(select 1 from public.ptt_roles where id=s.auto_role and server_id=s.id) on conflict do nothing;
  end if;
  if s.welcome_ch is not null then
    if s.welcome_auto and s.welcome<>'' then perform public.ptt_post_sys(s.welcome_ch,'welcome|'||new.user_id||'|'||s.welcome);
    elsif s.join_msg then perform public.ptt_post_sys(s.welcome_ch,'join|'||new.user_id); end if;
  end if;
  return new;
end $$;
drop trigger if exists ptt_member_in on public.ptt_members;
create trigger ptt_member_in after insert on public.ptt_members for each row execute function public.ptt_member_in();

create or replace function public.ptt_member_out() returns trigger
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_servers; begin
  select * into s from public.ptt_servers where id=old.server_id;
  if s.id is not null and s.leave_msg and s.welcome_ch is not null and old.role='member' then
    perform public.ptt_post_sys(s.welcome_ch,'leave|'||old.user_id);
  end if;
  return old;
end $$;
drop trigger if exists ptt_member_out on public.ptt_members;
create trigger ptt_member_out after delete on public.ptt_members for each row execute function public.ptt_member_out();

-- ───────────── 서버별 프로필 사진 ─────────────
create or replace function public.ptt_set_avatar(sid uuid, spath text) returns text
language plpgsql security definer set search_path=public,storage as
$$ declare me uuid:=public.ptt_uid(); old text; begin
  if not public.ptt_is_member(sid) then raise exception 'perm'; end if;
  if spath is not null then
    if spath not like sid::text||'/avatar/'||me::text||'-%' or public.ptt_obj_sid(spath) is null
       or not exists(select 1 from storage.objects where bucket_id='ptt' and name=spath) then raise exception 'path'; end if;
  end if;
  select avatar_path into old from public.ptt_members where server_id=sid and user_id=me;
  update public.ptt_members set avatar_path=spath where server_id=sid and user_id=me;
  return old;
end $$;

-- ───────────── 서버 템플릿 ─────────────
create table if not exists public.ptt_templates(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  name text not null check (char_length(name) between 1 and 30),
  snap jsonb not null,
  shared boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.ptt_templates enable row level security;
drop policy if exists ptt_tpl_sel on public.ptt_templates;
create policy ptt_tpl_sel on public.ptt_templates for select to authenticated using (owner_id=auth.uid());

create or replace function public.ptt_template_save(sid uuid, tname text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); n text:=left(trim(coalesce(tname,'')),30); sn jsonb; tid uuid; s public.ptt_servers; begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if (select count(*) from public.ptt_templates where owner_id=me)>=10 then raise exception 'templates'; end if;
  select * into s from public.ptt_servers where id=sid;
  sn:=jsonb_build_object('welcome',s.welcome,'rules',s.rules,'require_rules',s.require_rules,
    'channels',coalesce((select jsonb_agg(jsonb_build_object('name',c.name,'cat',c.cat,'topic',c.topic,'write_role',c.write_role,'slow',c.slow,'kind',c.kind,'tags',to_jsonb(c.tags)) order by c.pos)
        from public.ptt_channels c where c.server_id=sid and not c.private),'[]'::jsonb),
    'roles',coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'color',r.color,'perms',to_jsonb(r.perms),'selfassign',r.selfassign) order by r.pos) from public.ptt_roles r where r.server_id=sid),'[]'::jsonb));
  insert into public.ptt_templates(owner_id,name,snap) values(me,n,sn) returning id into tid;
  return tid;
end $$;

create or replace function public.ptt_template_delete(tid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin delete from public.ptt_templates where id=tid and owner_id=public.ptt_uid(); end $$;

create or replace function public.ptt_template_share(tid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin update public.ptt_templates set shared=coalesce(v,false) where id=tid and owner_id=public.ptt_uid(); end $$;

create or replace function public.ptt_template_use(tid uuid, sname text, scolor text default '#d9b27c') returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); t public.ptt_templates; sid uuid; c jsonb; r jsonb; i int:=0; begin
  select * into t from public.ptt_templates where id=tid and (owner_id=me or shared);
  if t.id is null then raise exception 'invalid'; end if;
  sid:=public.ptt_create_server(sname,scolor);
  update public.ptt_servers set welcome=left(coalesce(t.snap->>'welcome',''),500), rules=left(coalesce(t.snap->>'rules',''),1500), require_rules=coalesce((t.snap->>'require_rules')::boolean,false) where id=sid;
  if jsonb_array_length(coalesce(t.snap->'channels','[]'::jsonb))>0 then
    delete from public.ptt_channels where server_id=sid;
    for c in select * from jsonb_array_elements(t.snap->'channels') limit 20 loop
      insert into public.ptt_channels(server_id,name,cat,topic,write_role,slow,pos,kind,tags)
        values(sid,left(coalesce(c->>'name','채널'),30),left(coalesce(nullif(c->>'cat',''),'대화'),20),left(c->>'topic',100),
               case when c->>'write_role'='admin' then 'admin' else 'all' end,least(greatest(coalesce((c->>'slow')::int,0),0),3600),i,
               case when c->>'kind'='forum' then 'forum' else 'text' end,
               coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(c->'tags','[]'::jsonb)) x),'{}'));
      i:=i+1;
    end loop;
  end if;
  for r in select * from jsonb_array_elements(coalesce(t.snap->'roles','[]'::jsonb)) limit 15 loop
    insert into public.ptt_roles(server_id,name,color,perms,selfassign,pos)
      values(sid,left(coalesce(r->>'name','역할'),20),case when (r->>'color') ~ '^#[0-9a-fA-F]{6}$' then r->>'color' else '#a79b8c' end,
             coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(r->'perms','[]'::jsonb)) x where x in ('channels','messages','pins','members','bans','invites','emojis','audit','events','everyone')),'{}'),
             coalesce((r->>'selfassign')::boolean,false),(select count(*) from public.ptt_roles where server_id=sid));
  end loop;
  return sid;
end $$;

-- ───────────── 관리자 정리 도구 · 저장 용량 · 통계 ─────────────
create or replace function public.ptt_purge(sid uuid, cid uuid default null, uid uuid default null, newer_h int default null, older_d int default null, only_files boolean default false) returns jsonb
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); own boolean; n int; paths text[]; begin
  if not public.ptt_has(sid,'messages') then raise exception 'perm'; end if;
  if uid is null and newer_h is null and older_d is null and not coalesce(only_files,false) then raise exception 'purge'; end if;
  own:=public.ptt_role(sid)='owner';
  with d as (delete from public.ptt_msgs where id in (
      select m.id from public.ptt_msgs m where m.server_id=sid and (cid is null or m.channel_id=cid) and (uid is null or m.user_id=uid)
        and (newer_h is null or m.created_at>now()-make_interval(hours=>newer_h)) and (older_d is null or m.created_at<now()-make_interval(days=>older_d))
        and (not coalesce(only_files,false) or m.has_att) and not m.pinned and m.kind<>'system'
        and (own or not exists(select 1 from public.ptt_members x where x.server_id=sid and x.user_id=m.user_id and x.role in ('owner','admin')))
      order by m.id limit 1000) returning image_path,files,kind)
  select count(*), coalesce(array_agg(p) filter (where p is not null),'{}') into n,paths from (
    select case when kind='text' then image_path end as p from d
    union all select f->>'p' from d, jsonb_array_elements(d.files) f) z;
  perform public.ptt_log(sid,'msg_delete','정리',n||'개');
  return jsonb_build_object('n',n,'paths',to_jsonb(paths));
end $$;

create or replace function public.ptt_storage(sid uuid) returns table(kind text, files int, bytes bigint)
language sql stable security definer set search_path=public,storage as
$$ select split_part(o.name,'/',2), count(*)::int, coalesce(sum((o.metadata->>'size')::bigint),0)::bigint
   from storage.objects o where o.bucket_id='ptt' and o.name like sid::text||'/%' and public.ptt_is_admin(sid) group by 1 order by 3 desc $$;

create or replace function public.ptt_stats(sid uuid) returns jsonb
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  return jsonb_build_object(
    'members',(select count(*) from public.ptt_members where server_id=sid),
    'new7',(select count(*) from public.ptt_members where server_id=sid and joined_at>now()-interval '7 days'),
    'msgs7',(select count(*) from public.ptt_msgs where server_id=sid and created_at>now()-interval '7 days' and kind<>'system'),
    'active7',(select count(distinct user_id) from public.ptt_msgs where server_id=sid and created_at>now()-interval '7 days' and kind<>'system' and bot_name is null),
    'daily',coalesce((select jsonb_agg(jsonb_build_object('d',to_char(g.d,'MM-DD'),'n',coalesce(x.n,0)) order by g.d)
        from (select generate_series((now() at time zone 'Asia/Seoul')::date-13,(now() at time zone 'Asia/Seoul')::date,'1 day')::date d) g
        left join (select (created_at at time zone 'Asia/Seoul')::date d, count(*) n from public.ptt_msgs where server_id=sid and created_at>now()-interval '15 days' and kind<>'system' group by 1) x on x.d=g.d),'[]'::jsonb),
    'channels',coalesce((select jsonb_agg(jsonb_build_object('name',t.name,'n',t.n) order by t.n desc) from
        (select c.name,count(*) n from public.ptt_msgs m join public.ptt_channels c on c.id=m.channel_id where m.server_id=sid and m.created_at>now()-interval '7 days' and m.kind<>'system' group by c.name order by n desc limit 5) t),'[]'::jsonb),
    'users',coalesce((select jsonb_agg(jsonb_build_object('u',t.user_id,'n',t.n) order by t.n desc) from
        (select user_id,count(*) n from public.ptt_msgs where server_id=sid and created_at>now()-interval '7 days' and kind<>'system' and bot_name is null group by user_id order by n desc limit 5) t),'[]'::jsonb));
end $$;

-- ───────────── 채널 즐겨찾기 · 내 순서 ─────────────
create table if not exists public.ptt_chan_pref(
  user_id uuid not null,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  fav boolean not null default false,
  pos int,
  primary key(user_id,channel_id)
);
alter table public.ptt_chan_pref enable row level security;
drop policy if exists ptt_pref_sel on public.ptt_chan_pref;
create policy ptt_pref_sel on public.ptt_chan_pref for select to authenticated using (user_id=auth.uid());

create or replace function public.ptt_pref_fav(cid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_view(cid) then raise exception 'perm'; end if;
  insert into public.ptt_chan_pref(user_id,channel_id,fav) values(public.ptt_uid(),cid,coalesce(v,false))
    on conflict(user_id,channel_id) do update set fav=excluded.fav;
end $$;

create or replace function public.ptt_pref_order(cids uuid[]) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); x uuid; i int:=0; begin
  foreach x in array coalesce(cids,'{}') loop
    if public.ptt_can_view(x) then
      insert into public.ptt_chan_pref(user_id,channel_id,pos) values(me,x,i) on conflict(user_id,channel_id) do update set pos=excluded.pos;
    end if;
    i:=i+1; exit when i>=60;
  end loop;
end $$;

-- ───────────── 실시간 · 실행 권한 ─────────────
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = any(array[
    'ptt_set_notice','ptt_set_lock','ptt_set_access','ptt_set_welcome','ptt_set_info','ptt_rules_reset','ptt_agree','ptt_join','ptt_join_public','ptt_invite_info','ptt_join_list','ptt_join_decide',
    'ptt_set_avatar','ptt_template_save','ptt_template_delete','ptt_template_share','ptt_template_use','ptt_purge','ptt_storage','ptt_stats','ptt_pref_fav','ptt_pref_order']) loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = any(array['ptt_msg_f','ptt_do_join','ptt_member_in','ptt_member_out']) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;
