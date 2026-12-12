-- Patatas G묶음: 푸시 알림(앱을 닫아도 알림), 초대 링크 미리보기, 내 데이터 내려받기, Patatas 탈퇴
-- 앞의 SQL 7개, E묶음, F묶음 다음에 Supabase SQL Editor에서 한 번 실행해요. 여러 번 실행해도 괜찮아요.
-- 푸시는 Edge Function "ptt-push" 도 올려야 해요 (파일: ptt-push.ts).

-- ───────────── 푸시 알림 ─────────────
do $$ begin create extension if not exists pg_net with schema extensions; exception when others then raise notice 'pg_net 을 켤 수 없어요: %', sqlerrm; end $$;

create table if not exists public.ptt_push_subs(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ua text,
  created_at timestamptz not null default now()
);
create index if not exists ptt_push_subs_user on public.ptt_push_subs(user_id);
alter table public.ptt_push_subs enable row level security;
revoke all on public.ptt_push_subs from anon, authenticated;

create table if not exists public.ptt_push_cfg(name text primary key, val text not null);
alter table public.ptt_push_cfg enable row level security;
revoke all on public.ptt_push_cfg from anon, authenticated;
insert into public.ptt_push_cfg(name,val) values
  ('push_key', encode(extensions.gen_random_bytes(24),'hex')),
  ('vapid_subject','mailto:noreply@frenchfries777.com')
on conflict (name) do nothing;

create or replace function public.ptt_push_sub(ep text, p256 text, au text, agent text default null) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if ep is null or ep !~ '^https://' or char_length(ep)>1000 or coalesce(p256,'')='' or coalesce(au,'')='' then raise exception 'push'; end if;
  if (select count(*) from public.ptt_push_subs where user_id=me and endpoint<>ep)>=10 then raise exception 'push'; end if;
  insert into public.ptt_push_subs(user_id,endpoint,p256dh,auth,ua) values(me,ep,p256,au,left(agent,200))
    on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,ua=excluded.ua;
end $$;

create or replace function public.ptt_push_unsub(ep text) returns void
language plpgsql security definer set search_path=public as
$$ begin delete from public.ptt_push_subs where endpoint=ep and user_id=public.ptt_uid(); end $$;

-- 누구에게 보낼지 계산해요 (Edge Function 과 트리거만 불러요).
-- 채널 글: 나를 멘션했거나 @everyone/내 역할 멘션, 내 글에 답장한 경우만. 쪽지(DM): 모든 새 쪽지. 차단·끈 알림·볼 수 없는 채널은 빼요.
create or replace function public.ptt_push_job(k text, mid bigint) returns table(sub_id bigint, endpoint text, p256dh text, auth text, payload jsonb)
language plpgsql stable security definer set search_path=public as
$$ declare m public.ptt_msgs; d public.ptt_dm_msgs; c public.ptt_channels; sv public.ptt_servers; who text; body text; begin
  if k='m' then
    select * into m from public.ptt_msgs where id=mid;
    if m.id is null or m.kind='system' or m.bot_name is not null and m.user_id is null then return; end if;
    select * into c from public.ptt_channels where id=m.channel_id;
    select * into sv from public.ptt_servers where id=m.server_id;
    select coalesce(nullif(p.display_name,''),p.username,'누군가') into who from public.profiles p where p.id=m.user_id;
    body:=case m.kind when 'sticker' then '스티커를 보냈어요' when 'poll' then '📊 '||left(m.body,100) else coalesce(nullif(left(m.body,120),''),'📎 파일') end;
    return query
      select s.id,s.endpoint,s.p256dh,s.auth,
        jsonb_build_object('t',sv.name||' · # '||c.name,'b',coalesce(m.bot_name,who,'누군가')||': '||body,'tag',c.id::text,'url','/?go='||m.server_id||'~'||m.channel_id||'~'||m.id)
      from public.ptt_members mb
      join public.ptt_push_subs s on s.user_id=mb.user_id
      where mb.server_id=m.server_id and mb.user_id is distinct from m.user_id
        and (mb.user_id=any(m.mentions) or m.mention_all is not null
             or exists(select 1 from public.ptt_member_roles mr where mr.server_id=m.server_id and mr.user_id=mb.user_id and mr.role_id=any(m.mention_roles))
             or (m.reply_to is not null and exists(select 1 from public.ptt_msgs r where r.id=m.reply_to and r.user_id=mb.user_id)))
        and (not c.private or mb.role in ('owner','admin') or exists(select 1 from public.ptt_chan_acl a where a.channel_id=c.id and
              ((a.kind='member' and a.user_id=mb.user_id) or (a.kind='role' and a.role_id in (select mr.role_id from public.ptt_member_roles mr where mr.server_id=c.server_id and mr.user_id=mb.user_id)))))
        and not exists(select 1 from public.ptt_blocks b where b.user_id=mb.user_id and b.blocked_id=m.user_id)
        and not exists(select 1 from public.ptt_mutes x where x.user_id=mb.user_id and x.ref in (c.id,sv.id) and (x.until is null or x.until>now()));
  elsif k='d' then
    select * into d from public.ptt_dm_msgs where id=mid;
    if d.id is null then return; end if;
    select coalesce(nullif(p.display_name,''),p.username,'누군가') into who from public.profiles p where p.id=d.user_id;
    return query
      select s.id,s.endpoint,s.p256dh,s.auth,
        jsonb_build_object('t','쪽지 · '||coalesce(who,'누군가'),'b',coalesce(nullif(left(d.body,120),''),'새 쪽지'),'tag','dm'||d.dm_id::text,'url','/')
      from public.ptt_dm_members dm
      join public.ptt_push_subs s on s.user_id=dm.user_id
      where dm.dm_id=d.dm_id and dm.user_id<>d.user_id
        and not exists(select 1 from public.ptt_blocks b where b.user_id=dm.user_id and b.blocked_id=d.user_id);
  end if;
end $$;

create or replace function public.ptt_push_notify() returns trigger
language plpgsql security definer set search_path=public,extensions as
$$ declare pk text; k text:=tg_argv[0]; begin
  if k='m' and new.kind='system' then return new; end if;
  if not exists(select 1 from public.ptt_push_job(k,new.id)) then return new; end if;
  select val into pk from public.ptt_push_cfg where name='push_key';
  perform net.http_post(url:='https://kebsbuvuutilitwlvxzv.supabase.co/functions/v1/ptt-push',
    headers:=jsonb_build_object('Content-Type','application/json','x-push-key',pk),
    body:=jsonb_build_object('k',k,'id',new.id),timeout_milliseconds:=5000);
  return new;
exception when others then
  return new;   -- 알림이 실패해도 글 보내기는 절대 막지 않아요
end $$;

drop trigger if exists ptt_msg_push on public.ptt_msgs;
create trigger ptt_msg_push after insert on public.ptt_msgs for each row execute function public.ptt_push_notify('m');
drop trigger if exists ptt_dm_push on public.ptt_dm_msgs;
create trigger ptt_dm_push after insert on public.ptt_dm_msgs for each row execute function public.ptt_push_notify('d');

-- ───────────── 초대 링크 미리보기 (로그인 없이 Worker 가 불러요) ─────────────
create or replace function public.ptt_invite_og(icode text) returns json
language plpgsql stable security definer set search_path=public as
$$ declare i public.ptt_invites; s public.ptt_servers; begin
  if icode is null or icode !~ '^[A-Za-z0-9]{6,20}$' then return null; end if;
  select * into i from public.ptt_invites where code=icode;
  if i.code is null or i.revoked or (i.expires_at is not null and i.expires_at<=now()) or (i.max_uses is not null and i.uses>=i.max_uses) then return null; end if;
  select * into s from public.ptt_servers where id=i.server_id;
  if s.id is null then return null; end if;
  return json_build_object('name',s.name,'members',(select count(*) from public.ptt_members where server_id=s.id),'desc',left(coalesce(s.description,''),120));
end $$;

-- ───────────── 내 데이터 내려받기 ─────────────
create or replace function public.ptt_export_me() returns jsonb
language plpgsql stable security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  return jsonb_build_object('exported_at',now(),'user_id',me,
    'profile',(select to_jsonb(p) from public.ptt_profiles p where p.user_id=me),
    'servers',coalesce((select jsonb_agg(jsonb_build_object('server',s.name,'role',m.role,'nick',m.nick,'joined_at',m.joined_at) order by m.joined_at)
        from public.ptt_members m join public.ptt_servers s on s.id=m.server_id where m.user_id=me),'[]'::jsonb),
    'messages',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'server',s.name,'channel',c.name,'body',x.body,'kind',x.kind,'image',x.image_path,'files',x.files,'created_at',x.created_at) order by x.id)
        from (select * from public.ptt_msgs where user_id=me order by id desc limit 10000) x
        left join public.ptt_servers s on s.id=x.server_id left join public.ptt_channels c on c.id=x.channel_id),'[]'::jsonb),
    'dm_messages',coalesce((select jsonb_agg(jsonb_build_object('dm',y.dm_id,'body',y.body,'created_at',y.created_at) order by y.id)
        from (select * from public.ptt_dm_msgs where user_id=me order by id desc limit 10000) y),'[]'::jsonb),
    'bookmarks',coalesce((select jsonb_agg(to_jsonb(b)) from public.ptt_bookmarks b where b.user_id=me),'[]'::jsonb),
    'blocked_users',coalesce((select jsonb_agg(b.blocked_id) from public.ptt_blocks b where b.user_id=me),'[]'::jsonb),
    'templates',coalesce((select jsonb_agg(jsonb_build_object('name',t.name,'snap',t.snap)) from public.ptt_templates t where t.owner_id=me),'[]'::jsonb),
    'channel_prefs',coalesce((select jsonb_agg(to_jsonb(p)) from public.ptt_chan_pref p where p.user_id=me),'[]'::jsonb));
end $$;

-- ───────────── Patatas 탈퇴 (Frenchfries777 계정은 그대로 남아요) ─────────────
-- 서버 주인이면 막아요. 지운 글에 붙은 사진·파일 경로를 돌려줘서 화면이 저장소에서도 지워요.
create or replace function public.ptt_delete_me() returns text[]
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); paths text[]; begin
  if exists(select 1 from public.ptt_servers where owner_id=me) then raise exception 'owner'; end if;
  select coalesce(array_agg(p) filter (where p is not null),'{}') into paths from (
    select image_path as p from public.ptt_msgs where user_id=me and kind in ('text','sticker')
    union all select f->>'p' from public.ptt_msgs x, jsonb_array_elements(x.files) f where x.user_id=me
    union all select avatar_path from public.ptt_members where user_id=me) z;
  delete from public.ptt_scheduled where user_id=me;
  delete from public.ptt_msgs where user_id=me;
  delete from public.ptt_dm_msgs where user_id=me;
  delete from public.ptt_dm_members where user_id=me;
  delete from public.ptt_reacts where user_id=me;
  delete from public.ptt_poll_votes where user_id=me;
  delete from public.ptt_event_rsvp where user_id=me;
  delete from public.ptt_bookmarks where user_id=me;
  delete from public.ptt_blocks where user_id=me or blocked_id=me;
  delete from public.ptt_chan_pref where user_id=me;
  delete from public.ptt_chan_acl where user_id=me;
  delete from public.ptt_mutes where user_id=me;
  delete from public.ptt_reads where user_id=me;
  delete from public.ptt_join_requests where user_id=me;
  delete from public.ptt_templates where owner_id=me;
  delete from public.ptt_invites where created_by=me;
  delete from public.ptt_push_subs where user_id=me;
  delete from public.ptt_member_roles where user_id=me;
  delete from public.ptt_members where user_id=me;
  delete from public.ptt_profiles where user_id=me;
  return paths;
end $$;

-- ───────────── 실행 권한 ─────────────
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = any(array['ptt_push_sub','ptt_push_unsub','ptt_export_me','ptt_delete_me']) loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('ptt_invite_og') loop
    execute format('revoke all on function %s from public', r.sig);
    execute format('grant execute on function %s to anon, authenticated', r.sig);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('ptt_push_job','ptt_push_notify') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
  if exists(select 1 from pg_roles where rolname='service_role') then
    for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='ptt_push_job' loop
      execute format('grant execute on function %s to service_role', r.sig);
    end loop;
  end if;
end $$;
