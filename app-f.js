/* Patatas F — 서버 관리: 상단 공지·긴급 잠금·신규 멤버 제한·가입 승인·자동 환영/역할·입장 퇴장 글·규칙 다시 동의·서버별 프로필 사진·
   서버 템플릿·정리 도구·저장 용량·통계·채널 접기/즐겨찾기/내 순서·멤버 검색·일괄 역할.
   app.js 가 도구 상자(P)를 넘겨 주면 화면 조각을 돌려줘요. app.js 보다 먼저 불러와요. */
window.PXF=function(P){
'use strict';
var h=P.h,S=P.S,rpc=P.rpc,act=P.act,note=P.note,nameOf=P.nameOf,confirmBtn=P.confirmBtn,fmt=P.fmt;
function sb(){return P.sb()}
function me(){return P.me()}
var F={},lockT=0;
S.f={reqs:[],tpls:[],stats:null,store:null,edit:false,mq:'',ms:'status',pref:{}};

/* ───────── 시작 ───────── */
F.start=async function(){
  S.fOff=false;S.f.pref={};
  try{var r=await sb().from('ptt_chan_pref').select('channel_id,fav,pos');
    if(r.error)S.fOff=true;else(r.data||[]).forEach(function(x){S.f.pref[x.channel_id]=x})}catch(e){S.fOff=true}   // F묶음 SQL을 아직 안 돌렸으면 새 버튼을 숨겨요
};
F.stop=function(){S.f.pref={};S.f.reqs=[];S.f.tpls=[];S.f.stats=null;S.f.store=null;S.f.edit=false;S.f.tplDone=false};

/* ───────── 글쓰기 막힘 · 상단 띠 ───────── */
F.blockReason=function(){
  var s=S.cur;if(!s||S.fOff||P.myRole()!=='member')return null;
  if(s.locked)return '🔒 긴급 잠금 중이라 지금은 글을 쓸 수 없어요';
  var mm=P.memberOf(me().id);
  if(s.newbie_min>0&&mm&&mm.joined_at){var left=new Date(mm.joined_at).getTime()+s.newbie_min*60000-Date.now();
    if(left>0){clearTimeout(lockT);lockT=setTimeout(P.renderMain,Math.min(left,60000)+400);return '새로 들어온 멤버는 '+Math.ceil(left/60000)+'분 뒤에 글을 쓸 수 있어요'}}
  return null};
F.banner=function(){
  var s=S.cur;if(!s||S.fOff)return null;var els=[];
  if(s.locked)els.push(h('div',{c:'bnn lk',t:'🔒 긴급 잠금 중이에요. 관리자 외에는 글을 쓸 수 없어요.'}));
  if(s.notice){var key='ptt_nt_'+s.id,tag=s.notice_at||'x';
    if(P.lsGet(key)!==tag)els.push(h('div',{c:'bnn'},h('span',{t:'📣 '+s.notice}),h('button',{c:'lnk',t:'✕','aria-label':'공지 닫기',onclick:function(){P.lsSet(key,tag);P.renderMain()}})))}
  return els.length?h('div',{c:'bnns'},els):null};

/* ───────── 채널 목록: 접기 · 즐겨찾기 · 내 순서 ───────── */
function shut(){try{return JSON.parse(P.lsGet('ptt_col_'+S.cur.id)||'[]')}catch(e){return []}}
function ordered(list){
  if(S.fOff)return list;
  return list.map(function(c,i){return {c:c,i:i}}).sort(function(a,b){var pa=(S.f.pref[a.c.id]||{}).pos,pb=(S.f.pref[b.c.id]||{}).pos;return (pa==null?1e6+a.i:pa)-(pb==null?1e6+b.i:pb)}).map(function(x){return x.c})}
function catsOf(){var l=[];S.chans.forEach(function(c){if(l.indexOf(c.cat)<0)l.push(c.cat)});return l}
function setFav(c,v){act(async function(){await rpc('ptt_pref_fav',{cid:c.id,v:v});(S.f.pref[c.id]=S.f.pref[c.id]||{channel_id:c.id}).fav=v;P.renderChans()})}
function move(c,d){
  var l=ordered(S.chans.filter(function(x){return x.cat===c.cat})),i=l.indexOf(c),j=i+d;if(j<0||j>=l.length)return;
  var t=l[i];l[i]=l[j];l[j]=t;var all=[];
  catsOf().forEach(function(k){(k===c.cat?l:ordered(S.chans.filter(function(x){return x.cat===k}))).forEach(function(x){all.push(x)})});
  all.forEach(function(x,n){(S.f.pref[x.id]=S.f.pref[x.id]||{channel_id:x.id,fav:false}).pos=n});
  P.renderChans();act(function(){return rpc('ptt_pref_order',{cids:all.map(function(x){return x.id})})})}
function editRow(c){
  var fav=!!(S.f.pref[c.id]||{}).fav;
  return h('div',{c:'ch ed'},h('span',{c:'g',t:c.private?'🔒':'#'}),h('span',{c:'n',t:c.name}),
    h('button',{c:'lnk',t:fav?'★':'☆','aria-label':c.name+' 즐겨찾기',onclick:function(){setFav(c,!fav)}}),
    h('button',{c:'lnk',t:'▲','aria-label':c.name+' 위로',onclick:function(){move(c,-1)}}),h('button',{c:'lnk',t:'▼','aria-label':c.name+' 아래로',onclick:function(){move(c,1)}}))}
F.chanList=function(box,chanBtn,cats){
  var col=shut(),ed=!S.fOff&&S.f.edit,row=function(c){return ed?editRow(c):chanBtn(c)};
  var favs=S.fOff?[]:ordered(S.chans).filter(function(c){return (S.f.pref[c.id]||{}).fav});
  if(favs.length){box.appendChild(h('div',{c:'cat'},h('span',{t:'⭐ 즐겨찾기'})));favs.forEach(function(c){box.appendChild(row(c))})}
  cats.forEach(function(k){
    var closed=!ed&&col.indexOf(k)>=0,toggle=function(){var l=shut(),i=l.indexOf(k);if(i>=0)l.splice(i,1);else l.push(k);P.lsSet('ptt_col_'+S.cur.id,JSON.stringify(l));P.renderChans()};
    box.appendChild(h('div',{c:'cat fold',role:'button',tabindex:'0','aria-expanded':closed?'false':'true',onclick:toggle,onkeydown:function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}}},h('span',{t:(closed?'▸ ':'▾ ')+k})));
    ordered(S.chans.filter(function(c){return c.cat===k})).forEach(function(c){
      var on=S.ch&&S.ch.id===c.id&&S.view!=='home',un=(S.unread[c.id]||{}).u;if(closed&&!on&&!un)return;box.appendChild(row(c))})});
  if(!S.fOff)box.appendChild(h('button',{c:'lnk',s:'margin:6px 8px;font-size:12px',t:ed?'정렬 끝내기':'채널 순서·즐겨찾기',onclick:function(){S.f.edit=!S.f.edit;P.renderChans()}}))};

/* ───────── 멤버 검색 · 정렬 ───────── */
F.memberTools=function(p){
  var inp=h('input',{id:'mq',type:'search',placeholder:'멤버 찾기',v:S.f.mq,'aria-label':'멤버 검색',oninput:function(e){S.f.mq=e.target.value;P.renderMembers();var n=document.getElementById('mq');if(n){n.focus();try{n.setSelectionRange(n.value.length,n.value.length)}catch(er){}}}});
  var sel=h('select',{'aria-label':'멤버 정렬',onchange:function(e){S.f.ms=e.target.value;P.renderMembers()}},[['status','접속순'],['name','이름순'],['join','가입순']].map(function(o){return h('option',{value:o[0],t:o[1],selected:S.f.ms===o[0]})}));
  p.appendChild(h('div',{c:'mtl'},inp,sel))};
F.sortMembers=function(l){
  var q=S.f.mq.trim().toLowerCase();
  if(q)l=l.filter(function(m){return nameOf(m.user_id).toLowerCase().indexOf(q)>=0||P.userOf(m.user_id).toLowerCase().indexOf(q)>=0});
  var on=function(m){return P.statusOf(m.user_id)?1:0},nm=function(a,b){return nameOf(a.user_id).localeCompare(nameOf(b.user_id))};
  l.sort(S.f.ms==='join'?function(a,b){return new Date(a.joined_at)-new Date(b.joined_at)}:S.f.ms==='name'?nm:function(a,b){return on(b)-on(a)||nm(a,b)});
  return l};

/* ───────── 가입 신청 ───────── */
F.joined=function(r,info){   // ptt_join 이 null 이면 승인 대기
  if(r)return true;
  if(info)info.pending=true;note('가입 신청을 보냈어요. 관리자가 승인하면 들어갈 수 있어요');return false};

/* ───────── 서버 설정 카드 ───────── */
F.loadSettings=async function(){
  if(S.fOff||!S.cur||!P.isAdmin())return;var sid=S.cur.id;
  var a=await Promise.all([rpc('ptt_join_list',{sid:sid}).catch(function(){return []}),rpc('ptt_stats',{sid:sid}).catch(function(){return null}),
    rpc('ptt_storage',{sid:sid}).catch(function(){return []}),sb().from('ptt_templates').select('id,name,shared,created_at').order('created_at',{ascending:false})]);
  if(!S.cur||S.cur.id!==sid)return;
  S.f.reqs=a[0]||[];S.f.stats=a[1];S.f.store=a[2]||[];S.f.tpls=(a[3].data||[]);
  await P.loadNames(S.f.reqs.map(function(x){return x.user_id}).concat(((S.f.stats||{}).users||[]).map(function(x){return x.u})));
  if(S.view==='server')P.renderMain()};
F.loadTpls=async function(){
  if(S.fOff)return;S.f.tplDone=true;var r=await sb().from('ptt_templates').select('id,name,shared,created_at').order('created_at',{ascending:false});S.f.tpls=r.data||[];if(S.view==='home'&&!S.dmMode)P.renderMain()};

function card(title,desc){return h('div',{c:'card'},h('h3',{t:title}),desc?h('p',{t:desc}):null)}
function chk(name,label,on){return h('label',null,h('input',{type:'checkbox',name:name,checked:!!on}),' '+label)}

function noticeCard(){
  var s=S.cur,f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_set_notice',{sid:s.id,txt:f.elements.n.value});await P.loadServers();P.render();note('저장했어요')})}},
    h('h3',{t:'상단 공지'}),h('p',{t:'모든 멤버의 채널 위쪽에 한 줄로 떠요. 멤버는 닫을 수 있고, 내용을 바꾸면 다시 떠요. 비우면 사라져요.'}),
    h('input',{type:'text',name:'n',maxlength:'200',v:s.notice||'',placeholder:'공지 (200자)','aria-label':'상단 공지'}),h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function lockCard(){
  var s=S.cur,c=card('긴급 잠금','켜면 관리자 외에는 글을 쓸 수 없고 새로 들어올 수도 없어요. 서버가 공격받을 때 쓰세요.');
  c.appendChild(h('div',{c:'row'},h('button',{c:'btn'+(s.locked?' d':''),t:s.locked?'🔒 잠금 중 (눌러서 풀기)':'잠그기',onclick:function(){act(async function(){await rpc('ptt_set_lock',{sid:s.id,v:!s.locked});await P.loadServers();P.render()})}})));
  return c}
function accessCard(){
  var s=S.cur,f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_set_access',{sid:s.id,nmin:+f.elements.m.value||0,approval:f.elements.a.checked});await P.loadServers();P.renderMain();note('저장했어요')})}},
    h('h3',{t:'새 멤버 제한 · 가입 승인'}),h('p',{t:'새로 들어온 멤버는 정한 시간이 지나야 글을 쓸 수 있어요 (0이면 바로). 가입 승인을 켜면 초대 링크로 들어와도 관리자가 승인해야 해요.'}),
    h('div',{c:'row'},h('input',{type:'number',name:'m',min:'0',max:'10080',v:String(s.newbie_min||0),'aria-label':'글쓰기까지 기다릴 분',s:'width:90px;background:var(--bg4);border:0;border-radius:8px;padding:10px'}),h('span',{t:'분 뒤부터 글쓰기'})),
    chk('a','가입은 관리자가 승인해야 해요',s.join_approval),h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function requestCard(){
  var s=S.cur,c=card('가입 신청 '+S.f.reqs.length+'명','승인하면 바로 멤버가 돼요.');
  if(!S.f.reqs.length)c.appendChild(h('p',{t:'기다리는 신청이 없어요.'}));
  S.f.reqs.forEach(function(r){c.appendChild(h('div',{c:'li'},P.avatar(r.user_id,'s'),h('span',{c:'sp',t:nameOf(r.user_id)}),
    h('button',{c:'btn p',t:'승인',onclick:function(){act(async function(){await rpc('ptt_join_decide',{sid:s.id,uid:r.user_id,ok:true});S.f.reqs=S.f.reqs.filter(function(x){return x!==r});P.renderMain()})}}),
    h('button',{c:'btn',t:'거절',onclick:function(){act(async function(){await rpc('ptt_join_decide',{sid:s.id,uid:r.user_id,ok:false});S.f.reqs=S.f.reqs.filter(function(x){return x!==r});P.renderMain()})}})))});
  return c}
function welcomeCard(){
  var s=S.cur,txt=S.chans.filter(function(c){return c.kind!=='forum'});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var el=f.elements;act(async function(){await rpc('ptt_set_welcome',{sid:s.id,wch:el.c.value||null,wauto:el.w.checked,jmsg:el.j.checked,lmsg:el.l.checked,arole:el.r.value||null});await P.loadServers();P.renderMain();note('저장했어요')})}},
    h('h3',{t:'자동 환영 · 역할 · 입장/퇴장 글'}),h('p',{t:'새 멤버가 들어오면 고른 채널에 글을 남기고, 고른 역할을 자동으로 줘요. 환영 인사 글은 위 "서버 소개·환영·규칙"의 환영 인사 내용이에요.'}),
    h('select',{name:'c','aria-label':'글을 남길 채널'},h('option',{value:'',t:'글 남기지 않음'}),txt.map(function(c){return h('option',{value:c.id,t:'# '+c.name,selected:s.welcome_ch===c.id})})),
    chk('w','환영 인사를 자동으로 남겨요',s.welcome_auto),chk('j','"○○님이 들어왔어요" 글을 남겨요 (환영 인사가 꺼져 있을 때)',s.join_msg),chk('l','"○○님이 나갔어요" 글을 남겨요',s.leave_msg),
    h('select',{name:'r','aria-label':'자동으로 줄 역할'},h('option',{value:'',t:'자동 역할 없음'}),S.roles.map(function(r){return h('option',{value:r.id,t:r.name,selected:s.auto_role===r.id})})),
    h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function rulesCard(){
  var s=S.cur,c=card('규칙 다시 동의','규칙 글을 바꾸면 (규칙 동의를 켠 서버는) 자동으로 모두에게 다시 동의를 받아요. 글은 그대로 두고 다시 받고 싶을 때 눌러요.');
  c.appendChild(h('div',{c:'row'},confirmBtn('모두에게 다시 동의 받기','',function(){act(async function(){await rpc('ptt_rules_reset',{sid:s.id});await P.loadServers();note('다시 동의를 요청했어요')})})));
  return c}
function avatarCard(){
  var s=S.cur,mm=P.memberOf(me().id)||{},fi=h('input',{type:'file',accept:'image/*','aria-label':'이 서버에서 쓸 프로필 사진',s:'flex:1;min-width:0'});
  var c=card('이 서버에서 쓸 프로필 사진','이 서버 안에서만 보여요. 128px로 줄여 저장해요. 사진은 2MB까지예요.');
  c.appendChild(h('div',{c:'row'},mm.avatar_path?h('img',{src:P.pubUrl(mm.avatar_path),alt:'',s:'height:36px;width:36px;border-radius:50%;object-fit:cover'}):null,fi,
    h('button',{c:'btn p',t:'올리기',onclick:function(){var file=fi.files&&fi.files[0];if(!file){note('사진을 골라 주세요');return}
      act(async function(){var b=await P.shrink(file,128,0),ext={'image/webp':'webp','image/png':'png','image/jpeg':'jpg','image/gif':'gif'}[b.type];if(!ext)throw new Error('mime');
        var path=s.id+'/avatar/'+me().id+'-'+P.uuid().slice(0,8)+'.'+ext,u=await sb().storage.from('ptt').upload(path,b,{contentType:b.type,upsert:false,cacheControl:'31536000'});if(u.error)throw u.error;
        var old;try{old=await rpc('ptt_set_avatar',{sid:s.id,spath:path})}catch(er){P.dropFile(path);throw er}P.dropFile(old);mm.avatar_path=path;P.render()})}}),
    mm.avatar_path?confirmBtn('지우기','d',function(){act(async function(){P.dropFile(await rpc('ptt_set_avatar',{sid:s.id,spath:null}));mm.avatar_path=null;P.render()})}):null));
  return c}
function templateCard(){
  var s=S.cur,f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var n=f.elements.n.value.trim();if(!n)return;act(async function(){await rpc('ptt_template_save',{sid:s.id,tname:n});f.elements.n.value='';await F.loadSettings();note('템플릿으로 저장했어요')})}},
    h('h3',{t:'서버 템플릿'}),h('p',{t:'지금 서버의 채널·분류·역할·소개·규칙을 틀로 저장해요 (멤버와 글은 빼고, 비공개 채널도 빼요). 홈 화면에서 이 틀로 새 서버를 만들 수 있어요. 10개까지예요.'}),
    h('div',{c:'row'},h('input',{type:'text',name:'n',maxlength:'30',placeholder:'템플릿 이름','aria-label':'템플릿 이름'}),h('button',{c:'btn p',t:'저장'})));
  S.f.tpls.forEach(function(t){f.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:t.name+(t.shared?' · 공유 중':'')}),
    h('button',{c:'btn',t:t.shared?'공유 끄기':'공유',onclick:function(){act(async function(){await rpc('ptt_template_share',{tid:t.id,v:!t.shared});t.shared=!t.shared;P.renderMain()})}}),
    confirmBtn('삭제','d',function(){act(async function(){await rpc('ptt_template_delete',{tid:t.id});S.f.tpls=S.f.tpls.filter(function(x){return x!==t});P.renderMain()})})))});
  return f}
function purgeCard(){
  var s=S.cur,f=h('form',{c:'card',onsubmit:function(e){e.preventDefault()}},h('h3',{t:'글 정리'}),
    h('p',{t:'조건에 맞는 글을 한꺼번에 지워요 (한 번에 1000개까지, 고정한 글과 시스템 글은 빼요. 관리자의 글은 서버 주인만 지울 수 있어요). 조건을 하나 이상 골라 주세요.'}),
    h('select',{name:'c','aria-label':'채널'},h('option',{value:'',t:'모든 채널'}),S.chans.map(function(c){return h('option',{value:c.id,t:'# '+c.name})})),
    h('select',{name:'u','aria-label':'작성자'},h('option',{value:'',t:'모든 사람'}),S.members.map(function(m){return h('option',{value:m.user_id,t:nameOf(m.user_id)})})),
    h('div',{c:'row'},h('span',{t:'최근'}),h('input',{type:'number',name:'n',min:'1',max:'8760',placeholder:'시간','aria-label':'최근 몇 시간',s:'width:80px;background:var(--bg4);border:0;border-radius:8px;padding:10px'}),h('span',{t:'시간 안의 글'})),
    h('div',{c:'row'},h('input',{type:'number',name:'o',min:'1',max:'3650',placeholder:'일','aria-label':'몇 일 지난',s:'width:80px;background:var(--bg4);border:0;border-radius:8px;padding:10px'}),h('span',{t:'일보다 오래된 글'})),
    chk('f','파일·사진이 붙은 글만',false));
  f.appendChild(h('div',{c:'row'},confirmBtn('정리 실행','d',function(){var el=f.elements,n=el.n.value?+el.n.value:null,o=el.o.value?+el.o.value:null;
    act(async function(){var r=await rpc('ptt_purge',{sid:s.id,cid:el.c.value||null,uid:el.u.value||null,newer_h:n,older_d:o,only_files:el.f.checked});
      var ps=(r&&r.paths)||[];for(var i=0;i<ps.length;i+=100){try{await sb().storage.from('ptt').remove(ps.slice(i,i+100))}catch(er){}}
      note((r&&r.n||0)+'개를 지웠어요');var v=S.view;if(S.ch)await P.openChan(S.ch.id);S.view=v;P.renderMain();F.loadSettings()})})));
  return f}
function storageCard(){
  var rows=S.f.store||[],tot=rows.reduce(function(a,x){return a+(+x.bytes||0)},0),NM={emoji:'이모티콘',sticker:'스티커',img:'올린 사진',icon:'아이콘',banner:'배너',file:'파일',avatar:'프로필 사진'};
  var c=card('저장 용량 '+P.fsize(tot)+' / 200MB','서버마다 200MB까지 올릴 수 있어요. 많이 차지하는 것부터 보여요.');
  c.appendChild(h('div',{c:'bar',s:'height:8px;background:var(--bg4);border-radius:6px;overflow:hidden'},h('div',{s:'height:100%;width:'+Math.min(100,tot/2097152)+'%;background:'+(tot>1.6e8?'var(--bad)':'var(--ac)')})));
  rows.forEach(function(x){c.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:NM[x.kind]||x.kind}),h('small',{t:x.files+'개 · '+P.fsize(+x.bytes||0)})))});
  if(!rows.length)c.appendChild(h('p',{t:'아직 올린 파일이 없어요.'}));return c}
function statsCard(){
  var st=S.f.stats,c=card('서버 통계','최근 7일 기준이에요.');if(!st){c.appendChild(h('p',{t:'불러오는 중이에요.'}));return c}
  c.appendChild(h('div',{c:'row',s:'gap:18px'},[['멤버',st.members],['새 멤버',st.new7],['글',st.msgs7],['글 쓴 사람',st.active7]].map(function(x){return h('div',null,h('b',{t:String(x[1]),s:'font-size:20px;display:block'}),h('small',{t:x[0],s:'color:var(--mu)'}))})));
  var mx=Math.max(1,Math.max.apply(null,(st.daily||[]).map(function(d){return d.n})));
  c.appendChild(h('div',{s:'display:flex;align-items:flex-end;gap:3px;height:70px'},(st.daily||[]).map(function(d){return h('div',{title:d.d+' · '+d.n+'개',s:'flex:1;background:var(--ac);border-radius:3px 3px 0 0;min-height:2px;height:'+Math.max(3,d.n/mx*100)+'%'})})));
  c.appendChild(h('small',{t:'최근 14일 글 수 ('+((st.daily||[])[0]||{}).d+' ~ '+((st.daily||[]).slice(-1)[0]||{}).d+')',s:'color:var(--mu)'}));
  if((st.channels||[]).length){c.appendChild(h('b',{t:'많이 쓰는 채널'}));st.channels.forEach(function(x){c.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:'# '+x.name}),h('small',{t:x.n+'개'})))})}
  if((st.users||[]).length){c.appendChild(h('b',{t:'많이 쓴 사람'}));st.users.forEach(function(x){c.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:nameOf(x.u)}),h('small',{t:x.n+'개'})))})}
  return c}
function bulkCard(){
  var c=card('역할 한꺼번에 주기·빼기','고른 사람 전체에게 역할을 줘요. 멤버가 많으면 시간이 조금 걸려요.');
  if(!S.roles.length){c.appendChild(h('p',{t:'먼저 역할을 만들어 주세요.'}));return c}
  var rs=h('select',{'aria-label':'역할'},S.roles.map(function(r){return h('option',{value:r.id,t:r.name})})),
      to=h('select',{'aria-label':'대상'},h('option',{value:'all',t:'모든 일반 멤버'}),h('option',{value:'none',t:'역할이 하나도 없는 멤버'}),S.roles.map(function(r){return h('option',{value:'r'+r.id,t:'"'+r.name+'" 역할이 있는 멤버'})})),
      ac=h('select',{'aria-label':'동작'},h('option',{value:'1',t:'역할 주기'}),h('option',{value:'0',t:'역할 빼기'}));
  c.appendChild(h('div',{c:'row'},ac,rs,to));
  c.appendChild(h('div',{c:'row'},confirmBtn('실행','',function(){
    var rid=rs.value,add=ac.value==='1',sel=to.value,list=S.members.filter(function(m){if(m.role!=='member')return false;var mine=S.mr[m.user_id]||[];
      if(sel==='none')return !mine.length;if(sel.charAt(0)==='r')return mine.indexOf(sel.slice(1))>=0;return true}).filter(function(m){return ((S.mr[m.user_id]||[]).indexOf(rid)>=0)!==add}).slice(0,500);
    if(!list.length){note('바꿀 사람이 없어요');return}
    act(async function(){var n=0;for(var i=0;i<list.length;i++){try{await rpc('ptt_assign_role',{sid:S.cur.id,uid:list[i].user_id,rid:rid,v:add});n++}catch(er){if(/perm|roles/.test(String(er&&er.message)))break}}
      await P.loadRoles();P.renderMembers();P.renderMain();note(n+'명에게 '+(add?'줬어요':'뺐어요'))})})));
  return c}

F.settingsCards=function(pg){
  if(S.fOff)return;
  pg.appendChild(avatarCard());
  if(!P.isAdmin())return;
  [noticeCard(),lockCard(),accessCard(),requestCard(),welcomeCard(),rulesCard(),bulkCard(),templateCard(),statsCard(),storageCard(),purgeCard()].forEach(function(x){pg.appendChild(x)})};

/* ───────── 홈: 템플릿으로 서버 만들기 ───────── */
F.homeCard=function(){
  if(S.fOff||!S.f.tpls.length)return null;
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var n=f.elements.n.value.trim();if(!n){note('서버 이름을 적어 주세요');return}
    act(async function(){var id=await rpc('ptt_template_use',{tid:f.elements.t.value,sname:n,scolor:S.pick||'#d9b27c'});await P.loadServers();await P.loadUnread();await P.openServer(id)})}},
    h('h3',{t:'템플릿으로 서버 만들기'}),h('p',{t:'내가 저장한 틀의 채널·역할·규칙을 가져와요. 서버는 5개까지 만들 수 있어요.'}),
    h('select',{name:'t','aria-label':'템플릿'},S.f.tpls.map(function(t){return h('option',{value:t.id,t:t.name})})),
    h('div',{c:'row'},h('input',{type:'text',name:'n',maxlength:'30',placeholder:'새 서버 이름','aria-label':'새 서버 이름'}),h('button',{c:'btn p',t:'만들기'})));
  return f};

return F;
};
