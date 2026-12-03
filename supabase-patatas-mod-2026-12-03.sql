-- Patatas 6차: 신고하기, 자동 관리(금지 단어·링크·멘션·도배)
-- 1~5차 파일(2026-12-02, media, roles, social, extra)과 notify 파일이 먼저 실행돼 있어야 해요. 여러 번 실행해도 안전해요.

-- ───────────── 신고 ─────────────
create table if not exists public.ptt_reports(
  id bigint generated always as identity primary key,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  channel_id uuid,
  msg_id bigint not null,
  reporter uuid not null references auth.users(id) on delete cascade,
  target uuid,
  reason text not null check (reason in ('spam','abuse','nsfw','other')),
  note text not null default '' check (char_length(note)<=200),
  snap text not null default '',
  status text not null default 'open' check (status in ('open','done')),
  action text,
  handled_by uuid,
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create unique index if not exists ptt_reports_one on public.ptt_reports(reporter,msg_id) where status='open';
create index if not exists ptt_reports_srv on public.ptt_reports(server_id,status,id desc);
alter table public.ptt_reports enable row level security;
-- 글 지우기 권한이 있는 사람(주인·관리자 포함)만 신고함을 봐요
drop policy if exists ptt_reports_sel on public.ptt_reports;
create policy ptt_reports_sel on public.ptt_reports for select to authenticated using (public.ptt_has(server_id,'messages'));

create or replace function public.ptt_report(mid bigint, sreason text, snote text default '') returns void
language plpgsql security definer set search_path=public as
$$ declare m public.ptt_msgs; me uuid:=public.ptt_uid(); begin
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_can_view(m.channel_id) then raise exception 'perm'; end if;
  if m.user_id=me and m.webhook_id is null then raise exception 'self'; end if;
  if sreason not in ('spam','abuse','nsfw','other') then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_reports where reporter=me and created_at>now()-interval '1 hour')>=10 then raise exception 'ratelimit'; end if;
  if exists(select 1 from public.ptt_reports where reporter=me and msg_id=mid and status='open') then raise exception 'reported'; end if;
  insert into public.ptt_reports(server_id,channel_id,msg_id,reporter,target,reason,note,snap)
    values(m.server_id,m.channel_id,m.id,me,case when m.webhook_id is null then m.user_id end,sreason,left(trim(coalesce(snote,'')),200),
      left(coalesce(nullif(m.body,''),case when m.kind='sticker' then '(스티커)' else '(사진·파일)' end),300));
  if random()<0.05 then delete from public.ptt_reports where status='done' and handled_at<now()-interval '30 days'; end if;
end $$;

create or replace function public.ptt_resolve_report(rid bigint, sact text) returns text[]
language plpgsql security definer set search_path=public as
$$ declare r public.ptt_reports; m public.ptt_msgs; paths text[]:='{}'; begin
  select * into r from public.ptt_reports where id=rid for update;
  if r.id is null or not public.ptt_has(r.server_id,'messages') or sact not in ('dismiss','delete','timeout') then raise exception 'perm'; end if;
  if r.status='done' then return '{}'; end if;
  if sact in ('delete','timeout') then
    select * into m from public.ptt_msgs where id=r.msg_id;
    if m.id is not null then
      select coalesce(array_agg(p),'{}') into paths from (
        select m.image_path as p where m.image_path is not null
        union all select f->>'p' from jsonb_array_elements(coalesce(m.files,'[]'::jsonb)) f where f->>'p' is not null) x;
      perform public.ptt_delete_msg(r.msg_id);
    end if;
    if sact='timeout' and r.target is not null then perform public.ptt_timeout(r.server_id,r.target,10); end if;
  end if;
  update public.ptt_reports set status='done',action=sact,handled_by=auth.uid(),handled_at=now()
    where server_id=r.server_id and msg_id=r.msg_id and status='open';
  perform public.ptt_log(r.server_id,'report_'||sact,coalesce(r.target::text,''),left(r.snap,80));
  return paths;
end $$;

-- ───────────── 자동 관리 ─────────────
create table if not exists public.ptt_automod(
  server_id uuid primary key references public.ptt_servers(id) on delete cascade,
  enabled boolean not null default false,
  words text[] not null default '{}',
  links boolean not null default false,
  max_mentions int not null default 0 check (max_mentions between 0 and 50),
  spam_n int not null default 0 check (spam_n=0 or spam_n between 3 and 20),
  updated_at timestamptz not null default now()
);
alter table public.ptt_automod enable row level security;
drop policy if exists ptt_automod_sel on public.ptt_automod;
create policy ptt_automod_sel on public.ptt_automod for select to authenticated using (public.ptt_is_admin(server_id));

create or replace function public.ptt_set_automod(sid uuid, senabled boolean, swords text[], slinks boolean, smax int, sspam int) returns void
language plpgsql security definer set search_path=public as
$$ declare w text[]; begin
  if not public.ptt_is_admin(sid) then raise exception 'perm'; end if;
  select coalesce(array_agg(distinct x),'{}') into w from (select left(lower(trim(y)),30) as x from unnest(coalesce(swords,'{}')) y) t where x<>'';
  if coalesce(array_length(w,1),0)>50 then raise exception 'automod_many'; end if;
  insert into public.ptt_automod(server_id,enabled,words,links,max_mentions,spam_n)
    values(sid,coalesce(senabled,false),w,coalesce(slinks,false),case when smax between 1 and 50 then smax else 0 end,case when sspam between 3 and 20 then sspam else 0 end)
  on conflict(server_id) do update set enabled=excluded.enabled,words=excluded.words,links=excluded.links,max_mentions=excluded.max_mentions,spam_n=excluded.spam_n,updated_at=now();
  perform public.ptt_log(sid,'automod',case when coalesce(senabled,false) then '켬' else '끔' end);
end $$;

-- 글 검사: 글 지우기 권한이 있는 사람(주인·관리자 포함)은 걸리지 않아요
create or replace function public.ptt_automod_check(sid uuid, uid uuid, body text, ment uuid[], chk_spam boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare a public.ptt_automod; w text; b text:=lower(coalesce(body,'')); begin
  select * into a from public.ptt_automod where server_id=sid;
  if a.server_id is null or not a.enabled then return; end if;
  if public.ptt_has_u(sid,uid,'messages') then return; end if;
  if a.words is not null then
    foreach w in array a.words loop
      if position(w in b)>0 then raise exception 'automod_words'; end if;
    end loop;
  end if;
  if a.links and b ~ '(https?://|www\.|[a-z0-9-]+\.(com|net|org|io|gg|kr|me|co|xyz|tv|app|dev|info|link)(/|$|\s))' then raise exception 'automod_links'; end if;
  if a.max_mentions>0 and coalesce(array_length(ment,1),0)>a.max_mentions then raise exception 'automod_mentions'; end if;
  if chk_spam and a.spam_n>0 and (select count(*) from public.ptt_msgs where server_id=sid and user_id=uid and created_at>now()-interval '10 seconds')>=a.spam_n then raise exception 'automod_spam'; end if;
end $$;

create or replace function public.ptt_msg_c() returns trigger
language plpgsql security definer set search_path=public as
$$ begin
  if coalesce(current_setting('ptt.bot',true),'')='1' or new.webhook_id is not null or new.kind<>'text' then return new; end if;
  perform public.ptt_automod_check(new.server_id,new.user_id,new.body,new.mentions,tg_op='INSERT');
  return new;
end $$;
drop trigger if exists ptt_msg_c on public.ptt_msgs;
create trigger ptt_msg_c before insert on public.ptt_msgs for each row execute function public.ptt_msg_c();
drop trigger if exists ptt_msg_c_upd on public.ptt_msgs;
create trigger ptt_msg_c_upd before update of body on public.ptt_msgs for each row when (new.body is distinct from old.body) execute function public.ptt_msg_c();

-- ───────────── 권한 정리 ─────────────
revoke all on function public.ptt_report(bigint,text,text), public.ptt_resolve_report(bigint,text), public.ptt_set_automod(uuid,boolean,text[],boolean,int,int),
  public.ptt_automod_check(uuid,uuid,text,uuid[],boolean), public.ptt_msg_c() from public, anon;
grant execute on function public.ptt_report(bigint,text,text), public.ptt_resolve_report(bigint,text), public.ptt_set_automod(uuid,boolean,text[],boolean,int,int) to authenticated;
revoke all on public.ptt_reports, public.ptt_automod from anon;
grant select on public.ptt_reports, public.ptt_automod to authenticated;

-- ───────────── 실시간 (새 신고를 바로 받아요) ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_reports'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;
