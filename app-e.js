/* Patatas E — 스레드 · 포럼 · 쪽지(DM) · 받은함·저장 · 공지 구독 · 예약/사라지는 글 · 차단 · 안 읽음 표시.
   app.js 가 도구 상자(P)를 넘겨 주면 화면 조각을 돌려줘요. app.js 보다 먼저 불러와요. */
window.PXE=function(P){
'use strict';
var h=P.h,$=P.$,S=P.S,rpc=P.rpc,act=P.act,note=P.note,nameOf=P.nameOf,fmt=P.fmt,confirmBtn=P.confirmBtn;
function sb(){return P.sb()}
function me(){return P.me()}
var X={},timers=[],dmTm=0;
function stopTimers(){timers.forEach(clearInterval);timers=[]}

/* ───────── 시작·끝 ───────── */
X.start=async function(){
  S.blocks={};S.marks={};S.eOff=false;
  try{var a=await Promise.all([sb().from('ptt_blocks').select('blocked_id'),sb().from('ptt_bookmarks').select('msg_id').limit(200)]);
    if(a[0].error||a[1].error)S.eOff=true;   // E묶음 SQL을 아직 안 돌렸으면 새 기능 버튼을 숨겨요
    (a[0].data||[]).forEach(function(x){S.blocks[x.blocked_id]=1});(a[1].data||[]).forEach(function(x){S.marks[x.msg_id]=1})}catch(e){S.eOff=true}
  if(S.eOff)return;
  await X.loadDms();X.runDue();stopTimers();timers.push(setInterval(X.runDue,30000));timers.push(setInterval(sweep,4000));
};
X.stop=function(){stopTimers();S.dms=[];S.dm=null;S.dmMsgs=[];S.blocks={};S.marks={}};
X.runDue=function(){if(S.eOff||document.hidden||!me())return;sb().rpc('ptt_run_due').then(function(){},function(){})};
function sweep(){var now=Date.now(),gone=[];S.msgs.forEach(function(m){if(m.expires_at&&new Date(m.expires_at).getTime()<=now)gone.push(m.id)});
  gone.forEach(function(id){var i=S.msgs.findIndex(function(x){return x.id===id});if(i>=0)S.msgs.splice(i,1);var n=P.nodes()[id];if(n&&n.parentNode)n.parentNode.removeChild(n)})}

/* ───────── 차단 ───────── */
X.blocked=function(u){return !!S.blocks[u]};
X.blockedEl=function(m){return h('div',{c:'msg','data-id':m.id},h('div',{c:'bd'},h('small',{s:'color:var(--mu)',t:'차단한 사용자의 글  '}),h('button',{c:'lnk',t:'보기',onclick:function(){S.unb[m.id]=1;P.repaint(m.id)}})))};
async function setBlock(u,v){await act(async function(){await rpc('ptt_block',{uid:u,v:v});if(v)S.blocks[u]=1;else delete S.blocks[u];note(v?'차단했어요. 이 사람의 글은 접혀 보이고 쪽지를 주고받을 수 없어요':'차단을 풀었어요');P.renderMain();P.renderMembers()})}
X.memberActs=function(d,u){
  if(S.eOff||u===me().id)return;
  d.appendChild(h('button',{c:'btn',t:'쪽지 보내기',onclick:function(){X.dmWith(u)}}));
  d.appendChild(X.blocked(u)?h('button',{c:'btn',t:'차단 풀기',onclick:function(){setBlock(u,false)}}):confirmBtn('차단','',function(){setBlock(u,true)}));
};

/* ───────── 글 위에 붙는 것들 ───────── */
function bodyText(m){var b=m.body||'',p=b.split('|'),t=b,u=p[1];
  if(p[0]==='join'&&u)t='👋 '+nameOf(u)+'님이 들어왔어요';
  else if(p[0]==='leave'&&u)t=nameOf(u)+'님이 나갔어요';
  else if(p[0]==='welcome'&&u)t='👋 '+nameOf(u)+'님, '+(S.cur&&S.cur.welcome?S.cur.welcome.replace(/\{이름\}/g,nameOf(u)):'환영해요')+'';
  return {t:t,u:/^(join|leave|welcome)$/.test(p[0])?u:null}}
X.sysEl=function(m){
  var x=bodyText(m);if(x.u&&!S.names[x.u])P.loadNames([x.u]).then(function(){P.repaint(m.id)});
  var el=h('div',{c:'msg sys','data-id':m.id},h('div',{c:'bd'},h('div',{c:'tx'},x.t),h('small',{c:'tm',t:fmt(m.created_at)})),
    P.can('messages')?h('div',{c:'acts'},confirmBtn('삭제','',function(){act(function(){return rpc('ptt_delete_msg',{mid:m.id})})})):null);
  return el};
X.tag=function(m){return m.expires_at?h('span',{c:'ed',title:fmt(m.expires_at),t:'⏳ '+fmt(m.expires_at)+'에 사라져요'}):null};
X.threadLine=function(m){
  if(S.view!=='chat'||m.thread_id)return null;var t=S.threads[m.id];if(!t||!t.cnt)return null;
  return h('button',{c:'thl',onclick:function(ev){ev.stopPropagation();X.openThread(m.id)}},'💬 '+t.cnt+'개의 답글 · '+fmt(t.last_at)+(t.archived?' · 보관됨':''))};
X.acts=function(m,acts){
  if(S.eOff)return;
  if(!m.thread_id&&S.view==='chat'&&S.ch&&S.ch.kind!=='forum')acts.appendChild(h('button',{t:'스레드',onclick:function(ev){ev.stopPropagation();X.openThread(m.id)}}));
  var on=!!S.marks[m.id];
  acts.appendChild(h('button',{t:on?'★ 저장됨':'☆ 저장','aria-label':on?'저장 해제':'글 저장',onclick:function(ev){ev.stopPropagation();act(async function(){await rpc('ptt_bookmark',{mid:m.id,v:!on});if(on)delete S.marks[m.id];else S.marks[m.id]=1;P.repaint(m.id)})}}));
  if(S.view==='chat'&&!m.thread_id&&S.ch){var after=m.id>S.lastRead;
    acts.appendChild(h('button',{t:after?'여기까지 읽음':'여기부터 안 읽음',onclick:function(ev){ev.stopPropagation();act(async function(){
      if(after){await rpc('ptt_mark_read',{cid:S.ch.id,mid:m.id});S.lastRead=m.id;S.holdRead=null}
      else{await rpc('ptt_mark_unread',{cid:S.ch.id,mid:m.id});S.lastRead=m.id-1;S.holdRead=S.ch.id}
      await P.loadUnread();P.renderRail();P.renderChans();P.renderMain()})}}))}
};

/* ───────── 스레드 ───────── */
X.loadThreads=async function(){
  var ch=S.ch;if(!ch){S.threads={};return}
  var r=await sb().from('ptt_threads').select('*').eq('channel_id',ch.id).order('last_at',{ascending:false}).limit(200);
  if(!S.ch||S.ch.id!==ch.id)return;var t={};(r.data||[]).forEach(function(x){t[x.root_id]=x});S.threads=t;
  var ids=Object.keys(t).filter(function(k){return !S.refs[k]});
  if(ids.length&&(ch.kind==='forum'||S.view==='threads')){var q=await sb().from('ptt_msgs').select('id,user_id,body,created_at').in('id',ids);(q.data||[]).forEach(function(m){S.refs[m.id]=m});await P.loadNames((q.data||[]).map(function(m){return m.user_id}))}
};
X.onThread=function(p){
  var t=p.new;if(!t||!t.root_id||!S.ch||t.channel_id!==S.ch.id)return;S.threads[t.root_id]=t;
  var done=function(){if(S.view==='chat'&&S.ch.kind==='forum')P.renderMain();else if(S.view==='chat')P.repaint(t.root_id);else if(S.view==='threads'||(S.view==='thread'&&S.thr&&S.thr.id===t.root_id))P.renderMain()};
  if(S.ch.kind==='forum'&&!S.refs[t.root_id])sb().from('ptt_msgs').select('id,user_id,body,created_at').eq('id',t.root_id).maybeSingle().then(function(r){if(r.data){S.refs[r.data.id]=r.data;return P.loadNames([r.data.user_id])}}).then(done,done);else done()};
X.openThread=async function(rootId){
  var q=await sb().from('ptt_msgs').select('*').eq('thread_id',rootId).order('id',{ascending:false}).limit(200),rows=(q.data||[]).reverse();
  var root=S.msgs.filter(function(x){return x.id===rootId})[0]||S.refs[rootId];
  if(!root||!root.channel_id){var r=await sb().from('ptt_msgs').select('*').eq('id',rootId).maybeSingle();root=r.data}
  if(!root){note('스레드를 열 수 없어요');return}
  var all=[root].concat(rows);await P.absorb(all);
  S.thr={id:rootId};S.view='thread';S.msgs=all;S.detached=false;S.reply=null;S.editing=null;S.thrEdit=false;S.tmrTray=false;P.setPane('chat');P.render();
  var b=$('msgs');if(b)b.scrollTop=b.scrollHeight};
X.closeThread=function(){S.thr=null;S.view='chat';P.openChan(S.ch.id)};
X.viewThread=function(m){
  var t=S.thr,root=S.msgs[0],th=S.threads[t.id]||null,name=(th&&th.name)||(root.body||'').slice(0,40)||'스레드',arch=!!(th&&th.archived),id=me().id;
  var mayEdit=root.user_id===id||(th&&th.created_by===id)||P.can('messages');
  m.appendChild(P.head(h('span',{c:'t',t:'🧵 '+name}),h('span',{c:'tp',t:'# '+S.ch.name}),
    mayEdit&&th?h('button',{c:'lnk',t:'이름·태그',onclick:function(){S.thrEdit=!S.thrEdit;P.renderMain()}}):null,
    mayEdit&&th?h('button',{c:'lnk',t:arch?'보관 풀기':'보관',onclick:function(){act(async function(){await rpc('ptt_thread_set',{rid:t.id,tarch:!arch});th.archived=!arch;P.renderMain()})}}):null,
    h('button',{c:'btn',t:S.ch.kind==='forum'?'목록으로':'채널로',onclick:X.closeThread})));
  if(S.thrEdit&&th){var f=h('form',{c:'row',s:'padding:8px 16px;background:var(--bg1)',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_thread_set',{rid:t.id,tname:f.elements.n.value,ttag:f.elements.g?f.elements.g.value:null});S.thrEdit=false})}},
      h('input',{type:'text',name:'n',maxlength:'60',v:th.name,'aria-label':'스레드 이름',s:'flex:1;min-width:120px;background:var(--bg4);border:0;border-radius:8px;padding:8px 10px'}),
      (S.ch.tags||[]).length?h('select',{name:'g','aria-label':'태그',s:'background:var(--bg4);border:0;border-radius:8px;padding:8px'},h('option',{value:'',t:'태그 없음'}),S.ch.tags.map(function(g){return h('option',{value:g,t:g,selected:th.tag===g})})):null,
      h('button',{c:'btn p',t:'저장'}));m.appendChild(f)}
  var box=h('div',{c:'msgs',id:'msgs'});P.nodesReset();
  S.msgs.forEach(function(x,i){box.appendChild(P.regNode(x.id,P.msgEl(x)));if(i===0)box.appendChild(h('div',{c:'dv',t:(th?th.cnt:S.msgs.length-1)+'개의 답글'+(th&&th.tag?' · #'+th.tag:'')}))});
  m.appendChild(box);m.appendChild(h('div',{c:'typ',id:'typ'}));
  var mm=S.members.filter(function(x){return x.user_id===id})[0],mu=!!(mm&&mm.muted_until&&new Date(mm.muted_until)>new Date()&&S.cur.role==='member');
  P.composer(m,!P.canSend(S.ch)||arch,mu,false,arch?'보관된 스레드예요':'스레드에 답하기')};
X.viewThreads=function(m){
  m.appendChild(P.head(h('span',{c:'t',t:'🧵 스레드'}),h('span',{c:'tp',t:'# '+S.ch.name}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';P.renderMain()}})));
  var pg=h('div',{c:'pg'}),list=Object.keys(S.threads).map(function(k){return S.threads[k]}).filter(function(t){return S.showArch||!t.archived}).sort(function(a,b){return new Date(b.last_at)-new Date(a.last_at)});
  pg.appendChild(h('label',null,h('input',{type:'checkbox',checked:!!S.showArch,onchange:function(e){S.showArch=e.target.checked;P.renderMain()}}),' 보관된 스레드도 보기'));
  if(!list.length)pg.appendChild(h('p',{t:'이 채널에는 스레드가 없어요. 글에 마우스를 올리고 "스레드"를 눌러 시작해요.',s:'color:var(--mu)'}));
  list.forEach(function(t){pg.appendChild(h('button',{c:'sr-item',onclick:function(){X.openThread(t.root_id)}},h('small',{t:(t.tag?'#'+t.tag+' · ':'')+t.cnt+'개의 답글 · '+fmt(t.last_at)+(t.archived?' · 보관됨':'')}),h('div',{t:t.name||'스레드'})))});
  m.appendChild(pg)};

/* ───────── 포럼 채널 ───────── */
X.viewForum=function(m){
  var c=S.ch;m.appendChild(P.head(h('span',{c:'t',t:'💬 '+c.name}),h('span',{c:'tp',t:c.topic||''}),h('button',{c:'lnk mbtn',t:'멤버',onclick:function(){P.setPane('members')}})));
  var pg=h('div',{c:'pg'});
  if(P.canSend(c)){var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var el=f.elements;if(!el.t.value.trim()||!el.b.value.trim()){note('제목과 내용을 적어 주세요');return}
      act(async function(){var mid=await rpc('ptt_forum_post',{cid:c.id,ttitle:el.t.value,tbody:el.b.value,ttag:el.g?el.g.value:null});await X.loadThreads();await X.openThread(mid)})}},
      h('h3',{t:'새 글 쓰기'}),h('input',{type:'text',name:'t',maxlength:'60',placeholder:'제목','aria-label':'글 제목'}),h('textarea',{name:'b',maxlength:'2000',rows:'3',placeholder:'내용','aria-label':'글 내용'}),
      h('div',{c:'row'},(c.tags||[]).length?h('select',{name:'g','aria-label':'태그',s:'flex:0 0 auto'},h('option',{value:'',t:'태그 없음'}),c.tags.map(function(g){return h('option',{value:g,t:g})})):null,h('button',{c:'btn p',t:'글 올리기'})));pg.appendChild(f)}
  var tags=c.tags||[];
  if(tags.length)pg.appendChild(h('div',{c:'row'},[''].concat(tags).map(function(g){return h('button',{c:'btn'+((S.forumTag||'')===g?' p':''),t:g?'#'+g:'전체',onclick:function(){S.forumTag=g;P.renderMain()}})})));
  pg.appendChild(h('label',null,h('input',{type:'checkbox',checked:!!S.showArch,onchange:function(e){S.showArch=e.target.checked;P.renderMain()}}),' 보관된 글도 보기'));
  var list=Object.keys(S.threads).map(function(k){return S.threads[k]}).filter(function(t){return (S.showArch||!t.archived)&&(!S.forumTag||t.tag===S.forumTag)}).sort(function(a,b){return new Date(b.last_at)-new Date(a.last_at)});
  if(!list.length)pg.appendChild(h('p',{t:'아직 글이 없어요.',s:'color:var(--mu)'}));
  list.forEach(function(t){var r=S.refs[t.root_id]||{};pg.appendChild(h('button',{c:'sr-item',onclick:function(){X.openThread(t.root_id)}},
    h('small',{t:(t.tag?'#'+t.tag+' · ':'')+(r.user_id?nameOf(r.user_id)+' · ':'')+t.cnt+'개의 답글 · '+fmt(t.last_at)+(t.archived?' · 보관됨':'')}),h('b',{t:t.name}),h('div',{t:(r.body||'').slice(0,120),s:'color:var(--mu)'})))});
  m.appendChild(pg)};
X.kindCard=function(c){
  if(S.eOff)return h('div',{s:'display:none'});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var tg=f.elements.g.value.split(/[,\n]+/).map(function(x){return x.trim()}).filter(Boolean);
    act(async function(){await rpc('ptt_set_chan_kind',{cid:c.id,ckind:f.elements.k.value,ctags:tg});await P.refreshChans();P.renderMain();note('저장했어요')})}},
    h('h3',{t:'채널 종류'}),h('p',{t:'포럼 채널은 글 하나가 스레드 하나로 열리는 게시판이에요. 글이 이미 있는 채널은 포럼으로 바꿀 수 없어요.'}),
    h('select',{name:'k','aria-label':'채널 종류'},h('option',{value:'text',t:'일반 채널',selected:c.kind!=='forum'}),h('option',{value:'forum',t:'포럼 채널',selected:c.kind==='forum'})),
    h('input',{type:'text',name:'g',maxlength:'200',v:(c.tags||[]).join(', '),placeholder:'포럼 태그 (쉼표로 나눠요, 10개까지)','aria-label':'포럼 태그'}),h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f};

/* ───────── 공지 구독 ───────── */
X.loadFollows=async function(){if(!S.cur||!P.can('channels')){S.follows=[];return}var sid=S.cur.id;try{var r=await rpc('ptt_follows_list',{sid:sid});if(S.cur&&S.cur.id===sid){S.follows=r||[];if(S.view==='chset')P.renderMain()}}catch(e){}};
X.followCard=function(c){
  if(S.eOff)return h('div',{s:'display:none'});
  var box=h('div',{c:'card'},h('h3',{t:'공지 구독'}));
  if(c.write_role==='admin'&&!c.private&&c.kind==='text'){
    box.appendChild(h('p',{t:'이 공지 채널을 다른 서버가 구독할 수 있게 열어요. 구독한 서버의 채널로 새 글이 복사돼요 (글자만, 사진·파일은 빼요).'}));
    box.appendChild(h('div',{c:'row'},h('button',{c:'btn'+(c.followable?' p':''),t:c.followable?'구독 열려 있음 (누르면 닫기)':'구독 열기',onclick:function(){act(async function(){await rpc('ptt_set_followable',{cid:c.id,v:!c.followable});await P.refreshChans();P.renderMain()})}})));
    if(c.followable){var code=h('input',{type:'text',readonly:true,v:c.id,'aria-label':'구독 코드',s:'font-family:monospace;font-size:12px'});box.appendChild(h('div',{c:'row'},code,h('button',{c:'btn',t:'코드 복사',onclick:function(){P.copyText(c.id)}})))}}
  else box.appendChild(h('p',{t:'구독을 열려면 글쓰기가 "관리자만"인 공개 공지 채널이어야 해요.'}));
  if(c.kind==='text'){var f=h('form',{c:'row',onsubmit:function(e){e.preventDefault();var v=f.elements.c.value.trim();if(!v)return;act(async function(){await rpc('ptt_follow',{src:v,dst:c.id});f.elements.c.value='';await X.loadFollows();note('구독했어요')})}},
      h('input',{type:'text',name:'c',placeholder:'구독할 공지 채널의 코드','aria-label':'구독할 채널 코드'}),h('button',{c:'btn p',t:'이 채널로 구독'}));box.appendChild(f)}
  (S.follows||[]).filter(function(x){return x.dst_channel===c.id}).forEach(function(x){box.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:x.src_server+' · #'+x.src_name}),confirmBtn('끊기','d',function(){act(async function(){await rpc('ptt_unfollow',{fid:x.id});await X.loadFollows()})})))});
  return box};

/* ───────── 예약 글 · 사라지는 글 ───────── */
X.timerBtn=function(dis){if(S.eOff)return null;return h('button',{c:'ib',type:'button',t:S.ttl?'⏳':'⏰',title:'예약 · 사라지는 글','aria-label':'예약과 사라지는 글',disabled:dis,onclick:function(){S.tmrTray=!S.tmrTray;P.renderMain();if(S.tmrTray)X.loadSched()}})};
X.loadSched=async function(){try{var r=await sb().from('ptt_scheduled').select('*').eq('status','pending').order('run_at');S.sched=r.data||[];if(S.tmrTray)P.renderMain()}catch(e){}};
X.timerTray=function(ta){
  var box=h('div',{c:'tray',s:'display:flex;flex-direction:column;gap:8px'}),dt=h('input',{type:'datetime-local','aria-label':'보낼 시간'});
  box.appendChild(h('div',{c:'row'},h('b',{t:'사라지는 글'}),h('select',{'aria-label':'사라지는 시간',onchange:function(e){S.ttl=+e.target.value;P.renderMain()}},
    [[0,'사라지지 않음'],[60,'1분 뒤'],[600,'10분 뒤'],[3600,'1시간 뒤'],[86400,'1일 뒤'],[604800,'7일 뒤']].map(function(o){return h('option',{value:String(o[0]),t:o[1],selected:S.ttl===o[0]})})),
    h('small',{t:'글자만 가능해요. 사진·파일은 사라지게 할 수 없어요.',s:'color:var(--mu)'})));
  box.appendChild(h('div',{c:'row'},h('b',{t:'예약'}),dt,h('button',{type:'button',c:'btn p',t:'이 글을 예약',onclick:function(){
    var v=ta.value.trim();if(!v){note('예약할 글을 먼저 써 주세요');return}if(!dt.value){note('보낼 시간을 골라 주세요');return}
    act(async function(){await rpc('ptt_schedule',{cid:S.ch.id,tbody:v,trun:new Date(dt.value).toISOString(),tttl:S.ttl||null,tid:(S.view==='thread'&&S.thr)?S.thr.id:null,tment:P.mentionsIn(v)});ta.value='';note('예약했어요');await X.loadSched();P.renderMain()})}})));
  var pend=(S.sched||[]).filter(function(x){return x.status==='pending'});
  if(pend.length)box.appendChild(h('div',null,h('small',{t:'예약한 글 '+pend.length+'개 (열려 있는 화면이 시간에 맞춰 보내요)',s:'color:var(--mu)'}),pend.map(function(x){return h('div',{c:'li',s:'margin-top:4px'},h('span',{c:'sp',t:fmt(x.run_at)+' · '+x.body.slice(0,40)}),h('button',{type:'button',c:'btn',t:'취소',onclick:function(){act(async function(){await rpc('ptt_unschedule',{sid:x.id});await X.loadSched()})}}))})));
  return box};

/* ───────── 받은함 ───────── */
X.openInbox=async function(tab){S.dmMode=false;S.inb={tab:tab||'mention',items:[],loading:true,q:''};S.view='inbox';P.setPane('chat');P.render();await X.loadInbox()};
X.loadInbox=async function(){var i=S.inb;if(!i)return;var tab=i.tab;
  try{var r=await rpc('ptt_inbox',{sid:S.cur?S.cur.id:null,kind:tab,lim:60});if(S.inb!==i||i.tab!==tab)return;i.items=r||[];await P.loadNames(i.items.map(function(x){return x.user_id}))}catch(e){i.items=[];note(P.errText(e))}
  i.loading=false;if(S.view==='inbox')P.renderMain()};
X.viewInbox=function(m){
  var i=S.inb;m.appendChild(P.head(h('span',{c:'t',t:'받은함'}),h('span',{c:'tp',t:S.cur?S.cur.name:''}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';P.renderMain()}})));
  var pg=h('div',{c:'pg'}),tabs=[['mention','나를 멘션'],['reply','내 글의 답글'],['saved','저장한 글'],['mine','내가 쓴 글']];
  pg.appendChild(h('div',{c:'row'},tabs.map(function(t){return h('button',{c:'btn'+(i.tab===t[0]?' p':''),t:t[1],onclick:function(){i.tab=t[0];i.items=[];i.loading=true;P.renderMain();X.loadInbox()}})})));
  if(i.tab==='mine'){pg.appendChild(h('input',{type:'search',placeholder:'내 글에서 찾기','aria-label':'내 글에서 찾기',v:i.q||'',s:'background:var(--bg4);border:0;border-radius:8px;padding:10px 12px;max-width:560px',oninput:function(e){i.q=e.target.value;var l=$('inl');if(l){l.parentNode.replaceChild(list(),l)}}}))}
  function list(){var q=(i.q||'').toLowerCase(),box=h('div',{id:'inl',s:'display:flex;flex-direction:column;gap:8px'}),its=i.items.filter(function(x){return !q||(x.body||'').toLowerCase().indexOf(q)>=0});
    if(i.loading)box.appendChild(h('p',{t:'불러오는 중…',s:'color:var(--mu)'}));else if(!its.length)box.appendChild(h('p',{t:{mention:'나를 멘션한 글이 없어요.',reply:'내 글에 달린 답글이 없어요.',saved:'저장한 글이 없어요. 글에 마우스를 올리고 "☆ 저장"을 눌러요.',mine:'쓴 글이 없어요.'}[i.tab],s:'color:var(--mu)'}));
    its.forEach(function(x){var sv=S.servers.filter(function(s){return s.id===x.server_id})[0],ch=S.cur&&S.cur.id===x.server_id?S.chans.filter(function(c){return c.id===x.channel_id})[0]:null;
      box.appendChild(h('div',{c:'row',s:'align-items:stretch'},h('button',{c:'sr-item',s:'flex:1',onclick:function(){X.go(x)}},h('small',{t:(sv?sv.name+' · ':'')+(ch?'#'+ch.name+' · ':'')+nameOf(x.user_id)+' · '+fmt(x.created_at)}),h('div',{t:(x.body||(x.kind==='sticker'?'[스티커]':'[사진·파일]')).slice(0,200)})),
        i.tab==='saved'?h('button',{c:'btn',t:'해제',onclick:function(){act(async function(){await rpc('ptt_bookmark',{mid:x.id,v:false});delete S.marks[x.id];i.items=i.items.filter(function(y){return y.id!==x.id});P.renderMain()})}}):null))});
    return box}
  pg.appendChild(list());m.appendChild(pg)};
X.go=async function(x){
  if(!S.servers.some(function(s){return s.id===x.server_id}))return;S.pane='chat';
  if(!S.cur||S.cur.id!==x.server_id||S.dmMode)await P.openServer(x.server_id,x.channel_id);
  await P.openChan(x.channel_id,x.thread_id?null:x.id,true);if(x.thread_id)X.openThread(x.thread_id)};

/* ───────── 쪽지(DM) ───────── */
function dmName(d){if(d.kind==='group')return d.name||'그룹';var o=(d.members||[]).filter(function(u){return u!==me().id})[0];return o?nameOf(o):'알 수 없음'}
X.dmBtn=function(){if(S.eOff)return null;var n=S.dms.reduce(function(a,d){return a+(d.unread||0)},0);
  return h('button',{c:'sv'+(S.dmMode?' on':''),s:'background:var(--bg4);color:var(--tx);font-size:22px',title:'쪽지','aria-label':'쪽지',onclick:X.openDmMode},'💬',n?h('span',{c:'bd',t:String(Math.min(n,99))}):null)};
X.openDmMode=async function(){S.dmMode=true;S.view='chat';S.pane='list';S.dmView=S.dm?'':'friends';P.render();await Promise.all([X.loadDms(),X.loadFriends()]);P.render()};
X.loadDms=async function(){var r;try{r=await rpc('ptt_dm_list')}catch(e){return}S.dms=r||[];var ids=[];S.dms.forEach(function(d){ids=ids.concat(d.members||[])});await P.loadNames(ids);P.renderRail();if(S.dmMode)P.renderChans()};
X.loadFriends=async function(){var id=me().id,r=await sb().from('friendships').select('requester_id,addressee_id,status').or('requester_id.eq.'+id+',addressee_id.eq.'+id).eq('status','accepted'),ids=[];
  (r.data||[]).forEach(function(x){var o=x.requester_id===id?x.addressee_id:x.requester_id;if(ids.indexOf(o)<0)ids.push(o)});S.friends=ids;await P.loadNames(ids)};
X.dmWith=async function(u){await act(async function(){var id=await rpc('ptt_dm_open',{uid:u});await X.loadDms();await X.openDm(id)})};
X.openDm=async function(id){
  S.dmMode=true;S.dm=id;S.dmView='';S.pane='chat';
  var q=await sb().from('ptt_dm_msgs').select('*').eq('dm_id',id).order('id',{ascending:false}).limit(60);if(S.dm!==id)return;S.dmMsgs=(q.data||[]).reverse();
  await P.loadNames(S.dmMsgs.map(function(x){return x.user_id}));P.render();var b=$('dmsgs');if(b)b.scrollTop=b.scrollHeight;dmRead()};
function dmRead(){var last=S.dmMsgs.length?S.dmMsgs[S.dmMsgs.length-1].id:0,d=S.dms.filter(function(x){return x.id===S.dm})[0];if(!last)return;
  if(d&&d.unread){d.unread=0;P.renderRail();P.renderChans()}sb().rpc('ptt_dm_read',{did:S.dm,mid:last}).then(function(){},function(){})}
X.onDmIns=function(p){
  var m=p.new;if(!m)return;
  if(S.dmMode&&S.dm===m.dm_id){if(S.dmMsgs.some(function(x){return x.id===m.id}))return;S.dmMsgs.push(m);P.loadNames([m.user_id]).then(function(){var b=$('dmsgs');if(b){var near=b.scrollHeight-b.scrollTop-b.clientHeight<140;b.appendChild(dmMsgEl(m));if(near||m.user_id===me().id)b.scrollTop=b.scrollHeight}if(m.user_id!==me().id&&!document.hidden)dmRead()});return}
  clearTimeout(dmTm);dmTm=setTimeout(X.loadDms,300);
  if(m.user_id===me().id||X.blocked(m.user_id)||P.myStatus()==='dnd')return;
  if(P.lsGet('ptt_snd')==='1')P.beep();
  if((document.hidden||!document.hasFocus())&&window.Notification&&Notification.permission==='granted'&&P.lsGet('ptt_nl')!=='0'){P.loadNames([m.user_id]).then(function(){try{var n=new Notification('쪽지 · '+nameOf(m.user_id),{body:m.body.slice(0,100),tag:'dm-'+m.dm_id});n.onclick=function(){window.focus();n.close();X.openDm(m.dm_id)}}catch(e){}})}};
X.dmPanel=function(p){
  p.appendChild(h('div',{c:'top'},h('span',{t:'쪽지'}),h('span',{s:'display:flex;gap:2px'},
    h('button',{c:'lnk',t:'친구',onclick:function(){S.dm=null;S.dmView='friends';P.setPane('chat');P.renderChans();P.renderMain()}}),
    h('button',{c:'lnk',t:'＋그룹',onclick:function(){S.dm=null;S.dmView='group';P.setPane('chat');P.renderChans();P.renderMain()}}))));
  var box=h('div',{c:'chs'});
  S.dms.forEach(function(d){var on=S.dm===d.id;box.appendChild(h('button',{c:'ch'+(on?' on':'')+(d.unread&&!on?' un':''),onclick:function(){X.openDm(d.id)}},h('span',{c:'g',t:d.kind==='group'?'👥':'💬'}),h('span',{c:'n',t:dmName(d)}),d.unread&&!on?h('span',{c:'b',t:String(Math.min(d.unread,99))}):null))});
  if(!S.dms.length)box.appendChild(h('div',{c:'cat',t:'아직 쪽지가 없어요'}));
  p.appendChild(box);p.appendChild(h('div',{c:'mfoot'},'© 2026 Frenchfries777 CC BY-NC-ND 4.0',h('br'),'Created by Frenchfries777'));
  p.appendChild(h('div',{c:'me'},P.avatar(me().id,'s'),h('div',{c:'nm'},h('b',{t:nameOf(me().id)}),h('i',{t:'쪽지'}))))};
function dmMsgEl(x){
  var mine=x.user_id===me().id,rp=x.reply_to&&S.dmMsgs.filter(function(y){return y.id===x.reply_to})[0],cp=null;
  var el=h('div',{c:'msg','data-id':'d'+x.id},P.avatar(x.user_id),h('div',{c:'bd'},
    h('div',{c:'hdr'},h('span',{c:'who',t:nameOf(x.user_id)}),h('span',{c:'tm',t:fmt(x.created_at)})),
    rp?h('div',{c:'rp'},h('span',{t:'↩ '+nameOf(rp.user_id)+': '+rp.body.slice(0,60)})):null,h('div',{c:'tx'},P.rich(x.body,[]))),
    h('div',{c:'acts'},h('button',{t:'답장',onclick:function(ev){ev.stopPropagation();S.dmReply=x;P.renderMain();var i=$('inp');i&&i.focus()}}),
      mine?confirmBtn('삭제','',function(){act(async function(){await rpc('ptt_dm_delete_msg',{mid:x.id});S.dmMsgs=S.dmMsgs.filter(function(y){return y.id!==x.id});if(el.parentNode)el.parentNode.removeChild(el)})}):null));
  el.addEventListener('click',function(e){if(!e.target.closest('a,button'))el.classList.toggle('sel')});return el}
X.viewDm=function(m){
  var v=S.dmView;
  if(S.dm&&!v){var d=S.dms.filter(function(x){return x.id===S.dm})[0];if(!d){S.dm=null;v='friends'}else return dmChat(m,d)}
  if(v==='group')return dmGroup(m);
  m.appendChild(P.head(h('span',{c:'t',t:'친구'}),h('span',{c:'tp',t:'친구는 계정 메뉴의 👥에서 추가해요'})));
  var pg=h('div',{c:'pg'}),c=h('div',{c:'card'},h('h3',{t:'친구 '+(S.friends||[]).length+'명'}),h('p',{t:'같은 서버에 있거나 친구인 사람에게 쪽지를 보낼 수 있어요. 서로 차단한 사이에는 보낼 수 없어요.'}));
  (S.friends||[]).forEach(function(u){c.appendChild(h('div',{c:'li'},P.avatar(u,'s'),h('span',{c:'sp',t:nameOf(u)}),h('button',{c:'btn p',t:'쪽지',onclick:function(){X.dmWith(u)}}),X.blocked(u)?h('button',{c:'btn',t:'차단 풀기',onclick:function(){setBlock(u,false)}}):null))});
  if(!(S.friends||[]).length)c.appendChild(h('p',{t:'아직 친구가 없어요. 서버 멤버 목록에서 사람을 눌러 쪽지를 보낼 수도 있어요.'}));
  pg.appendChild(c);
  var bl=Object.keys(S.blocks);if(bl.length){var bc=h('div',{c:'card'},h('h3',{t:'차단한 사람 '+bl.length+'명'}));P.loadNames(bl);bl.forEach(function(u){bc.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:nameOf(u)}),h('button',{c:'btn',t:'차단 풀기',onclick:function(){setBlock(u,false)}})))});pg.appendChild(bc)}
  m.appendChild(pg)};
function dmGroup(m){
  m.appendChild(P.head(h('span',{c:'t',t:'그룹 쪽지 만들기'})));var pg=h('div',{c:'pg'}),ids=(S.friends||[]).slice();
  (S.members||[]).forEach(function(x){if(x.user_id!==me().id&&ids.indexOf(x.user_id)<0)ids.push(x.user_id)});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var u=ids.filter(function(k){return f.elements['u'+k]&&f.elements['u'+k].checked});
      act(async function(){var id=await rpc('ptt_dm_group',{uids:u,gname:f.elements.n.value});await X.loadDms();await X.openDm(id)})}},
    h('h3',{t:'그룹 만들기'}),h('p',{t:'친구와 지금 보고 있는 서버의 멤버 가운데 2~9명을 골라요. 나를 포함해 최대 10명이에요.'}),h('input',{type:'text',name:'n',maxlength:'30',placeholder:'그룹 이름','aria-label':'그룹 이름'}),
    ids.map(function(u){return h('label',null,h('input',{type:'checkbox',name:'u'+u}),' '+nameOf(u))}),h('div',{c:'row'},h('button',{c:'btn p',t:'만들기'})));
  pg.appendChild(f);m.appendChild(pg)}
function dmChat(m,d){
  var grp=d.kind==='group';
  m.appendChild(P.head(h('span',{c:'t',t:(grp?'👥 ':'💬 ')+dmName(d)}),h('span',{c:'tp',t:grp?(d.members||[]).map(nameOf).join(', '):''}),
    confirmBtn('나가기','',function(){act(async function(){await rpc('ptt_dm_leave',{did:d.id});S.dm=null;S.dmView='friends';await X.loadDms();P.render()})})));
  var box=h('div',{c:'msgs',id:'dmsgs'});S.dmMsgs.forEach(function(x){box.appendChild(dmMsgEl(x))});m.appendChild(box);
  var cmp=h('div',{c:'cmp'});
  if(S.dmReply){cmp.appendChild(h('div',{c:'bar'},h('span',{t:'↩ '+nameOf(S.dmReply.user_id)+': '+S.dmReply.body.slice(0,80)}),h('button',{c:'lnk',t:'✕','aria-label':'답장 취소',onclick:function(){S.dmReply=null;P.renderMain()}})))}
  var ta=h('textarea',{id:'inp',rows:'1',maxlength:'2000','aria-label':'쪽지 쓰기',placeholder:dmName(d)+'에게 쪽지 보내기'});
  ta.addEventListener('input',function(){ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,140)+'px'});
  ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sendDm(ta)}});
  cmp.appendChild(h('div',{c:'cin'},ta,h('button',{c:'ib',type:'button',t:'➤','aria-label':'보내기',onclick:function(){sendDm(ta)}})));m.appendChild(cmp)}
async function sendDm(ta){
  var b=ta.value.trim();if(!b||!S.dm)return;ta.disabled=true;var did=S.dm;
  var id=await act(function(){return rpc('ptt_dm_send',{did:did,tbody:b,rto:S.dmReply?S.dmReply.id:null})});ta.disabled=false;
  if(id){ta.value='';ta.style.height='auto';S.dmReply=null;if(!S.dmMsgs.some(function(x){return x.id===id})){var row={id:id,dm_id:did,user_id:me().id,body:b,created_at:new Date().toISOString()};S.dmMsgs.push(row);P.renderMain();var bx=$('dmsgs');if(bx)bx.scrollTop=bx.scrollHeight}clearTimeout(dmTm);dmTm=setTimeout(X.loadDms,300)}
  var i=$('inp');i&&i.focus()}

return X;
};
