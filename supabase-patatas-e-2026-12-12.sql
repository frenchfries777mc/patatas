-- Patatas E묶음: 스레드 · 포럼 채널 · 쪽지(DM) · 북마크/받은함 · 공지 구독 · 예약/임시 글 · 투표 결과 글 · 차단 · "여기부터 안 읽음"
-- 앞의 SQL 7개(2026-12-02 ~ mod)를 순서대로 실행한 뒤 이 파일을 Supabase SQL Editor에서 한 번 실행해요. 여러 번 실행해도 괜찮아요.

-- ───────────── 글 테이블에 열 추가 ─────────────
alter table public.ptt_msgs add column if not exists thread_id bigint references public.ptt_msgs(id) on delete cascade;
alter table public.ptt_msgs add column if not exists expires_at timestamptz;
alter table public.ptt_msgs drop constraint if exists ptt_msgs_kind_check;
alter table public.ptt_msgs add constraint ptt_msgs_kind_check check (kind in ('text','sticker','poll','system'));
create index if not exists ptt_msgs_main on public.ptt_msgs(channel_id,id) where thread_id is null;
create index if not exists ptt_msgs_thr on public.ptt_msgs(thread_id,id) where thread_id is not null;
create index if not exists ptt_msgs_exp on public.ptt_msgs(expires_at) where expires_at is not null;

alter table public.ptt_channels add column if not exists kind text not null default 'text';
alter table public.ptt_channels add column if not exists tags text[] not null default '{}';
alter table public.ptt_channels add column if not exists followable boolean not null default false;
alter table public.ptt_channels drop constraint if exists ptt_channels_kind_check;
alter table public.ptt_channels add constraint ptt_channels_kind_check check (kind in ('text','forum'));

alter table public.ptt_polls add column if not exists result_msg bigint;
create index if not exists ptt_polls_done on public.ptt_polls(ends_at) where result_msg is null;

-- 만료된 임시 글은 바로 안 보이게
drop policy if exists ptt_msgs_sel on public.ptt_msgs;
create policy ptt_msgs_sel on public.ptt_msgs for select to authenticated
  using (public.ptt_can_view(channel_id) and (expires_at is null or expires_at>now()));

-- ───────────── 스레드 ─────────────
create table if not exists public.ptt_threads(
  root_id bigint primary key references public.ptt_msgs(id) on delete cascade,
  server_id uuid not null references public.ptt_servers(id) on delete cascade,
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  name text not null default '' check (char_length(name)<=60),
  tag text,
  archived boolean not null default false,
  cnt int not null default 0,
  last_at timestamptz not null default now(),
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists ptt_threads_ch on public.ptt_threads(channel_id,last_at desc);
alter table public.ptt_threads enable row level security;
drop policy if exists ptt_threads_sel on public.ptt_threads;
create policy ptt_threads_sel on public.ptt_threads for select to authenticated using (public.ptt_can_view(channel_id));

-- 시스템 글 (환영, 투표 결과 같은 자동 글). 서버 주인 이름으로 올라가고 클라이언트는 직접 올릴 수 없어요.
create or replace function public.ptt_post_sys(cid uuid, txt text, rto bigint default null) returns bigint
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; o uuid; mid bigint; begin
  select * into c from public.ptt_channels where id=cid; if c.id is null then return null; end if;
  select owner_id into o from public.ptt_servers where id=c.server_id; if o is null then return null; end if;
  perform set_config('ptt.sys','1',true);
  insert into public.ptt_msgs(channel_id,server_id,user_id,body,kind,mentions,reply_to) values(cid,c.server_id,o,left(txt,2000),'system','{}',rto) returning id into mid;
  perform set_config('ptt.sys','',true);
  return mid;
exception when others then perform set_config('ptt.sys','',true); return null;
end $$;

-- 글이 올라올 때: 시스템 글 막기, 스레드·포럼 규칙, 임시 글 시간 정리 (ptt_msg_b, ptt_msg_before, ptt_msg_c 다음에 실행돼요)
create or replace function public.ptt_msg_e() returns trigger
language plpgsql security definer set search_path=public as
$$ declare ch public.ptt_channels; rt public.ptt_msgs; begin
  if coalesce(current_setting('ptt.sys',true),'')='1' then return new; end if;
  if new.kind='system' then raise exception 'perm'; end if;
  select * into ch from public.ptt_channels where id=new.channel_id;
  if new.thread_id is not null then
    select * into rt from public.ptt_msgs where id=new.thread_id;
    if rt.id is null or rt.channel_id<>new.channel_id or rt.thread_id is not null or rt.kind='system' or new.kind not in ('text','sticker') then raise exception 'thread'; end if;
    if exists(select 1 from public.ptt_threads t where t.root_id=new.thread_id and t.archived) then raise exception 'archived'; end if;
    insert into public.ptt_threads(root_id,server_id,channel_id,name,created_by)
      values(rt.id,rt.server_id,rt.channel_id,left(coalesce(nullif(trim(rt.body),''),'스레드'),40),new.user_id) on conflict do nothing;
  elsif ch.kind='forum' and coalesce(current_setting('ptt.forum',true),'')<>'1' and coalesce(current_setting('ptt.bot',true),'')<>'1' then
    raise exception 'forum';
  end if;
  if new.expires_at is not null then
    if new.kind<>'text' or new.image_path is not null or new.files<>'[]'::jsonb then new.expires_at:=null;
    else new.expires_at:=least(greatest(new.expires_at,now()+interval '5 seconds'),now()+interval '7 days'); end if;
  end if;
  return new;
end $$;
drop trigger if exists ptt_msg_e on public.ptt_msgs;
create trigger ptt_msg_e before insert on public.ptt_msgs for each row execute function public.ptt_msg_e();

-- 글이 올라온 뒤: 스레드 숫자, 공지 구독 서버로 복사
create table if not exists public.ptt_follows(
  id uuid primary key default gen_random_uuid(),
  src_channel uuid not null references public.ptt_channels(id) on delete cascade,
  dst_channel uuid not null references public.ptt_channels(id) on delete cascade,
  dst_server uuid not null references public.ptt_servers(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique(src_channel,dst_channel)
);
alter table public.ptt_follows enable row level security;

create or replace function public.ptt_msg_e_after() returns trigger
language plpgsql security definer set search_path=public as
$$ declare f record; begin
  if coalesce(current_setting('ptt.sys',true),'')='1' then return new; end if;
  if new.thread_id is not null then
    update public.ptt_threads set cnt=cnt+1,last_at=now() where root_id=new.thread_id;
  elsif new.kind='text' and coalesce(current_setting('ptt.bot',true),'')<>'1' and char_length(trim(new.body))>0 then
    for f in select fo.created_by,d.id as did,d.server_id as dsid,left(s.name||' · #'||c.name,32) as bn
        from public.ptt_follows fo join public.ptt_channels c on c.id=fo.src_channel and c.followable and not c.private and c.id=new.channel_id
        join public.ptt_servers s on s.id=c.server_id join public.ptt_channels d on d.id=fo.dst_channel and d.kind='text' loop
      begin
        perform set_config('ptt.bot','1',true);
        insert into public.ptt_msgs(channel_id,server_id,user_id,body,bot_name,mentions) values(f.did,f.dsid,f.created_by,left(replace(new.body,'@','@'||chr(8203)),2000),f.bn,'{}');
        perform set_config('ptt.bot','',true);
      exception when others then perform set_config('ptt.bot','',true);
      end;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists ptt_msg_e_after on public.ptt_msgs;
create trigger ptt_msg_e_after after insert on public.ptt_msgs for each row execute function public.ptt_msg_e_after();

-- 안 읽음 숫자: 스레드 안 글과 만료된 글은 빼요
create or replace function public.ptt_unread() returns table(server_id uuid, channel_id uuid, unread int, mentions int)
language sql stable security definer set search_path=public as
$$ select c.server_id, c.id,
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and m.user_id<>auth.uid() and m.thread_id is null and m.kind<>'system' and (m.expires_at is null or m.expires_at>now()) limit 100) x),
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and m.user_id<>auth.uid() and m.thread_id is null and (m.expires_at is null or m.expires_at>now())
        and (auth.uid()=any(m.mentions) or m.mention_all is not null or m.mention_roles && mrl.ids) limit 100) y)
  from public.ptt_channels c
  join public.ptt_members mb on mb.server_id=c.server_id and mb.user_id=auth.uid()
  left join public.ptt_reads r on r.channel_id=c.id and r.user_id=auth.uid()
  left join lateral (select coalesce(array_agg(x.role_id),'{}'::uuid[]) as ids from public.ptt_member_roles x where x.user_id=auth.uid() and x.server_id=c.server_id) mrl on true
  where public.ptt_can_view(c.id) $$;

create or replace function public.ptt_thread_set(rid bigint, tname text default null, ttag text default null, tarch boolean default null) returns void
language plpgsql security definer set search_path=public as
$$ declare t public.ptt_threads; ch public.ptt_channels; r public.ptt_msgs; me uuid:=public.ptt_uid(); nm text:=left(trim(coalesce(tname,'')),60); begin
  select * into t from public.ptt_threads where root_id=rid;
  if t.root_id is null or not public.ptt_can_view(t.channel_id) then raise exception 'perm'; end if;
  select * into r from public.ptt_msgs where id=rid;
  if me is distinct from t.created_by and me is distinct from r.user_id and not public.ptt_has(t.server_id,'messages') then raise exception 'perm'; end if;
  select * into ch from public.ptt_channels where id=t.channel_id;
  if ttag is not null and ttag<>'' and not (ttag=any(ch.tags)) then raise exception 'tag'; end if;
  update public.ptt_threads set name=case when nm<>'' then nm else name end,
    tag=case when ttag is null then tag when ttag='' then null else ttag end, archived=coalesce(tarch,archived) where root_id=rid;
end $$;

-- ───────────── 포럼 채널 ─────────────
create or replace function public.ptt_set_chan_kind(cid uuid, ckind text, ctags text[] default '{}') returns void
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; tg text[]; begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or not public.ptt_has(c.server_id,'channels') then raise exception 'perm'; end if;
  if ckind not in ('text','forum') then raise exception 'perms'; end if;
  if ckind='forum' and c.kind<>'forum' and exists(select 1 from public.ptt_msgs where channel_id=cid limit 1) then raise exception 'notempty'; end if;
  select coalesce(array_agg(distinct left(trim(x),16)),'{}') into tg from unnest(coalesce(ctags,'{}')) x where char_length(trim(x))>0;
  if array_length(tg,1)>10 then raise exception 'tags'; end if;
  update public.ptt_channels set kind=ckind, tags=case when ckind='forum' then tg else '{}' end, followable=case when ckind='forum' then false else followable end where id=cid;
  perform public.ptt_log(c.server_id,'channel_edit',c.name,'종류 '||ckind);
end $$;

create or replace function public.ptt_forum_post(cid uuid, ttitle text, tbody text, ttag text default null) returns bigint
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; me uuid:=public.ptt_uid(); mid bigint; ti text:=left(trim(coalesce(ttitle,'')),60); b text:=left(trim(coalesce(tbody,'')),2000); begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or c.kind<>'forum' or not public.ptt_can_view(cid) then raise exception 'perm'; end if;
  if ti='' or b='' then raise exception 'body'; end if;
  if ttag is not null and ttag<>'' and not (ttag=any(c.tags)) then raise exception 'tag'; end if;
  perform set_config('ptt.forum','1',true);
  insert into public.ptt_msgs(channel_id,server_id,user_id,body,mentions) values(cid,c.server_id,me,b,'{}') returning id into mid;
  perform set_config('ptt.forum','',true);
  insert into public.ptt_threads(root_id,server_id,channel_id,name,tag,created_by) values(mid,c.server_id,cid,ti,nullif(ttag,''),me);
  return mid;
exception when others then perform set_config('ptt.forum','',true); raise;
end $$;

-- ───────────── 공지 채널 구독 ─────────────
create or replace function public.ptt_set_followable(cid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or not public.ptt_has(c.server_id,'channels') then raise exception 'perm'; end if;
  if v and (c.write_role<>'admin' or c.private or c.kind<>'text') then raise exception 'notice'; end if;
  update public.ptt_channels set followable=coalesce(v,false) where id=cid;
end $$;

create or replace function public.ptt_follow(src uuid, dst uuid) returns uuid
language plpgsql security definer set search_path=public as
$$ declare s public.ptt_channels; d public.ptt_channels; me uuid:=public.ptt_uid(); fid uuid; begin
  select * into s from public.ptt_channels where id=src; select * into d from public.ptt_channels where id=dst;
  if s.id is null or d.id is null or src=dst or not s.followable or s.private then raise exception 'follow'; end if;
  if d.kind<>'text' or not public.ptt_has(d.server_id,'channels') or not public.ptt_can_send(dst,me) then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_follows where dst_server=d.server_id)>=20 then raise exception 'follows'; end if;
  insert into public.ptt_follows(src_channel,dst_channel,dst_server,created_by) values(src,dst,d.server_id,me)
    on conflict(src_channel,dst_channel) do update set created_by=excluded.created_by returning id into fid;
  perform public.ptt_log(d.server_id,'channel_edit',d.name,'공지 구독');
  return fid;
end $$;

create or replace function public.ptt_unfollow(fid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare f public.ptt_follows; begin
  select * into f from public.ptt_follows where id=fid;
  if f.id is null or not public.ptt_has(f.dst_server,'channels') then raise exception 'perm'; end if;
  delete from public.ptt_follows where id=fid;
end $$;

create or replace function public.ptt_follows_list(sid uuid) returns table(id uuid, src_channel uuid, src_name text, src_server text, dst_channel uuid)
language sql stable security definer set search_path=public as
$$ select f.id,f.src_channel,c.name,s.name,f.dst_channel from public.ptt_follows f
   join public.ptt_channels c on c.id=f.src_channel join public.ptt_servers s on s.id=c.server_id
   where f.dst_server=sid and public.ptt_has(sid,'channels') order by f.created_at $$;

-- ───────────── 예약 글 · 임시 글 ─────────────
create table if not exists public.ptt_scheduled(
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.ptt_channels(id) on delete cascade,
  server_id uuid not null,
  user_id uuid not null,
  thread_id bigint,
  body text not null check (char_length(body) between 1 and 2000),
  mentions uuid[] not null default '{}',
  run_at timestamptz not null,
  ttl_sec int,
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  created_at timestamptz not null default now()
);
create index if not exists ptt_sched_due on public.ptt_scheduled(run_at) where status='pending';
create index if not exists ptt_sched_user on public.ptt_scheduled(user_id);
alter table public.ptt_scheduled enable row level security;
drop policy if exists ptt_sched_sel on public.ptt_scheduled;
create policy ptt_sched_sel on public.ptt_scheduled for select to authenticated using (user_id=auth.uid());

create or replace function public.ptt_schedule(cid uuid, tbody text, trun timestamptz, tttl int default null, tid bigint default null, tment uuid[] default '{}') returns uuid
language plpgsql security definer set search_path=public as
$$ declare c public.ptt_channels; me uuid:=public.ptt_uid(); b text:=left(trim(coalesce(tbody,'')),2000); sid uuid; begin
  select * into c from public.ptt_channels where id=cid;
  if c.id is null or not public.ptt_can_view(cid) or not public.ptt_can_send(cid,me) then raise exception 'perm'; end if;
  if b='' then raise exception 'body'; end if;
  if trun is null or trun<now()+interval '20 seconds' or trun>now()+interval '30 days' then raise exception 'when'; end if;
  if tid is not null and not exists(select 1 from public.ptt_msgs where id=tid and channel_id=cid and thread_id is null) then raise exception 'thread'; end if;
  if c.kind='forum' and tid is null then raise exception 'forum'; end if;
  if (select count(*) from public.ptt_scheduled where user_id=me and status='pending')>=20 then raise exception 'sched'; end if;
  insert into public.ptt_scheduled(channel_id,server_id,user_id,thread_id,body,mentions,run_at,ttl_sec)
    values(cid,c.server_id,me,tid,b,coalesce(tment,'{}'),trun,case when coalesce(tttl,0)>0 then least(tttl,604800) end) returning id into sid;
  return sid;
end $$;

create or replace function public.ptt_unschedule(sid uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin delete from public.ptt_scheduled where id=sid and user_id=public.ptt_uid(); end $$;

-- 투표 결과 글
create or replace function public.ptt_poll_result(pid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare p public.ptt_polls; txt text; n int; people int; mx int; mid bigint; i int; k int; cnt int[]; begin
  select * into p from public.ptt_polls where id=pid for update;
  if p.id is null or p.result_msg is not null then return; end if;
  select count(distinct user_id) into people from public.ptt_poll_votes where poll_id=pid;
  n:=array_length(p.opts,1); cnt:=array_fill(0,array[n]);
  for i in 1..n loop select count(*) into k from public.ptt_poll_votes where poll_id=pid and opt=i-1; cnt[i]:=k; end loop;
  mx:=(select max(x) from unnest(cnt) x);
  txt:='📊 투표가 끝났어요 — '||p.question||E'\n';
  for i in 1..n loop
    txt:=txt||case when mx>0 and cnt[i]=mx then '🏆 ' else '· ' end||p.opts[i]||' — '||cnt[i]||'표'||case when people>0 then ' ('||round(cnt[i]*100.0/people)||'%)' else '' end||E'\n';
  end loop;
  txt:=txt||people||'명 참여';
  mid:=public.ptt_post_sys(p.channel_id,txt,p.msg_id);
  update public.ptt_polls set result_msg=coalesce(mid,0) where id=pid;
end $$;

create or replace function public.ptt_close_poll(pid uuid) returns void
language plpgsql security definer set search_path=public as
$$ declare p public.ptt_polls; begin
  select * into p from public.ptt_polls where id=pid;
  if p.id is null or (p.created_by is distinct from public.ptt_uid() and not public.ptt_has(p.server_id,'messages')) then raise exception 'perm'; end if;
  update public.ptt_polls set closed=true where id=pid;
  perform public.ptt_poll_result(pid);
end $$;

-- 예약 글 보내기 · 만료된 임시 글 지우기 · 끝난 투표 결과 올리기. 열려 있는 화면이 30초마다 불러요 (pg_cron이 있으면 1분마다 자동으로도 돌아요)
create or replace function public.ptt_run_due() returns int
language plpgsql security definer set search_path=public as
$$ declare r record; n int:=0; begin
  delete from public.ptt_msgs where expires_at is not null and expires_at<=now();
  for r in select * from public.ptt_scheduled where status='pending' and run_at<=now() order by run_at limit 50 for update skip locked loop
    begin
      insert into public.ptt_msgs(channel_id,server_id,user_id,body,thread_id,mentions,expires_at)
        values(r.channel_id,r.server_id,r.user_id,r.body,r.thread_id,r.mentions,case when r.ttl_sec>0 then now()+make_interval(secs=>r.ttl_sec) end);
      update public.ptt_scheduled set status='sent' where id=r.id; n:=n+1;
    exception when others then update public.ptt_scheduled set status='failed' where id=r.id;
    end;
  end loop;
  delete from public.ptt_scheduled where status<>'pending' and created_at<now()-interval '7 days';
  for r in select id from public.ptt_polls where result_msg is null and (closed or (ends_at is not null and ends_at<=now())) limit 20 loop
    perform public.ptt_poll_result(r.id);
  end loop;
  return n;
end $$;

do $$ begin
  begin
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname='ptt_run_due';
    perform cron.schedule('ptt_run_due','* * * * *','select public.ptt_run_due()');
  exception when others then raise notice 'pg_cron을 쓸 수 없어서 건너뛰었어요. 열려 있는 화면이 대신 보내요 (%)', sqlerrm;
  end;
end $$;

-- ───────────── "여기부터 안 읽음" ─────────────
create or replace function public.ptt_mark_unread(cid uuid, mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ begin
  if not public.ptt_can_view(cid) then return; end if;
  insert into public.ptt_reads(user_id,channel_id,last_id) values(auth.uid(),cid,greatest(coalesce(mid,1)-1,0))
    on conflict(user_id,channel_id) do update set last_id=excluded.last_id;
end $$;

-- ───────────── 북마크와 받은함(멘션·답글·내 글) ─────────────
create table if not exists public.ptt_bookmarks(
  user_id uuid not null,
  msg_id bigint not null references public.ptt_msgs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,msg_id)
);
alter table public.ptt_bookmarks enable row level security;
drop policy if exists ptt_bm_sel on public.ptt_bookmarks;
create policy ptt_bm_sel on public.ptt_bookmarks for select to authenticated using (user_id=auth.uid());

create or replace function public.ptt_bookmark(mid bigint, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); m public.ptt_msgs; begin
  if not coalesce(v,false) then delete from public.ptt_bookmarks where user_id=me and msg_id=mid; return; end if;
  select * into m from public.ptt_msgs where id=mid;
  if m.id is null or not public.ptt_can_view(m.channel_id) then raise exception 'perm'; end if;
  if (select count(*) from public.ptt_bookmarks where user_id=me)>=200 then raise exception 'marks'; end if;
  insert into public.ptt_bookmarks(user_id,msg_id) values(me,mid) on conflict do nothing;
end $$;

create or replace function public.ptt_inbox(sid uuid, kind text, lim int default 50) returns setof public.ptt_msgs
language plpgsql stable security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); l int:=least(greatest(coalesce(lim,50),1),100); rl uuid[]; begin
  if kind='saved' then
    return query select m.* from public.ptt_msgs m join public.ptt_bookmarks b on b.msg_id=m.id and b.user_id=me
      where public.ptt_can_view(m.channel_id) and (m.expires_at is null or m.expires_at>now()) order by b.created_at desc limit l;
  elsif not public.ptt_is_member(sid) then return;
  elsif kind='mention' then
    select coalesce(array_agg(role_id),'{}') into rl from public.ptt_member_roles where server_id=sid and user_id=me;
    return query select m.* from public.ptt_msgs m where m.server_id=sid and m.user_id<>me and m.kind<>'system' and public.ptt_can_view(m.channel_id) and (m.expires_at is null or m.expires_at>now())
      and (me=any(m.mentions) or m.mention_all is not null or m.mention_roles && rl) order by m.id desc limit l;
  elsif kind='reply' then
    return query select m.* from public.ptt_msgs m where m.server_id=sid and m.user_id<>me and public.ptt_can_view(m.channel_id) and (m.expires_at is null or m.expires_at>now())
      and m.reply_to in (select x.id from public.ptt_msgs x where x.server_id=sid and x.user_id=me) order by m.id desc limit l;
  elsif kind='mine' then
    return query select m.* from public.ptt_msgs m where m.server_id=sid and m.user_id=me and m.kind<>'system' and public.ptt_can_view(m.channel_id) and (m.expires_at is null or m.expires_at>now())
      order by m.id desc limit l;
  end if;
end $$;

-- ───────────── 차단 ─────────────
create table if not exists public.ptt_blocks(
  user_id uuid not null,
  blocked_id uuid not null,
  created_at timestamptz not null default now(),
  primary key(user_id,blocked_id),
  check (user_id<>blocked_id)
);
alter table public.ptt_blocks enable row level security;
drop policy if exists ptt_blocks_sel on public.ptt_blocks;
create policy ptt_blocks_sel on public.ptt_blocks for select to authenticated using (user_id=auth.uid());

create or replace function public.ptt_block(uid uuid, v boolean) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if uid=me then raise exception 'self'; end if;
  if coalesce(v,false) then
    if (select count(*) from public.ptt_blocks where user_id=me)>=200 then raise exception 'blocks'; end if;
    insert into public.ptt_blocks(user_id,blocked_id) values(me,uid) on conflict do nothing;
  else delete from public.ptt_blocks where user_id=me and blocked_id=uid; end if;
end $$;

-- ───────────── 쪽지(DM)와 그룹 쪽지 ─────────────
create table if not exists public.ptt_dms(
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'dm' check (kind in ('dm','group')),
  name text check (name is null or char_length(name) between 1 and 30),
  created_by uuid,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);
create table if not exists public.ptt_dm_members(
  dm_id uuid not null references public.ptt_dms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read bigint not null default 0,
  joined_at timestamptz not null default now(),
  primary key(dm_id,user_id)
);
create index if not exists ptt_dm_members_user on public.ptt_dm_members(user_id);
create table if not exists public.ptt_dm_msgs(
  id bigint generated always as identity primary key,
  dm_id uuid not null references public.ptt_dms(id) on delete cascade,
  user_id uuid not null,
  body text not null check (char_length(body) between 1 and 2000),
  reply_to bigint,
  created_at timestamptz not null default now()
);
create index if not exists ptt_dm_msgs_dm on public.ptt_dm_msgs(dm_id,id);
alter table public.ptt_dms enable row level security;
alter table public.ptt_dm_members enable row level security;
alter table public.ptt_dm_msgs enable row level security;

create or replace function public.ptt_dm_is(did uuid) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_dm_members where dm_id=did and user_id=auth.uid()) $$;
drop policy if exists ptt_dms_sel on public.ptt_dms;
create policy ptt_dms_sel on public.ptt_dms for select to authenticated using (public.ptt_dm_is(id));
drop policy if exists ptt_dmm_sel on public.ptt_dm_members;
create policy ptt_dmm_sel on public.ptt_dm_members for select to authenticated using (public.ptt_dm_is(dm_id));
drop policy if exists ptt_dmg_sel on public.ptt_dm_msgs;
create policy ptt_dmg_sel on public.ptt_dm_msgs for select to authenticated using (public.ptt_dm_is(dm_id));

-- 같은 서버에 있거나 친구이고, 서로 차단하지 않았을 때만 쪽지를 시작할 수 있어요
create or replace function public.ptt_can_dm(a uuid, b uuid) returns boolean
language plpgsql stable security definer set search_path=public as
$$ declare ok boolean; begin
  if a is null or b is null or a=b then return false; end if;
  if exists(select 1 from public.ptt_blocks where (user_id=a and blocked_id=b) or (user_id=b and blocked_id=a)) then return false; end if;
  if exists(select 1 from public.ptt_members x join public.ptt_members y on y.server_id=x.server_id and y.user_id=b where x.user_id=a) then return true; end if;
  begin
    execute 'select exists(select 1 from public.friendships f where f.status=''accepted'' and ((f.requester_id=$1 and f.addressee_id=$2) or (f.requester_id=$2 and f.addressee_id=$1)))' into ok using a,b;
  exception when others then ok:=false; end;
  return coalesce(ok,false);
end $$;

create or replace function public.ptt_dm_open(uid uuid) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); did uuid; begin
  select d.id into did from public.ptt_dms d where d.kind='dm'
    and exists(select 1 from public.ptt_dm_members where dm_id=d.id and user_id=me) and exists(select 1 from public.ptt_dm_members where dm_id=d.id and user_id=uid) limit 1;
  if did is not null then
    if exists(select 1 from public.ptt_blocks where (user_id=me and blocked_id=uid) or (user_id=uid and blocked_id=me)) then raise exception 'blocked'; end if;
    return did;
  end if;
  if not public.ptt_can_dm(me,uid) then raise exception 'dmno'; end if;
  if (select count(*) from public.ptt_dm_members where user_id=me)>=100 then raise exception 'dms'; end if;
  insert into public.ptt_dms(kind,created_by) values('dm',me) returning id into did;
  insert into public.ptt_dm_members(dm_id,user_id) values(did,me),(did,uid);
  return did;
end $$;

create or replace function public.ptt_dm_group(uids uuid[], gname text) returns uuid
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); did uuid; u uuid; l uuid[]; n text:=left(trim(coalesce(gname,'')),30); begin
  if n='' then raise exception 'name'; end if;
  select coalesce(array_agg(distinct x),'{}') into l from unnest(coalesce(uids,'{}')) x where x<>me;
  if coalesce(array_length(l,1),0)<2 or array_length(l,1)>9 then raise exception 'group'; end if;
  foreach u in array l loop if not public.ptt_can_dm(me,u) then raise exception 'dmno'; end if; end loop;
  if (select count(*) from public.ptt_dm_members where user_id=me)>=100 then raise exception 'dms'; end if;
  insert into public.ptt_dms(kind,name,created_by) values('group',n,me) returning id into did;
  insert into public.ptt_dm_members(dm_id,user_id) select did,x from unnest(l||me) x;
  return did;
end $$;

create or replace function public.ptt_dm_send(did uuid, tbody text, rto bigint default null) returns bigint
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); d public.ptt_dms; b text:=left(trim(coalesce(tbody,'')),2000); mid bigint; o uuid; begin
  select * into d from public.ptt_dms where id=did;
  if d.id is null or not public.ptt_dm_is(did) then raise exception 'perm'; end if;
  if b='' then raise exception 'body'; end if;
  if d.kind='dm' then
    select user_id into o from public.ptt_dm_members where dm_id=did and user_id<>me limit 1;
    if o is not null and exists(select 1 from public.ptt_blocks where (user_id=me and blocked_id=o) or (user_id=o and blocked_id=me)) then raise exception 'blocked'; end if;
  end if;
  if (select count(*) from public.ptt_dm_msgs where user_id=me and created_at>now()-interval '1 minute')>=30 then raise exception 'slow'; end if;
  if rto is not null and not exists(select 1 from public.ptt_dm_msgs where id=rto and dm_id=did) then rto:=null; end if;
  insert into public.ptt_dm_msgs(dm_id,user_id,body,reply_to) values(did,me,b,rto) returning id into mid;
  update public.ptt_dms set last_at=now() where id=did;
  update public.ptt_dm_members set last_read=mid where dm_id=did and user_id=me;
  if mid % 50 = 0 then delete from public.ptt_dm_msgs where dm_id=did and id<=coalesce((select id from public.ptt_dm_msgs where dm_id=did order by id desc offset 2000 limit 1),0); end if;
  return mid;
end $$;

create or replace function public.ptt_dm_read(did uuid, mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ begin update public.ptt_dm_members set last_read=greatest(last_read,coalesce(mid,0)) where dm_id=did and user_id=auth.uid(); end $$;

create or replace function public.ptt_dm_leave(did uuid) returns void
language plpgsql security definer set search_path=public as
$$ begin
  delete from public.ptt_dm_members where dm_id=did and user_id=public.ptt_uid();
  if not exists(select 1 from public.ptt_dm_members where dm_id=did) then delete from public.ptt_dms where id=did; end if;
end $$;

create or replace function public.ptt_dm_delete_msg(mid bigint) returns void
language plpgsql security definer set search_path=public as
$$ begin delete from public.ptt_dm_msgs where id=mid and user_id=public.ptt_uid(); end $$;

create or replace function public.ptt_dm_list() returns table(id uuid, kind text, name text, last_at timestamptz, unread int, members uuid[], last_body text, last_user uuid)
language sql stable security definer set search_path=public as
$$ select d.id,d.kind,d.name,d.last_at,
    (select count(*)::int from (select 1 from public.ptt_dm_msgs m where m.dm_id=d.id and m.id>me.last_read and m.user_id<>auth.uid() limit 100) x),
    (select array_agg(x.user_id) from public.ptt_dm_members x where x.dm_id=d.id),
    lm.body, lm.user_id
  from public.ptt_dm_members me join public.ptt_dms d on d.id=me.dm_id
  left join lateral (select b.body,b.user_id from public.ptt_dm_msgs b where b.dm_id=d.id order by b.id desc limit 1) lm on true
  where me.user_id=auth.uid() order by d.last_at desc limit 100 $$;

-- ───────────── 실시간 ─────────────
do $$ declare t text; begin
  foreach t in array array['ptt_threads','ptt_dm_msgs','ptt_dm_members','ptt_dms'] loop
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;

-- ───────────── 실행 권한 ─────────────
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = any(array[
    'ptt_thread_set','ptt_set_chan_kind','ptt_forum_post','ptt_set_followable','ptt_follow','ptt_unfollow','ptt_follows_list','ptt_schedule','ptt_unschedule','ptt_close_poll','ptt_run_due',
    'ptt_mark_unread','ptt_bookmark','ptt_inbox','ptt_block','ptt_dm_open','ptt_dm_group','ptt_dm_send','ptt_dm_read','ptt_dm_leave','ptt_dm_delete_msg','ptt_dm_list','ptt_unread']) loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname = any(array[
    'ptt_post_sys','ptt_poll_result','ptt_msg_e','ptt_msg_e_after','ptt_can_dm','ptt_dm_is']) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.sig);
  end loop;
end $$;
grant execute on function public.ptt_dm_is(uuid) to authenticated;
