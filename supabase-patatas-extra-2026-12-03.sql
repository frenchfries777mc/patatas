-- Patatas 5차 (C묶음): 파일 여러 개 첨부, 투표, 이벤트, 웹훅
-- 1~4차 파일(2026-12-02, media, roles, social)이 먼저 실행돼 있어야 해요. 여러 번 실행해도 안전해요.

-- ───────────── 저장 칸: 파일 형식 넓히기 (HTML·SVG·스크립트는 계속 막아요) ─────────────
update storage.buckets set file_size_limit=8388608,
  allowed_mime_types=array['image/webp','image/png','image/jpeg','image/gif','application/pdf','text/plain','application/zip','audio/mpeg','audio/ogg','audio/wav','audio/x-wav','video/mp4','video/webm','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
  where id='ptt';

-- ───────────── 웹훅 표 (글이 참조하므로 먼저) ─────────────
create table if not exists public.ptt_webhooks(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  token_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ptt_webhooks_server on public.ptt_webhooks(server_id);
alter table public.ptt_webhooks enable row level security;
drop policy if exists ptt_webhooks_sel on public.ptt_webhooks;
create policy ptt_webhooks_sel on public.ptt_webhooks for select to authenticated using (public.ptt_has(server_id,'channels'));

-- ───────────── 글 열 추가 ─────────────
alter table public.ptt_msgs add column if not exists files jsonb not null default '[]';
alter table public.ptt_msgs add column if not exists bot_name text;
alter table public.ptt_msgs add column if not exists webhook_id uuid references public.ptt_webhooks(id) on delete set null;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='ptt_msgs_files_check') then
    alter table public.ptt_msgs add constraint ptt_msgs_files_check check (jsonb_typeof(files)='array' and jsonb_array_length(files)<=5);
  end if;
end $$;
alter table public.ptt_msgs add column if not exists has_att boolean generated always as (image_path is not null or jsonb_array_length(files)>0) stored;
alter table public.ptt_msgs drop constraint if exists ptt_msgs_kind_check;
alter table public.ptt_msgs add constraint ptt_msgs_kind_check check (kind in ('text','sticker','poll'));
alter table public.ptt_msgs drop constraint if exists ptt_msgs_body_check;
alter table public.ptt_msgs add constraint ptt_msgs_body_check check (char_length(body)<=2000 and (char_length(body)>=1 or image_path is not null or jsonb_array_length(files)>0));

-- 글 넣기 직전 검사 (전달 표시 · 규칙 동의 · 파일 · 웹훅 표시)
create or replace function public.ptt_msg_b() returns trigger
language plpgsql security definer set search_path=public as
$$ declare f jsonb; begin
  if coalesce(current_setting('ptt.fwd',true),'')<>'1' then new.fwd_name:=null; else new.fwd_name:=left(new.fwd_name,40); end if;
  if coalesce(current_setting('ptt.bot',true),'')<>'1' then new.bot_name:=null; new.webhook_id:=null; else new.bot_name:=left(new.bot_name,32); end if;
  if exists(select 1 from public.ptt_servers s join public.ptt_members m on m.server_id=s.id and m.user_id=new.user_id
            where s.id=new.server_id and s.require_rules and m.role='member' and m.agreed_at is null) then raise exception 'rules'; end if;
  if new.kind<>'text' or new.webhook_id is not null then new.files:='[]'; end if;
  for f in select * from jsonb_array_elements(new.files) loop
    if jsonb_typeof(f)<>'object' or jsonb_typeof(f->'p')<>'string' or (f->>'p') not like new.server_id::text||'/file/%' or public.ptt_obj_sid(f->>'p') is null
       or jsonb_typeof(f->'n')<>'string' or char_length(f->>'n')>100 or jsonb_typeof(f->'s')<>'number' or jsonb_typeof(f->'t')<>'string' or char_length(f->>'t')>80 then raise exception 'path'; end if;
  end loop;
  return new;
end $$;

create or replace function public.ptt_edit_msg(mid bigint, newbody text, newmentions uuid[] default '{}') returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; b text:=trim(coalesce(newbody,'')); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or m.user_id<>public.ptt_uid() or not public.ptt_is_member(m.server_id) or m.kind<>'text' then raise exception 'perm'; end if;
  if char_length(b)>2000 or (char_length(b)<1 and m.image_path is null and jsonb_array_length(m.files)=0) then raise exception 'body'; end if;
  update public.ptt_msgs set body=b, edited_at=now(),
    mentions=coalesce((select array_agg(u) from (select distinct u from unnest(newmentions) u
      where exists(select 1 from public.ptt_members x where x.server_id=m.server_id and x.user_id=u) limit 20) t),'{}')
    where id=mid;
end $$;

-- ───────────── 투표 ─────────────
create table if not exists public.ptt_polls(
  id uuid primary key default gen_random_uuid(),
  msg_id bigint not null unique references public.ptt_msgs(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  question text not null check (char_length(question) between 1 and 200),
  opts text[] not null check (array_length(opts,1) between 2 and 10),
  multi boolean not null default false,
  ends_at timestamptz,
  closed boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.ptt_poll_votes(
  poll_id uuid not null references public.ptt_polls(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  opt int not null check (opt between 0 and 9),
  primary key(poll_id,user_id,opt)
);
alter table public.ptt_polls enable row level security;
alter table public.ptt_poll_votes enable row level security;
drop policy if exists ptt_polls_sel on public.ptt_polls;
create policy ptt_polls_sel on public.ptt_polls for select to authenticated using (public.ptt_can_view(channel_id));
drop policy if exists ptt_poll_votes_sel on public.ptt_poll_votes;
create policy ptt_poll_votes_sel on public.ptt_poll_votes for select to authenticated using (public.ptt_can_view(channel_id));

create or replace function public.ptt_create_poll(cid uuid, q text, opts text[], multi boolean default false, hours int default null) returns bigint
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; me uuid:=public.ptt_uid(); qq text:=left(trim(coalesce(q,'')),200); o text[]; mid bigint; begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or not public.ptt_can_view(cid) then raise exception 'perm'; end if;
  select array_agg(left(trim(x),60)) into o from unnest(coalesce(opts,'{}')) x where char_length(trim(x))>0;
  if qq='' or o is null or array_length(o,1)<2 or array_length(o,1)>10 then raise exception 'poll'; end if;
  insert into public.ptt_msgs(channel_id,server_id,user_id,body,kind,mentions) values(cid,c.server_id,me,qq,'poll','{}') returning id into mid;
  insert into public.ptt_polls(msg_id,server_id,channel_id,question,opts,multi,ends_at,created_by)
    values(mid,c.server_id,cid,qq,o,coalesce(multi,false),case when coalesce(hours,0)>0 then now()+make_interval(hours=>least(hours,720)) end,me);
  return mid;
end $$;

create or replace function public.ptt_vote(pid uuid, oidx int, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare p public.ptt_polls; me uuid:=public.ptt_uid(); begin
  select * into p from public.ptt_polls where id=pid;
  if p.id is null or not public.ptt_can_view(p.channel_id) then raise exception 'perm'; end if;
  if p.closed or (p.ends_at is not null and p.ends_at<=now()) then raise exception 'closed'; end if;
  if oidx<0 or oidx>=array_length(p.opts,1) then raise exception 'perm'; end if;
  if v then
    if not p.multi then delete from public.ptt_poll_votes where poll_id=pid and user_id=me and opt<>oidx; end if;
    insert into public.ptt_poll_votes(poll_id,server_id,channel_id,user_id,opt) values(pid,p.server_id,p.channel_id,me,oidx) on conflict do nothing;
  else
    delete from public.ptt_poll_votes where poll_id=pid and user_id=me and opt=oidx;
  end if;
end $$;

create or replace function public.ptt_close_poll(pid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare p public.ptt_polls; begin
  select * into p from public.ptt_polls where id=pid;
  if p.id is null or (p.created_by is distinct from public.ptt_uid() and not public.ptt_has(p.server_id,'messages')) then raise exception 'perm'; end if;
  update public.ptt_polls set closed=true where id=pid;
end $$;

-- ───────────── 이벤트 ─────────────
create table if not exists public.ptt_events(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  descr text not null default '' check (char_length(descr)<=300),
  place text not null default '' check (char_length(place)<=60),
  starts_at timestamptz not null,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ptt_events_server on public.ptt_events(server_id,starts_at);
create table if not exists public.ptt_event_rsvp(
  event_id uuid not null references public.ptt_events(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('yes','maybe')),
  primary key(event_id,user_id)
);
alter table public.ptt_events enable row level security;
alter table public.ptt_event_rsvp enable row level security;
drop policy if exists ptt_events_sel on public.ptt_events;
create policy ptt_events_sel on public.ptt_events for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_event_rsvp_sel on public.ptt_event_rsvp;
create policy ptt_event_rsvp_sel on public.ptt_event_rsvp for select to authenticated using (public.ptt_is_member(server_id));

create or replace function public.ptt_create_event(sid uuid, etitle text, edescr text, eplace text, estart timestamptz, eend timestamptz default null) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; t text:=left(trim(coalesce(etitle,'')),60); begin
  if not public.ptt_has(sid,'events') then raise exception 'perm'; end if;
  if t='' or estart is null or estart<now()-interval '1 hour' or (eend is not null and eend<estart) then raise exception 'event'; end if;
  delete from public.ptt_events where server_id=sid and coalesce(ends_at,starts_at)<now()-interval '30 days';
  if (select count(*) from public.ptt_events where server_id=sid and coalesce(ends_at,starts_at)>=now())>=50 then raise exception 'events'; end if;
  insert into public.ptt_events(server_id,title,descr,place,starts_at,ends_at,created_by)
    values(sid,t,left(trim(coalesce(edescr,'')),300),left(trim(coalesce(eplace,'')),60),estart,eend,auth.uid()) returning ptt_events.id into id;
  perform public.ptt_log(sid,'event_create',t);
  return id;
end $$;

create or replace function public.ptt_delete_event(eid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare e public.ptt_events; begin
  select * into e from public.ptt_events where id=eid;
  if e.id is null or (e.created_by is distinct from public.ptt_uid() and not public.ptt_has(e.server_id,'events')) then raise exception 'perm'; end if;
  delete from public.ptt_events where id=eid;
  perform public.ptt_log(e.server_id,'event_delete',e.title);
end $$;

create or replace function public.ptt_rsvp(eid uuid, st text) returns void
language plpgsql security definer set search_path=public as
$$ declare e public.ptt_events; me uuid:=public.ptt_uid(); begin
  select * into e from public.ptt_events where id=eid;
  if e.id is null or not public.ptt_is_member(e.server_id) then raise exception 'perm'; end if;
  if coalesce(st,'') in ('yes','maybe') then
    insert into public.ptt_event_rsvp(event_id,server_id,user_id,status) values(eid,e.server_id,me,st) on conflict(event_id,user_id) do update set status=excluded.status;
  else delete from public.ptt_event_rsvp where event_id=eid and user_id=me; end if;
end $$;

-- 역할 권한에 events 추가

-- ───────────── 역할 (만들기·고치기·지우기·주기) ─────────────
create or replace function public.ptt_create_role(sid uuid, rname text, rcolor text, rperms text[], rself boolean default false) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; n text:=left(trim(coalesce(rname,'')),20); begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if coalesce(rperms,'{}') <@ array['channels','messages','pins','members','bans','invites','emojis','audit','everyone','events']::text[] is not true then raise exception 'perms'; end if;
  if (select count(*) from public.ptt_roles where server_id=sid)>=15 then raise exception 'roles'; end if;
  insert into public.ptt_roles(server_id,name,color,perms,selfassign,pos) values(sid,n,case when rcolor ~ '^#[0-9a-fA-F]{6}$' then rcolor else '#a79b8c' end,coalesce(rperms,'{}'),coalesce(rself,false),
     coalesce((select max(pos)+1 from public.ptt_roles where server_id=sid),0)) returning ptt_roles.id into id;
  perform public.ptt_log(sid,'role_create',n);
  return id;
end $$;

create or replace function public.ptt_edit_role(rid uuid, rname text, rcolor text, rperms text[], rself boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text:=left(trim(coalesce(rname,'')),20); begin
  select server_id into sid from public.ptt_roles where id=rid;
  if sid is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if coalesce(rperms,'{}') <@ array['channels','messages','pins','members','bans','invites','emojis','audit','everyone','events']::text[] is not true then raise exception 'perms'; end if;
  update public.ptt_roles set name=n, color=case when rcolor ~ '^#[0-9a-fA-F]{6}$' then rcolor else color end, perms=coalesce(rperms,'{}'), selfassign=coalesce(rself,false) where id=rid;
  perform public.ptt_log(sid,'role_edit',n);
end $$;


-- ───────────── 웹훅 ─────────────
create or replace function public.ptt_create_webhook(cid uuid, wname text) returns text
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; tok text:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''); n text:=left(trim(coalesce(wname,'')),32); begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or not public.ptt_has(c.server_id,'channels') then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if (select count(*) from public.ptt_webhooks where server_id=c.server_id)>=10 then raise exception 'hooks'; end if;
  insert into public.ptt_webhooks(server_id,channel_id,name,token_hash,created_by) values(c.server_id,cid,n,encode(sha256(convert_to(tok,'UTF8')),'hex'),auth.uid());
  perform public.ptt_log(c.server_id,'webhook_create',n);
  return tok;
end $$;

create or replace function public.ptt_delete_webhook(wid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare w public.ptt_webhooks; begin
  select * into w from public.ptt_webhooks where id=wid;
  if w.id is null or not public.ptt_has(w.server_id,'channels') then raise exception 'perm'; end if;
  delete from public.ptt_webhooks where id=wid;
  perform public.ptt_log(w.server_id,'webhook_delete',w.name);
end $$;

-- 밖에서 부르는 주소 (로그인 없이, 토큰으로만 확인). 분당 20개까지
create or replace function public.ptt_webhook_post(tok text, txt text, uname text default null) returns void
language plpgsql security definer set search_path=public as
$$ declare w public.ptt_webhooks; t text:=left(trim(coalesce(txt,'')),2000); n text; begin
  select * into w from public.ptt_webhooks where token_hash=encode(sha256(convert_to(coalesce(tok,''),'UTF8')),'hex');
  if w.id is null then raise exception 'invalid'; end if;
  if t='' then raise exception 'body'; end if;
  if (select count(*) from public.ptt_msgs where webhook_id=w.id and created_at>now()-interval '1 minute')>=20 then raise exception 'slow'; end if;
  n:=coalesce(nullif(left(trim(coalesce(uname,'')),32),''),w.name);
  perform set_config('ptt.bot','1',true);
  insert into public.ptt_msgs(channel_id,server_id,user_id,body,bot_name,webhook_id,mentions) values(w.channel_id,w.server_id,w.created_by,t,n,w.id,'{}');
  perform set_config('ptt.bot','',true);
end $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function public.ptt_msg_b(), public.ptt_edit_msg(bigint,text,uuid[]),
  public.ptt_create_poll(uuid,text,text[],boolean,int), public.ptt_vote(uuid,int,boolean), public.ptt_close_poll(uuid),
  public.ptt_create_event(uuid,text,text,text,timestamptz,timestamptz), public.ptt_delete_event(uuid), public.ptt_rsvp(uuid,text),
  public.ptt_create_role(uuid,text,text,text[],boolean), public.ptt_edit_role(uuid,text,text,text[],boolean),
  public.ptt_create_webhook(uuid,text), public.ptt_delete_webhook(uuid), public.ptt_webhook_post(text,text,text) from public, anon;
grant execute on function public.ptt_edit_msg(bigint,text,uuid[]),
  public.ptt_create_poll(uuid,text,text[],boolean,int), public.ptt_vote(uuid,int,boolean), public.ptt_close_poll(uuid),
  public.ptt_create_event(uuid,text,text,text,timestamptz,timestamptz), public.ptt_delete_event(uuid), public.ptt_rsvp(uuid,text),
  public.ptt_create_role(uuid,text,text,text[],boolean), public.ptt_edit_role(uuid,text,text,text[],boolean),
  public.ptt_create_webhook(uuid,text), public.ptt_delete_webhook(uuid) to authenticated;
grant execute on function public.ptt_webhook_post(text,text,text) to anon, authenticated;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_polls','ptt_poll_votes','ptt_events','ptt_event_rsvp'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
