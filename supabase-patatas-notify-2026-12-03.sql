-- Patatas 6차 (D묶음): @everyone·@here·역할 멘션, 서버·채널 알림 끄기
-- 1~5차 파일이 먼저 실행돼 있어야 해요. 여러 번 실행해도 안전해요.

-- ───────────── 멘션 열 ─────────────
alter table public.ptt_msgs add column if not exists mention_all text;
alter table public.ptt_msgs add column if not exists mention_roles uuid[] not null default '{}';
do $$ begin
  if not exists(select 1 from pg_constraint where conname='ptt_msgs_mention_all_check') then
    alter table public.ptt_msgs add constraint ptt_msgs_mention_all_check check (mention_all is null or mention_all in ('everyone','here'));
  end if;
end $$;

-- 권한 확인 (보낸 사람 기준)
create or replace function public.ptt_has_u(sid uuid, uid uuid, perm text) returns boolean
language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.ptt_members m where m.server_id=sid and m.user_id=uid
     and (m.role in ('owner','admin') or exists(select 1 from public.ptt_member_roles mr join public.ptt_roles r on r.id=mr.role_id
          where mr.server_id=sid and mr.user_id=m.user_id and perm=any(r.perms)))) $$;

-- 글 넣기 직전 검사 (5차 + 멘션)
create or replace function public.ptt_msg_b() returns trigger
language plpgsql security definer set search_path=public as
$$ declare f jsonb; ok boolean; begin
  if coalesce(current_setting('ptt.fwd',true),'')<>'1' then new.fwd_name:=null; else new.fwd_name:=left(new.fwd_name,40); end if;
  if coalesce(current_setting('ptt.bot',true),'')<>'1' then new.bot_name:=null; new.webhook_id:=null; else new.bot_name:=left(new.bot_name,32); end if;
  if exists(select 1 from public.ptt_servers s join public.ptt_members m on m.server_id=s.id and m.user_id=new.user_id
            where s.id=new.server_id and s.require_rules and m.role='member' and m.agreed_at is null) then raise exception 'rules'; end if;
  if new.kind<>'text' or new.webhook_id is not null then new.files:='[]'; end if;
  for f in select * from jsonb_array_elements(new.files) loop
    if jsonb_typeof(f)<>'object' or jsonb_typeof(f->'p')<>'string' or (f->>'p') not like new.server_id::text||'/file/%' or public.ptt_obj_sid(f->>'p') is null
       or jsonb_typeof(f->'n')<>'string' or char_length(f->>'n')>100 or jsonb_typeof(f->'s')<>'number' or jsonb_typeof(f->'t')<>'string' or char_length(f->>'t')>80 then raise exception 'path'; end if;
  end loop;
  -- @everyone / @here / @역할 은 권한(everyone)이 있는 사람만 실제로 알려요. 아니면 그냥 글자예요
  new.mention_all:=null; new.mention_roles:='{}';
  if new.kind='text' and new.body like '%@%' then
    ok:=public.ptt_has_u(new.server_id,new.user_id,'everyone');
    if ok then
      if new.body ~* '(^|\s)@everyone(\s|$|[.,!?])' then new.mention_all:='everyone';
      elsif new.body ~* '(^|\s)@here(\s|$|[.,!?])' then new.mention_all:='here'; end if;
      select coalesce(array_agg(r.id),'{}') into new.mention_roles from public.ptt_roles r
        where r.server_id=new.server_id and position('@'||r.name in new.body)>0
          and new.body ~ ('(^|\s)@'||regexp_replace(r.name,'([.^$*+?()\[\]{}|\\])','\\\1','g')||'(\s|$|[.,!?])');
    end if;
  end if;
  return new;
end $$;

-- ───────────── 안 읽은 수 (역할·전체 멘션 포함) ─────────────
create or replace function public.ptt_unread() returns table(server_id uuid, channel_id uuid, unread int, mentions int)
language sql stable security definer set search_path=public as
$$ select c.server_id, c.id,
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and m.user_id<>auth.uid() limit 100) x),
    (select count(*)::int from (select 1 from public.ptt_msgs m where m.channel_id=c.id and m.id>coalesce(r.last_id,0) and m.user_id<>auth.uid()
        and (auth.uid()=any(m.mentions) or m.mention_all is not null or m.mention_roles && mrl.ids) limit 100) y)
  from public.ptt_channels c
  join public.ptt_members mb on mb.server_id=c.server_id and mb.user_id=auth.uid()
  left join public.ptt_reads r on r.channel_id=c.id and r.user_id=auth.uid()
  left join lateral (select coalesce(array_agg(x.role_id),'{}'::uuid[]) as ids from public.ptt_member_roles x where x.user_id=auth.uid() and x.server_id=c.server_id) mrl on true
  where public.ptt_can_view(c.id) $$;

-- ───────────── 알림 끄기 (서버·채널) ─────────────
create table if not exists public.ptt_mutes(
  user_id uuid not null references auth.users(id) on delete cascade,
  ref uuid not null,
  scope text not null check (scope in ('server','channel')),
  until timestamptz,
  primary key(user_id,ref)
);
alter table public.ptt_mutes enable row level security;
drop policy if exists ptt_mutes_sel on public.ptt_mutes;
create policy ptt_mutes_sel on public.ptt_mutes for select to authenticated using (user_id=auth.uid());

create or replace function public.ptt_set_mute(mscope text, mref uuid, hours int) returns void
language plpgsql security definer set search_path=public as
$$ declare me uuid:=public.ptt_uid(); begin
  if mscope not in ('server','channel') then raise exception 'perm'; end if;
  if mscope='server' and not public.ptt_is_member(mref) then raise exception 'perm'; end if;
  if mscope='channel' and not public.ptt_can_view(mref) then raise exception 'perm'; end if;
  delete from public.ptt_mutes where user_id=me and until is not null and until<now();
  if coalesce(hours,-1)=0 then delete from public.ptt_mutes where user_id=me and ref=mref; return; end if;
  if (select count(*) from public.ptt_mutes where user_id=me)>=200 then raise exception 'mutes'; end if;
  insert into public.ptt_mutes(user_id,ref,scope,until) values(me,mref,mscope,case when hours is null then null else now()+make_interval(hours=>least(hours,8760)) end)
    on conflict(user_id,ref) do update set until=excluded.until;
end $$;

-- ───────────── 권한 정리 ─────────────
revoke all on function public.ptt_has_u(uuid,uuid,text), public.ptt_msg_b(), public.ptt_unread(), public.ptt_set_mute(text,uuid,int) from public, anon;
grant execute on function public.ptt_unread(), public.ptt_set_mute(text,uuid,int) to authenticated;
