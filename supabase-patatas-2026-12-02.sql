-- Patatas (patatas.frenchfries777.com) 데이터베이스
-- Supabase > SQL Editor 에 통째로 붙여넣고 Run 한 번. 여러 번 실행해도 안전해요.
-- 챗 테이블(ffc_*)은 건드리지 않고, 전부 ptt_ 로 시작해요.

-- ───────────── 테이블 ─────────────
create table if not exists public.ptt_servers(
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  color text not null default '#d9b27c' check (color ~ '^#[0-9a-fA-F]{6}$'),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.ptt_members(
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  nick text check (nick is null or char_length(nick) between 1 and 30),
  muted_until timestamptz,
  joined_at timestamptz not null default now(),
  primary key(server_id,user_id)
);
create index if not exists ptt_members_user on public.ptt_members(user_id);
create table if not exists public.ptt_channels(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  cat text not null default '대화' check (char_length(cat) between 1 and 20),
  topic text check (topic is null or char_length(topic) <= 100),
  write_role text not null default 'all' check (write_role in ('all','admin')),
  slow int not null default 0 check (slow between 0 and 3600),
  pos int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ptt_channels_server on public.ptt_channels(server_id,pos);
create table if not exists public.ptt_msgs(
  id bigint generated always as identity primary key,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  reply_to bigint references public.ptt_msgs(id) on delete set null,
  mentions uuid[] not null default '{}',
  pinned boolean not null default false,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ptt_msgs_ch on public.ptt_msgs(channel_id,id desc);
create index if not exists ptt_msgs_srv on public.ptt_msgs(server_id,id desc);
create table if not exists public.ptt_reacts(
  msg_id bigint not null references public.ptt_msgs(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 8),
  created_at timestamptz not null default now(),
  primary key(msg_id,user_id,emoji)
);
create table if not exists public.ptt_invites(
  code text primary key,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  expires_at timestamptz,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ptt_invites_server on public.ptt_invites(server_id);
create table if not exists public.ptt_bans(
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  by_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key(server_id,user_id)
);
create table if not exists public.ptt_reads(
  user_id uuid not null references auth.users(id) on delete cascade,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  last_id bigint not null default 0,
  primary key(user_id,channel_id)
);

-- ───────────── 확인용 함수 ─────────────
create or replace function public.ptt_role(sid uuid) returns text
language sql stable security definer set search_path=public as
$$ select role from public.ptt_members where server_id=sid and user_id=auth.uid() $$;
create or replace function public.ptt_is_member(sid uuid) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_members where server_id=sid and user_id=auth.uid()) $$;
create or replace function public.ptt_is_admin(sid uuid) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_members where server_id=sid and user_id=auth.uid() and role in ('owner','admin')) $$;
create or replace function public.ptt_uid() returns uuid
language plpgsql stable as
$$ begin if auth.uid() is null then raise exception 'login'; end if; return auth.uid(); end $$;

-- ───────────── 읽기 규칙 (쓰기는 전부 아래 함수로만) ─────────────
alter table public.ptt_servers enable row level security;
alter table public.ptt_members enable row level security;
alter table public.ptt_channels enable row level security;
alter table public.ptt_msgs enable row level security;
alter table public.ptt_reacts enable row level security;
alter table public.ptt_invites enable row level security;
alter table public.ptt_bans enable row level security;
alter table public.ptt_reads enable row level security;

drop policy if exists ptt_servers_sel on public.ptt_servers;
create policy ptt_servers_sel on public.ptt_servers for select to authenticated using (public.ptt_is_member(id));
drop policy if exists ptt_members_sel on public.ptt_members;
create policy ptt_members_sel on public.ptt_members for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_channels_sel on public.ptt_channels;
create policy ptt_channels_sel on public.ptt_channels for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_msgs_sel on public.ptt_msgs;
create policy ptt_msgs_sel on public.ptt_msgs for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_msgs_ins on public.ptt_msgs;
create policy ptt_msgs_ins on public.ptt_msgs for insert to authenticated
  with check (user_id=auth.uid() and public.ptt_is_member(server_id));
drop policy if exists ptt_reacts_sel on public.ptt_reacts;
create policy ptt_reacts_sel on public.ptt_reacts for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_invites_sel on public.ptt_invites;
create policy ptt_invites_sel on public.ptt_invites for select to authenticated using (public.ptt_is_admin(server_id));
drop policy if exists ptt_bans_sel on public.ptt_bans;
create policy ptt_bans_sel on public.ptt_bans for select to authenticated using (public.ptt_is_admin(server_id));
drop policy if exists ptt_reads_sel on public.ptt_reads;
create policy ptt_reads_sel on public.ptt_reads for select to authenticated using (user_id=auth.uid());

-- ───────────── 글 보내기 검사 + 오래된 글 정리 ─────────────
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
  if new.reply_to is not null then
    select * into rt from public.ptt_msgs where id=new.reply_to;
    if rt.id is null or rt.channel_id<>new.channel_id then new.reply_to:=null; end if;
  end if;
  new.pinned:=false; new.edited_at:=null;
  new.mentions:=coalesce((select array_agg(u) from (select distinct u from unnest(new.mentions) u
     where exists(select 1 from public.ptt_members x where x.server_id=new.server_id and x.user_id=u) limit 20) t),'{}');
  return new;
end $$;
drop trigger if exists ptt_msg_before on public.ptt_msgs;
create trigger ptt_msg_before before insert on public.ptt_msgs for each row execute function public.ptt_msg_before();

create or replace function public.ptt_msg_after() returns trigger
language plpgsql security definer set search_path=public as
$$ declare cut bigint; begin
  if new.id % 50 = 0 then  -- 채널당 최근 5000개만 남겨요 (50번에 한 번 정리)
    select id into cut from public.ptt_msgs where channel_id=new.channel_id order by id desc offset 5000 limit 1;
    if cut is not null then delete from public.ptt_msgs where channel_id=new.channel_id and id<=cut and pinned=false; end if;
  end if;
  return new;
end $$;
drop trigger if exists ptt_msg_after on public.ptt_msgs;
create trigger ptt_msg_after after insert on public.ptt_msgs for each row execute function public.ptt_msg_after();

-- ───────────── 서버 ─────────────
create or replace function public.ptt_create_server(sname text, scolor text default '#d9b27c') returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); sid uuid; n text:=left(trim(coalesce(sname,'')),30); cid uuid; begin
  if n='' then raise exception 'name'; end if;
  if (select count(*) from public.ptt_servers where owner_id=me)>=5 then raise exception 'too many servers'; end if;
  if (select count(*) from public.ptt_members where user_id=me)>=20 then raise exception 'too many joined'; end if;
  insert into public.ptt_servers(name,color,owner_id) values(n,case when scolor ~ '^#[0-9a-fA-F]{6}$' then scolor else '#d9b27c' end,me) returning id into sid;
  insert into public.ptt_members(server_id,user_id,role) values(sid,me,'owner');
  insert into public.ptt_channels(server_id,name,cat,pos) values(sid,'일반','대화',0) returning id into cid;
  return sid;
end $$;

create or replace function public.ptt_edit_server(sid uuid, sname text, scolor text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_uid() is null or public.ptt_role(sid)<>'owner' then raise exception 'perm'; end if;
  if char_length(trim(coalesce(sname,''))) not between 1 and 30 then raise exception 'name'; end if;
  update public.ptt_servers set name=trim(sname), color=case when scolor ~ '^#[0-9a-fA-F]{6}$' then scolor else color end where id=sid;
end $$;

create or replace function public.ptt_delete_server(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_uid() is null or public.ptt_role(sid)<>'owner' then raise exception 'perm'; end if;
  delete from public.ptt_servers where id=sid;
end $$;

create or replace function public.ptt_transfer(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if public.ptt_role(sid)<>'owner' or uid=me then raise exception 'perm'; end if;
  if not exists(select 1 from public.ptt_members where server_id=sid and user_id=uid) then raise exception 'perm'; end if;
  update public.ptt_members set role='admin' where server_id=sid and user_id=me;
  update public.ptt_members set role='owner' where server_id=sid and user_id=uid;
  update public.ptt_servers set owner_id=uid where id=sid;
end $$;

create or replace function public.ptt_leave(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_role(sid) is null then return; end if;
  if public.ptt_role(sid)='owner' then raise exception 'owner'; end if;
  delete from public.ptt_members where server_id=sid and user_id=auth.uid();
end $$;

create or replace function public.ptt_set_nick(sid uuid, nname text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_role(sid) is null then raise exception 'perm'; end if;
  update public.ptt_members set nick=nullif(left(trim(coalesce(nname,'')),30),'') where server_id=sid and user_id=auth.uid();
end $$;

-- ───────────── 채널 ─────────────
create or replace function public.ptt_create_channel(sid uuid, cname text, ccat text default '대화') returns uuid
language plpgsql security definer set search_path=public as
$$ declare cid uuid; n text:=left(trim(both '# ' from coalesce(cname,'')),30); k text:=left(trim(coalesce(ccat,'')),20); begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if k='' then k:='대화'; end if;
  if (select count(*) from public.ptt_channels where server_id=sid)>=20 then raise exception 'channels'; end if;
  insert into public.ptt_channels(server_id,name,cat,pos) values(sid,n,k,coalesce((select max(pos)+1 from public.ptt_channels where server_id=sid),0)) returning id into cid;
  return cid;
end $$;

create or replace function public.ptt_edit_channel(cid uuid, cname text, ccat text, ctopic text, cwrite text, cslow int) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text:=left(trim(both '# ' from coalesce(cname,'')),30); k text:=left(trim(coalesce(ccat,'')),20); begin
  select server_id into sid from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  update public.ptt_channels set name=n, cat=case when k='' then cat else k end,
    topic=nullif(left(trim(coalesce(ctopic,'')),100),''),
    write_role=case when cwrite='admin' then 'admin' else 'all' end,
    slow=greatest(0,least(3600,coalesce(cslow,0))) where id=cid;
end $$;

create or replace function public.ptt_delete_channel(cid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; begin
  select server_id into sid from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_channels where server_id=sid)<=1 then raise exception 'last channel'; end if;
  delete from public.ptt_channels where id=cid;
end $$;

create or replace function public.ptt_move_channel(cid uuid, dir int) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; a public.ptt_channels; b public.ptt_channels; begin
  select * into a from public.ptt_channels where id=cid;
  if a.id is null or not public.ptt_is_admin(a.server_id) then raise exception 'perm'; end if;
  if dir<0 then select * into b from public.ptt_channels where server_id=a.server_id and pos<a.pos order by pos desc limit 1;
  else select * into b from public.ptt_channels where server_id=a.server_id and pos>a.pos order by pos asc limit 1; end if;
  if b.id is null then return; end if;
  update public.ptt_channels set pos=b.pos where id=a.id;
  update public.ptt_channels set pos=a.pos where id=b.id;
end $$;

-- ───────────── 초대 · 참여 ─────────────
create or replace function public.ptt_create_invite(sid uuid, days int default null, maxuses int default null) returns text
language plpgsql security definer set search_path=public as
$$ declare c text; begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_invites where server_id=sid and not revoked and (expires_at is null or expires_at>now()))>=10 then raise exception 'invites'; end if;
  c:=substr(replace(gen_random_uuid()::text,'-',''),1,10);
  insert into public.ptt_invites(code,server_id,created_by,expires_at,max_uses)
    values(c,sid,auth.uid(),case when days is null then null else now()+make_interval(days=>least(days,365)) end,case when maxuses is null then null else least(maxuses,10000) end);
  return c;
end $$;

create or replace function public.ptt_revoke_invite(icode text) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; begin
  select server_id into sid from public.ptt_invites where code=icode;
  if sid is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  update public.ptt_invites set revoked=true where code=icode;
end $$;

create or replace function public.ptt_invite_info(icode text) returns json
language plpgsql security definer set search_path=public as
$$ declare i public.ptt_invites; s public.ptt_servers; ok boolean; begin
  perform public.ptt_uid();
  select * into i from public.ptt_invites where code=icode;
  if i.code is null then return json_build_object('valid',false); end if;
  select * into s from public.ptt_servers where id=i.server_id;
  ok:=not i.revoked and (i.expires_at is null or i.expires_at>now()) and (i.max_uses is null or i.uses<i.max_uses);
  return json_build_object('valid',ok,'server_id',s.id,'name',s.name,'color',s.color,
    'members',(select count(*) from public.ptt_members where server_id=s.id),
    'joined',exists(select 1 from public.ptt_members where server_id=s.id and user_id=auth.uid()),
    'banned',exists(select 1 from public.ptt_bans where server_id=s.id and user_id=auth.uid()));
end $$;

create or replace function public.ptt_join(icode text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); i public.ptt_invites; begin
  select * into i from public.ptt_invites where code=icode for update;
  if i.code is null then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_members where server_id=i.server_id and user_id=me) then return i.server_id; end if;
  if i.revoked or (i.expires_at is not null and i.expires_at<=now()) or (i.max_uses is not null and i.uses>=i.max_uses) then raise exception 'invalid'; end if;
  if exists(select 1 from public.ptt_bans where server_id=i.server_id and user_id=me) then raise exception 'banned'; end if;
  if (select count(*) from public.ptt_members where user_id=me)>=20 then raise exception 'too many joined'; end if;
  if (select count(*) from public.ptt_members where server_id=i.server_id)>=500 then raise exception 'full'; end if;
  insert into public.ptt_members(server_id,user_id,role) values(i.server_id,me,'member');
  update public.ptt_invites set uses=uses+1 where code=i.code;
  insert into public.ptt_reads(user_id,channel_id,last_id)
    select me,c.id,coalesce((select max(id) from public.ptt_msgs m where m.channel_id=c.id),0) from public.ptt_channels c where c.server_id=i.server_id
    on conflict do nothing;
  return i.server_id;
end $$;

-- ───────────── 멤버 관리 ─────────────
create or replace function public.ptt_set_role(sid uuid, uid uuid, newrole text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_role(sid)<>'owner' or newrole not in ('admin','member') or uid=auth.uid() then raise exception 'perm'; end if;
  update public.ptt_members set role=newrole where server_id=sid and user_id=uid and role<>'owner';
end $$;

create or replace function public.ptt_can_moderate(sid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path=public as
$$ declare mine text:=public.ptt_role(sid); theirs text; begin
  if mine is null or mine='member' or uid=auth.uid() then return false; end if;
  select role into theirs from public.ptt_members where server_id=sid and user_id=uid;
  if theirs='owner' then return false; end if;
  if theirs='admin' and mine<>'owner' then return false; end if;
  return true;
end $$;

create or replace function public.ptt_kick(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid) then raise exception 'perm'; end if;
  delete from public.ptt_members where server_id=sid and user_id=uid;
end $$;

create or replace function public.ptt_ban(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid) then raise exception 'perm'; end if;
  delete from public.ptt_members where server_id=sid and user_id=uid;
  insert into public.ptt_bans(server_id,user_id,by_id) values(sid,uid,auth.uid()) on conflict do nothing;
end $$;

create or replace function public.ptt_unban(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  delete from public.ptt_bans where server_id=sid and user_id=uid;
end $$;

create or replace function public.ptt_timeout(sid uuid, uid uuid, minutes int) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid) then raise exception 'perm'; end if;
  update public.ptt_members set muted_until=case when coalesce(minutes,0)<=0 then null else now()+make_interval(mins=>least(minutes,40320)) end
    where server_id=sid and user_id=uid;
end $$;

-- ───────────── 글 ─────────────
create or replace function public.ptt_edit_msg(mid bigint, newbody text, newmentions uuid[] default '{}') returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; b text:=trim(coalesce(newbody,'')); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or m.user_id<>public.ptt_uid() or not public.ptt_is_member(m.server_id) then raise exception 'perm'; end if;
  if char_length(b) not between 1 and 2000 then raise exception 'body'; end if;
  update public.ptt_msgs set body=b, edited_at=now(),
    mentions=coalesce((select array_agg(u) from (select distinct u from unnest(newmentions) u
      where exists(select 1 from public.ptt_members x where x.server_id=m.server_id and x.user_id=u) limit 20) t),'{}')
    where id=mid;
end $$;

create or replace function public.ptt_delete_msg(mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null then return; end if;
  if m.user_id<>public.ptt_uid() and not public.ptt_is_admin(m.server_id) then raise exception 'perm'; end if;
  delete from public.ptt_msgs where id=mid;
end $$;

create or replace function public.ptt_pin(mid bigint, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_is_admin(m.server_id) then raise exception 'perm'; end if;
  if v and (select count(*) from public.ptt_msgs where channel_id=m.channel_id and pinned)>=50 then raise exception 'pins'; end if;
  update public.ptt_msgs set pinned=v where id=mid;
end $$;

create or replace function public.ptt_react(mid bigint, emo text) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; me uuid:=public.ptt_uid(); e text:=left(trim(coalesce(emo,'')),8); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_is_member(m.server_id) or e='' then raise exception 'perm'; end if;
  if exists(select 1 from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e) then
    delete from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e;
  else
    if (select count(distinct emoji) from public.ptt_reacts where msg_id=mid)>=20 then raise exception 'reacts'; end if;
    insert into public.ptt_reacts(msg_id,server_id,user_id,emoji) values(mid,m.server_id,me,e);
  end if;
end $$;

-- ───────────── 읽음 · 안 읽은 수 ─────────────
create or replace function public.ptt_mark_read(cid uuid, mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; begin
  select server_id into sid from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_is_member(sid) then return; end if;
  insert into public.ptt_reads(user_id,channel_id,last_id) values(auth.uid(),cid,coalesce(mid,0))
    on conflict(user_id,channel_id) do update set last_id=greatest(public.ptt_reads.last_id,excluded.last_id);
end $$;

create or replace function public.ptt_unread() returns table(server_id uuid, channel_id uuid, unread int, mentions int)
language sql stable security definer set search_path=public as
$$ select c.server_id, c.id,
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and m.user_id<>auth.uid() limit 100) x),
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and auth.uid()=any(m.mentions) limit 100) y)
  from public.ptt_channels c
  join public.ptt_members mb on mb.server_id=c.server_id and mb.user_id=auth.uid()
  left join public.ptt_reads r on r.channel_id=c.id and r.user_id=auth.uid() $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function
  public.ptt_role(uuid), public.ptt_is_member(uuid), public.ptt_is_admin(uuid), public.ptt_uid(),
  public.ptt_msg_before(), public.ptt_msg_after(),
  public.ptt_create_server(text,text), public.ptt_edit_server(uuid,text,text), public.ptt_delete_server(uuid),
  public.ptt_transfer(uuid,uuid), public.ptt_leave(uuid), public.ptt_set_nick(uuid,text),
  public.ptt_create_channel(uuid,text,text), public.ptt_edit_channel(uuid,text,text,text,text,int),
  public.ptt_delete_channel(uuid), public.ptt_move_channel(uuid,int),
  public.ptt_create_invite(uuid,int,int), public.ptt_revoke_invite(text), public.ptt_invite_info(text), public.ptt_join(text),
  public.ptt_set_role(uuid,uuid,text), public.ptt_can_moderate(uuid,uuid), public.ptt_kick(uuid,uuid),
  public.ptt_ban(uuid,uuid), public.ptt_unban(uuid,uuid), public.ptt_timeout(uuid,uuid,int),
  public.ptt_edit_msg(bigint,text,uuid[]), public.ptt_delete_msg(bigint), public.ptt_pin(bigint,boolean),
  public.ptt_react(bigint,text), public.ptt_mark_read(uuid,bigint), public.ptt_unread()
  from public, anon;
grant execute on function
  public.ptt_role(uuid), public.ptt_is_member(uuid), public.ptt_is_admin(uuid),
  public.ptt_create_server(text,text), public.ptt_edit_server(uuid,text,text), public.ptt_delete_server(uuid),
  public.ptt_transfer(uuid,uuid), public.ptt_leave(uuid), public.ptt_set_nick(uuid,text),
  public.ptt_create_channel(uuid,text,text), public.ptt_edit_channel(uuid,text,text,text,text,int),
  public.ptt_delete_channel(uuid), public.ptt_move_channel(uuid,int),
  public.ptt_create_invite(uuid,int,int), public.ptt_revoke_invite(text), public.ptt_invite_info(text), public.ptt_join(text),
  public.ptt_set_role(uuid,uuid,text), public.ptt_kick(uuid,uuid),
  public.ptt_ban(uuid,uuid), public.ptt_unban(uuid,uuid), public.ptt_timeout(uuid,uuid,int),
  public.ptt_edit_msg(bigint,text,uuid[]), public.ptt_delete_msg(bigint), public.ptt_pin(bigint,boolean),
  public.ptt_react(bigint,text), public.ptt_mark_read(uuid,bigint), public.ptt_unread()
  to authenticated;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_msgs','ptt_members','ptt_channels','ptt_reacts','ptt_servers'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
