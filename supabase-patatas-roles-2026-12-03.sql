-- Patatas 3차 (A묶음): 역할·권한 세분화, 비공개 채널, 채널별 권한, 감사 로그
-- 1차(2026-12-02), 2차(media) 파일이 먼저 실행돼 있어야 해요. 여러 번 실행해도 안전해요.

-- ───────────── 테이블 ─────────────
create table if not exists public.ptt_roles(
  id uuid primary key default gen_random_uuid(),
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  color text not null default '#a79b8c' check (color ~ '^#[0-9a-fA-F]{6}$'),
  perms text[] not null default '{}',
  selfassign boolean not null default false,
  pos int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ptt_roles_server on public.ptt_roles(server_id);
create table if not exists public.ptt_member_roles(
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null references public.ptt_roles(id) on delete cascade,
  primary key(user_id,role_id)
);
create index if not exists ptt_member_roles_server on public.ptt_member_roles(server_id,user_id);
create table if not exists public.ptt_chan_acl(
  id bigint generated always as identity primary key,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  kind text not null check (kind in ('role','member')),
  role_id uuid references public.ptt_roles(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  can_send boolean not null default true,
  check ((kind='role' and role_id is not null and user_id is null) or (kind='member' and user_id is not null and role_id is null))
);
create index if not exists ptt_chan_acl_ch on public.ptt_chan_acl(channel_id);
create table if not exists public.ptt_audit(
  id bigint generated always as identity primary key,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  actor uuid references auth.users(id) on delete set null,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists ptt_audit_server on public.ptt_audit(server_id,id desc);

alter table public.ptt_channels add column if not exists private boolean not null default false;
alter table public.ptt_reacts add column if not exists channel_id uuid;
update public.ptt_reacts r set channel_id=m.channel_id from public.ptt_msgs m where m.id=r.msg_id and r.channel_id is null;

alter table public.ptt_roles enable row level security;
alter table public.ptt_member_roles enable row level security;
alter table public.ptt_chan_acl enable row level security;
alter table public.ptt_audit enable row level security;

-- ───────────── 확인용 함수 ─────────────
create or replace function public.ptt_has(sid uuid, perm text) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_members m where m.server_id=sid and m.user_id=auth.uid()
     and (m.role in ('owner','admin') or exists(select 1 from public.ptt_member_roles mr join public.ptt_roles r on r.id=mr.role_id
          where mr.server_id=sid and mr.user_id=m.user_id and perm=any(r.perms)))) $$;

create or replace function public.ptt_can_view(cid uuid) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_channels c
    join public.ptt_members m on m.server_id=c.server_id and m.user_id=auth.uid()
    where c.id=cid and (not c.private or m.role in ('owner','admin') or exists(select 1 from public.ptt_chan_acl a where a.channel_id=c.id and
      ((a.kind='member' and a.user_id=m.user_id) or (a.kind='role' and a.role_id in (select mr.role_id from public.ptt_member_roles mr where mr.server_id=c.server_id and mr.user_id=m.user_id)))))) $$;

create or replace function public.ptt_can_send(cid uuid, uid uuid) returns boolean
language plpgsql stable security definer set search_path=public as
$$ declare c public.ptt_channels; r text; hasrows boolean; allow boolean; begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null then return false; end if;
  select role into r from public.ptt_members where server_id=c.server_id and user_id=uid;
  if r is null then return false; end if;
  if r in ('owner','admin') then return true; end if;
  select count(*)>0, coalesce(bool_or(a.can_send),false) into hasrows, allow from public.ptt_chan_acl a
    where a.channel_id=cid and ((a.kind='member' and a.user_id=uid) or (a.kind='role' and a.role_id in (select mr.role_id from public.ptt_member_roles mr where mr.server_id=c.server_id and mr.user_id=uid)));
  if c.write_role='admin' or c.private then return hasrows and allow; end if;
  return (not hasrows) or allow;
end $$;

create or replace function public.ptt_log(sid uuid, act text, tgt text, det text default null) returns void
language plpgsql security definer set search_path=public as
$$ begin
  insert into public.ptt_audit(server_id,actor,action,target,detail) values(sid,auth.uid(),act,left(tgt,100),left(det,200));
  if random()<0.05 then
    delete from public.ptt_audit where server_id=sid and id < coalesce((select id from public.ptt_audit where server_id=sid order by id desc offset 1000 limit 1),0);
  end if;
end $$;

-- ───────────── 읽기 규칙 교체 ─────────────
drop policy if exists ptt_channels_sel on public.ptt_channels;
create policy ptt_channels_sel on public.ptt_channels for select to authenticated using (public.ptt_can_view(id));
drop policy if exists ptt_msgs_sel on public.ptt_msgs;
create policy ptt_msgs_sel on public.ptt_msgs for select to authenticated using (public.ptt_can_view(channel_id));
drop policy if exists ptt_reacts_sel on public.ptt_reacts;
create policy ptt_reacts_sel on public.ptt_reacts for select to authenticated using (channel_id is null and public.ptt_is_member(server_id) or channel_id is not null and public.ptt_can_view(channel_id));
drop policy if exists ptt_invites_sel on public.ptt_invites;
create policy ptt_invites_sel on public.ptt_invites for select to authenticated using (public.ptt_has(server_id,'invites'));
drop policy if exists ptt_bans_sel on public.ptt_bans;
create policy ptt_bans_sel on public.ptt_bans for select to authenticated using (public.ptt_has(server_id,'bans'));
drop policy if exists ptt_roles_sel on public.ptt_roles;
create policy ptt_roles_sel on public.ptt_roles for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_member_roles_sel on public.ptt_member_roles;
create policy ptt_member_roles_sel on public.ptt_member_roles for select to authenticated using (public.ptt_is_member(server_id));
drop policy if exists ptt_chan_acl_sel on public.ptt_chan_acl;
create policy ptt_chan_acl_sel on public.ptt_chan_acl for select to authenticated using (exists(select 1 from public.ptt_channels c where c.id=channel_id and public.ptt_has(c.server_id,'channels')));
drop policy if exists ptt_chan_acl_me on public.ptt_chan_acl;
create policy ptt_chan_acl_me on public.ptt_chan_acl for select to authenticated using (user_id=auth.uid() or role_id in (select mr.role_id from public.ptt_member_roles mr where mr.user_id=auth.uid()));
drop policy if exists ptt_audit_sel on public.ptt_audit;
create policy ptt_audit_sel on public.ptt_audit for select to authenticated using (public.ptt_has(server_id,'audit'));

-- ───────────── 사진 올리기 규칙 (종류 확장: icon, banner, file) ─────────────
create or replace function public.ptt_obj_sid(oname text) returns uuid
language sql immutable as
$$ select case when oname ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(emoji|sticker|img|icon|banner|file)/[A-Za-z0-9._-]{1,80}$' then split_part(oname,'/',1)::uuid end $$;

create or replace function public.ptt_obj_ok(oname text) returns boolean
language plpgsql stable security definer set search_path=public,storage as
$$ declare sid uuid:=public.ptt_obj_sid(oname); kind text:=split_part(oname,'/',2); used bigint; begin
  if sid is null or auth.uid() is null then return false; end if;
  if kind in ('emoji','sticker') then return public.ptt_has(sid,'emojis'); end if;
  if kind in ('icon','banner') then return public.ptt_is_admin(sid); end if;
  if not public.ptt_is_member(sid) then return false; end if;
  select coalesce(sum((metadata->>'size')::bigint),0) into used from storage.objects where bucket_id='ptt' and name like sid::text||'/%';
  return used < 200*1024*1024;
end $$;

create or replace function public.ptt_obj_admin(oname text) returns boolean
language sql stable security definer set search_path=public as
$$ select public.ptt_obj_sid(oname) is not null and case split_part(oname,'/',2)
     when 'emoji' then public.ptt_has(public.ptt_obj_sid(oname),'emojis') when 'sticker' then public.ptt_has(public.ptt_obj_sid(oname),'emojis')
     when 'img' then public.ptt_has(public.ptt_obj_sid(oname),'messages') when 'file' then public.ptt_has(public.ptt_obj_sid(oname),'messages')
     else public.ptt_is_admin(public.ptt_obj_sid(oname)) end $$;

-- ───────────── 채널 관리 (권한: channels) ─────────────
create or replace function public.ptt_create_channel(sid uuid, cname text, ccat text default '대화') returns uuid
language plpgsql security definer set search_path=public as
$$ declare cid uuid; n text:=left(trim(both '# ' from coalesce(cname,'')),30); k text:=left(trim(coalesce(ccat,'')),20); begin
  if not public.ptt_has(sid,'channels') then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if k='' then k:='대화'; end if;
  if (select count(*) from public.ptt_channels where server_id=sid)>=20 then raise exception 'channels'; end if;
  insert into public.ptt_channels(server_id,name,cat,pos) values(sid,n,k,coalesce((select max(pos)+1 from public.ptt_channels where server_id=sid),0)) returning id into cid;
  perform public.ptt_log(sid,'channel_create',n);
  return cid;
end $$;

create or replace function public.ptt_edit_channel(cid uuid, cname text, ccat text, ctopic text, cwrite text, cslow int) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text:=left(trim(both '# ' from coalesce(cname,'')),30); k text:=left(trim(coalesce(ccat,'')),20); begin
  select server_id into sid from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_has(sid,'channels') then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  update public.ptt_channels set name=n, cat=case when k='' then cat else k end,
    topic=nullif(left(trim(coalesce(ctopic,'')),100),''),
    write_role=case when cwrite='admin' then 'admin' else 'all' end,
    slow=greatest(0,least(3600,coalesce(cslow,0))) where id=cid;
  perform public.ptt_log(sid,'channel_edit',n);
end $$;

create or replace function public.ptt_delete_channel(cid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text; begin
  select server_id,name into sid,n from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_has(sid,'channels') then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_channels where server_id=sid)<=1 then raise exception 'last channel'; end if;
  delete from public.ptt_channels where id=cid;
  perform public.ptt_log(sid,'channel_delete',n);
end $$;

create or replace function public.ptt_move_channel(cid uuid, dir int) returns void
language plpgsql security definer set search_path=public as
$$ declare a public.ptt_channels; b public.ptt_channels; begin
  select * into a from public.ptt_channels where id=cid;
  if a.id is null or not public.ptt_has(a.server_id,'channels') then raise exception 'perm'; end if;
  if dir<0 then select * into b from public.ptt_channels where server_id=a.server_id and pos<a.pos order by pos desc limit 1;
  else select * into b from public.ptt_channels where server_id=a.server_id and pos>a.pos order by pos asc limit 1; end if;
  if b.id is null then return; end if;
  update public.ptt_channels set pos=b.pos where id=a.id;
  update public.ptt_channels set pos=a.pos where id=b.id;
end $$;

create or replace function public.ptt_set_private(cid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text; begin
  select server_id,name into sid,n from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_has(sid,'channels') then raise exception 'perm'; end if;
  update public.ptt_channels set private=coalesce(v,false) where id=cid;
  perform public.ptt_log(sid,case when v then 'channel_private' else 'channel_public' end,n);
end $$;

create or replace function public.ptt_set_acl(cid uuid, akind text, rid uuid, uid uuid, cansend boolean, remove boolean default false) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text; begin
  select server_id,name into sid,n from public.ptt_channels where id=cid;
  if sid is null or not public.ptt_has(sid,'channels') then raise exception 'perm'; end if;
  if akind='role' then
    if not exists(select 1 from public.ptt_roles where id=rid and server_id=sid) then raise exception 'perm'; end if;
    delete from public.ptt_chan_acl where channel_id=cid and kind='role' and role_id=rid;
    if not coalesce(remove,false) then insert into public.ptt_chan_acl(channel_id,kind,role_id,can_send) values(cid,'role',rid,coalesce(cansend,true)); end if;
  elsif akind='member' then
    if not exists(select 1 from public.ptt_members where server_id=sid and user_id=uid) then raise exception 'perm'; end if;
    delete from public.ptt_chan_acl where channel_id=cid and kind='member' and user_id=uid;
    if not coalesce(remove,false) then insert into public.ptt_chan_acl(channel_id,kind,user_id,can_send) values(cid,'member',uid,coalesce(cansend,true)); end if;
  else raise exception 'perm'; end if;
  perform public.ptt_log(sid,'channel_acl',n);
end $$;

-- ───────────── 초대 (권한: invites) ─────────────
create or replace function public.ptt_create_invite(sid uuid, days int default null, maxuses int default null) returns text
language plpgsql security definer set search_path=public as
$$ declare c text; begin
  if not public.ptt_has(sid,'invites') then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_invites where server_id=sid and not revoked and (expires_at is null or expires_at>now()))>=10 then raise exception 'invites'; end if;
  c:=substr(replace(gen_random_uuid()::text,'-',''),1,10);
  insert into public.ptt_invites(code,server_id,created_by,expires_at,max_uses)
    values(c,sid,auth.uid(),case when days is null then null else now()+make_interval(days=>least(days,365)) end,case when maxuses is null then null else least(maxuses,10000) end);
  perform public.ptt_log(sid,'invite_create',c);
  return c;
end $$;

create or replace function public.ptt_revoke_invite(icode text) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; begin
  select server_id into sid from public.ptt_invites where code=icode;
  if sid is null or not public.ptt_has(sid,'invites') then raise exception 'perm'; end if;
  update public.ptt_invites set revoked=true where code=icode;
  perform public.ptt_log(sid,'invite_revoke',icode);
end $$;

-- ───────────── 멤버 관리 ─────────────
drop function if exists public.ptt_can_moderate(uuid,uuid);
create or replace function public.ptt_can_moderate(sid uuid, uid uuid, perm text) returns boolean
language plpgsql stable security definer set search_path=public as
$$ declare mine text:=public.ptt_role(sid); theirs text; begin
  if mine is null or uid=auth.uid() then return false; end if;
  select role into theirs from public.ptt_members where server_id=sid and user_id=uid;
  if theirs is null or theirs='owner' then return false; end if;
  if theirs='admin' and mine<>'owner' then return false; end if;
  if mine in ('owner','admin') then return true; end if;
  return public.ptt_has(sid,perm) and theirs='member';
end $$;

create or replace function public.ptt_kick(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid,'members') then raise exception 'perm'; end if;
  delete from public.ptt_members where server_id=sid and user_id=uid;
  delete from public.ptt_member_roles where server_id=sid and user_id=uid;
  perform public.ptt_log(sid,'kick',uid::text);
end $$;

create or replace function public.ptt_ban(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid,'bans') then raise exception 'perm'; end if;
  delete from public.ptt_members where server_id=sid and user_id=uid;
  delete from public.ptt_member_roles where server_id=sid and user_id=uid;
  insert into public.ptt_bans(server_id,user_id,by_id) values(sid,uid,auth.uid()) on conflict do nothing;
  perform public.ptt_log(sid,'ban',uid::text);
end $$;

create or replace function public.ptt_unban(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_has(sid,'bans') then raise exception 'perm'; end if;
  delete from public.ptt_bans where server_id=sid and user_id=uid;
  perform public.ptt_log(sid,'unban',uid::text);
end $$;

create or replace function public.ptt_timeout(sid uuid, uid uuid, minutes int) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_moderate(sid,uid,'members') then raise exception 'perm'; end if;
  update public.ptt_members set muted_until=case when coalesce(minutes,0)<=0 then null else now()+make_interval(mins=>least(minutes,40320)) end
    where server_id=sid and user_id=uid;
  perform public.ptt_log(sid,case when coalesce(minutes,0)<=0 then 'timeout_off' else 'timeout' end,uid::text,minutes::text);
end $$;

create or replace function public.ptt_set_role(sid uuid, uid uuid, newrole text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_role(sid)<>'owner' or newrole not in ('admin','member') or uid=auth.uid() then raise exception 'perm'; end if;
  update public.ptt_members set role=newrole where server_id=sid and user_id=uid and role<>'owner';
  perform public.ptt_log(sid,'set_'||newrole,uid::text);
end $$;

create or replace function public.ptt_transfer(sid uuid, uid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if public.ptt_role(sid)<>'owner' or uid=me then raise exception 'perm'; end if;
  if not exists(select 1 from public.ptt_members where server_id=sid and user_id=uid) then raise exception 'perm'; end if;
  update public.ptt_members set role='admin' where server_id=sid and user_id=me;
  update public.ptt_members set role='owner' where server_id=sid and user_id=uid;
  update public.ptt_servers set owner_id=uid where id=sid;
  perform public.ptt_log(sid,'transfer',uid::text);
end $$;

create or replace function public.ptt_edit_server(sid uuid, sname text, scolor text) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if public.ptt_uid() is null or public.ptt_role(sid)<>'owner' then raise exception 'perm'; end if;
  if char_length(trim(coalesce(sname,''))) not between 1 and 30 then raise exception 'name'; end if;
  update public.ptt_servers set name=trim(sname), color=case when scolor ~ '^#[0-9a-fA-F]{6}$' then scolor else color end where id=sid;
  perform public.ptt_log(sid,'server_edit',trim(sname));
end $$;

-- ───────────── 역할 (만들기·고치기·지우기·주기) ─────────────
create or replace function public.ptt_create_role(sid uuid, rname text, rcolor text, rperms text[], rself boolean default false) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; n text:=left(trim(coalesce(rname,'')),20); begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if coalesce(rperms,'{}') <@ array['channels','messages','pins','members','bans','invites','emojis','audit','everyone']::text[] is not true then raise exception 'perms'; end if;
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
  if coalesce(rperms,'{}') <@ array['channels','messages','pins','members','bans','invites','emojis','audit','everyone']::text[] is not true then raise exception 'perms'; end if;
  update public.ptt_roles set name=n, color=case when rcolor ~ '^#[0-9a-fA-F]{6}$' then rcolor else color end, perms=coalesce(rperms,'{}'), selfassign=coalesce(rself,false) where id=rid;
  perform public.ptt_log(sid,'role_edit',n);
end $$;

create or replace function public.ptt_delete_role(rid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare sid uuid; n text; begin
  select server_id,name into sid,n from public.ptt_roles where id=rid;
  if sid is null or not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  delete from public.ptt_roles where id=rid;
  perform public.ptt_log(sid,'role_delete',n);
end $$;

create or replace function public.ptt_assign_role(sid uuid, uid uuid, rid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare r public.ptt_roles; me uuid:=public.ptt_uid(); begin
  select * into r from public.ptt_roles where id=rid and server_id=sid;
  if r.id is null or not exists(select 1 from public.ptt_members where server_id=sid and user_id=uid) then raise exception 'perm'; end if;
  if not public.ptt_is_admin(sid) and not (uid=me and r.selfassign) then raise exception 'perm'; end if;
  if v then
    if (select count(*) from public.ptt_member_roles where server_id=sid and user_id=uid)>=5 then raise exception 'roles'; end if;
    insert into public.ptt_member_roles(server_id,user_id,role_id) values(sid,uid,rid) on conflict do nothing;
  else
    delete from public.ptt_member_roles where server_id=sid and user_id=uid and role_id=rid;
  end if;
  if uid<>me then perform public.ptt_log(sid,case when v then 'role_give' else 'role_take' end,uid::text,r.name); end if;
end $$;

-- ───────────── 글 · 반응 · 고정 · 이모티콘 ─────────────
create or replace function public.ptt_msg_before() returns trigger
language plpgsql security definer set search_path=public as
$$ declare ch public.ptt_channels; mb public.ptt_members; rt public.ptt_msgs; begin
  select * into ch from public.ptt_channels where id=new.channel_id;
  if ch.id is null or ch.server_id<>new.server_id then raise exception 'channel'; end if;
  select * into mb from public.ptt_members where server_id=new.server_id and user_id=new.user_id;
  if mb.user_id is null then raise exception 'perm'; end if;
  if mb.role='member' then
    if mb.muted_until is not null and mb.muted_until>now() then raise exception 'muted'; end if;
    if ch.slow>0 and exists(select 1 from public.ptt_msgs where channel_id=ch.id and user_id=new.user_id and created_at>now()-make_interval(secs=>ch.slow)) then raise exception 'slow'; end if;
  end if;
  if not public.ptt_can_send(new.channel_id,new.user_id) then raise exception 'readonly'; end if;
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

create or replace function public.ptt_delete_msg(mid bigint) returns text
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null then return null; end if;
  if m.user_id<>public.ptt_uid() then
    if not public.ptt_has(m.server_id,'messages') then raise exception 'perm'; end if;
    perform public.ptt_log(m.server_id,'msg_delete',m.user_id::text,left(m.body,80));
  end if;
  delete from public.ptt_msgs where id=mid;
  return case when m.kind='text' then m.image_path end;
end $$;

create or replace function public.ptt_pin(mid bigint, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_has(m.server_id,'pins') then raise exception 'perm'; end if;
  if v and (select count(*) from public.ptt_msgs where channel_id=m.channel_id and pinned)>=50 then raise exception 'pins'; end if;
  update public.ptt_msgs set pinned=v where id=mid;
  perform public.ptt_log(m.server_id,case when v then 'pin' else 'unpin' end,m.user_id::text,left(m.body,80));
end $$;

create or replace function public.ptt_react(mid bigint, emo text) returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; me uuid:=public.ptt_uid(); e text:=left(trim(coalesce(emo,'')),24); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_can_view(m.channel_id) or e='' then raise exception 'perm'; end if;
  if e ~ '^:[A-Za-z0-9_]{2,20}:$' then
    if not exists(select 1 from public.ptt_emojis where server_id=m.server_id and name=substr(e,2,char_length(e)-2)) then raise exception 'perm'; end if;
  elsif char_length(e)>8 then raise exception 'perm'; end if;
  if exists(select 1 from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e) then
    delete from public.ptt_reacts where msg_id=mid and user_id=me and emoji=e;
  else
    if (select count(distinct emoji) from public.ptt_reacts where msg_id=mid)>=20 then raise exception 'reacts'; end if;
    insert into public.ptt_reacts(msg_id,server_id,channel_id,user_id,emoji) values(mid,m.server_id,m.channel_id,me,e);
  end if;
end $$;

create or replace function public.ptt_add_emoji(sid uuid, ename text, epath text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; begin
  if not public.ptt_has(sid,'emojis') then raise exception 'perm'; end if;
  if epath not like sid::text||'/emoji/%' or public.ptt_obj_sid(epath) is null then raise exception 'path'; end if;
  if (select count(*) from public.ptt_emojis where server_id=sid)>=50 then raise exception 'emojis'; end if;
  if exists(select 1 from public.ptt_emojis where server_id=sid and lower(name)=lower(ename)) then raise exception 'dup'; end if;
  insert into public.ptt_emojis(server_id,name,path,created_by) values(sid,ename,epath,auth.uid()) returning ptt_emojis.id into id;
  perform public.ptt_log(sid,'emoji_add',ename);
  return id;
end $$;

create or replace function public.ptt_del_emoji(eid uuid) returns text
language plpgsql security definer set search_path=public as
$$ declare e public.ptt_emojis; begin
  select * into e from public.ptt_emojis where id=eid;
  if e.id is null or not public.ptt_has(e.server_id,'emojis') then raise exception 'perm'; end if;
  delete from public.ptt_emojis where id=eid;
  perform public.ptt_log(e.server_id,'emoji_del',e.name);
  return e.path;
end $$;

create or replace function public.ptt_add_sticker(sid uuid, sname text, spath text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare id uuid; n text:=left(trim(coalesce(sname,'')),20); begin
  if not public.ptt_has(sid,'emojis') then raise exception 'perm'; end if;
  if n='' then raise exception 'name'; end if;
  if spath not like sid::text||'/sticker/%' or public.ptt_obj_sid(spath) is null then raise exception 'path'; end if;
  if (select count(*) from public.ptt_stickers where server_id=sid)>=20 then raise exception 'stickers'; end if;
  insert into public.ptt_stickers(server_id,name,path,created_by) values(sid,n,spath,auth.uid()) returning ptt_stickers.id into id;
  perform public.ptt_log(sid,'sticker_add',n);
  return id;
end $$;

create or replace function public.ptt_del_sticker(stid uuid) returns text
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_stickers; begin
  select * into s from public.ptt_stickers where id=stid;
  if s.id is null or not public.ptt_has(s.server_id,'emojis') then raise exception 'perm'; end if;
  delete from public.ptt_stickers where id=stid;
  perform public.ptt_log(s.server_id,'sticker_del',s.name);
  return s.path;
end $$;

-- ───────────── 읽음 · 안 읽은 수 (볼 수 있는 채널만) ─────────────
create or replace function public.ptt_mark_read(cid uuid, mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_view(cid) then return; end if;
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
  left join public.ptt_reads r on r.channel_id=c.id and r.user_id=auth.uid()
  where public.ptt_can_view(c.id) $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function
  public.ptt_has(uuid,text), public.ptt_can_view(uuid), public.ptt_can_send(uuid,uuid), public.ptt_log(uuid,text,text,text),
  public.ptt_obj_sid(text), public.ptt_obj_ok(text), public.ptt_obj_admin(text),
  public.ptt_create_channel(uuid,text,text), public.ptt_edit_channel(uuid,text,text,text,text,int), public.ptt_delete_channel(uuid), public.ptt_move_channel(uuid,int),
  public.ptt_set_private(uuid,boolean), public.ptt_set_acl(uuid,text,uuid,uuid,boolean,boolean),
  public.ptt_create_invite(uuid,int,int), public.ptt_revoke_invite(text),
  public.ptt_can_moderate(uuid,uuid,text), public.ptt_kick(uuid,uuid), public.ptt_ban(uuid,uuid), public.ptt_unban(uuid,uuid), public.ptt_timeout(uuid,uuid,int),
  public.ptt_set_role(uuid,uuid,text), public.ptt_transfer(uuid,uuid), public.ptt_edit_server(uuid,text,text),
  public.ptt_create_role(uuid,text,text,text[],boolean), public.ptt_edit_role(uuid,text,text,text[],boolean), public.ptt_delete_role(uuid), public.ptt_assign_role(uuid,uuid,uuid,boolean),
  public.ptt_msg_before(), public.ptt_delete_msg(bigint), public.ptt_pin(bigint,boolean), public.ptt_react(bigint,text),
  public.ptt_add_emoji(uuid,text,text), public.ptt_del_emoji(uuid), public.ptt_add_sticker(uuid,text,text), public.ptt_del_sticker(uuid),
  public.ptt_mark_read(uuid,bigint), public.ptt_unread()
  from public, anon;
grant execute on function
  public.ptt_has(uuid,text), public.ptt_can_view(uuid), public.ptt_can_send(uuid,uuid), public.ptt_obj_sid(text), public.ptt_obj_ok(text), public.ptt_obj_admin(text),
  public.ptt_create_channel(uuid,text,text), public.ptt_edit_channel(uuid,text,text,text,text,int), public.ptt_delete_channel(uuid), public.ptt_move_channel(uuid,int),
  public.ptt_set_private(uuid,boolean), public.ptt_set_acl(uuid,text,uuid,uuid,boolean,boolean),
  public.ptt_create_invite(uuid,int,int), public.ptt_revoke_invite(text),
  public.ptt_kick(uuid,uuid), public.ptt_ban(uuid,uuid), public.ptt_unban(uuid,uuid), public.ptt_timeout(uuid,uuid,int),
  public.ptt_set_role(uuid,uuid,text), public.ptt_transfer(uuid,uuid), public.ptt_edit_server(uuid,text,text),
  public.ptt_create_role(uuid,text,text,text[],boolean), public.ptt_edit_role(uuid,text,text,text[],boolean), public.ptt_delete_role(uuid), public.ptt_assign_role(uuid,uuid,uuid,boolean),
  public.ptt_delete_msg(bigint), public.ptt_pin(bigint,boolean), public.ptt_react(bigint,text),
  public.ptt_add_emoji(uuid,text,text), public.ptt_del_emoji(uuid), public.ptt_add_sticker(uuid,text,text), public.ptt_del_sticker(uuid),
  public.ptt_mark_read(uuid,bigint), public.ptt_unread()
  to authenticated;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_roles','ptt_member_roles','ptt_chan_acl'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
