/* Patatas — 서버·채널·글 대화 사이트. 로그인과 DB는 Frenchfries777 계정(FFAuth, Supabase) 그대로 써요. */
(function(){
'use strict';
var PAGE=50, COLORS=['#d9b27c','#8fb4a2','#c98f8f','#9aa3d4','#e0a43a','#6f8f6a','#b58fd0','#d4876a'];
var EMOJI=['👍','❤️','😂','😮','😢','🎉','🥔','🔥'];
var ERR={'too many servers':'만들 수 있는 서버는 5개까지예요','too many joined':'참여할 수 있는 서버는 20개까지예요','full':'서버가 가득 찼어요 (500명)','channels':'채널은 20개까지예요',
 'invalid':'만료됐거나 막힌 초대예요','banned':'이 서버에서 차단됐어요','perm':'권한이 없어요','last channel':'마지막 채널은 지울 수 없어요','invites':'켜 둘 수 있는 초대 링크는 10개까지예요',
 'muted':'지금은 글을 쓸 수 없어요 (타임아웃)','readonly':'이 채널에는 글을 쓸 수 없어요','roles':'역할은 서버마다 15개, 한 사람에게 5개까지예요','perms':'권한 값이 잘못됐어요','rules':'규칙에 먼저 동의해 주세요','desc':'공개하려면 서버 소개를 적어 주세요','fwdimg':'사진만 있는 글은 전달할 수 없어요','poll':'투표는 질문 1개와 선택지 2개 이상이 필요해요','closed':'이미 끝난 투표예요','events':'이벤트는 50개까지예요','event':'이벤트 이름과 시작 시간을 확인해 주세요 (끝 시간은 시작 뒤여야 해요)','hooks':'웹훅은 서버마다 10개까지예요','mutes':'알림 설정은 200개까지예요','slow':'천천히 모드예요. 잠시 뒤에 다시 보내 주세요','owner':'서버 주인은 나갈 수 없어요. 주인을 넘기거나 서버를 지워 주세요',
 'row-level security':'올릴 권한이 없거나 저장 용량이 가득 찼어요','dup':'같은 이름이 이미 있어요','emojis':'이모티콘은 50개까지예요','stickers':'스티커는 20개까지예요','path':'사진 경로가 잘못됐어요','exceeded':'사진이 너무 커요 (2MB까지)','mime':'쓸 수 없는 사진 형식이에요','img':'사진을 읽지 못했어요','name':'이름을 입력해 주세요','body':'글은 1~2000자예요','pins':'고정은 채널마다 50개까지예요','reacts':'반응은 글마다 20종류까지예요','login':'로그인이 필요해요','locked':'서버가 긴급 잠금 중이라 지금은 글을 쓸 수 없어요','newbie':'들어온 지 얼마 안 돼서 아직 글을 쓸 수 없어요','sealed':'지금은 이 서버가 잠겨 있어 들어갈 수 없어요','purge':'정리할 조건을 하나 이상 골라 주세요','templates':'템플릿은 10개까지 저장할 수 있어요','owner':'서버 주인이면 먼저 서버를 넘기거나 지워 주세요','push':'알림을 켜지 못했어요. 브라우저 설정을 확인해 주세요','channel':'채널을 찾을 수 없어요','thread':'이 글에는 스레드를 만들 수 없어요','archived':'보관된 스레드예요','forum':'포럼 채널에는 "새 글 쓰기"로 올려 주세요','tag':'없는 태그예요','notempty':'글이 있는 채널은 포럼으로 바꿀 수 없어요','tags':'태그는 10개까지예요','notice':'공지 채널(관리자만 글쓰기, 비공개 아님)만 구독을 열 수 있어요','follow':'구독할 수 없는 채널이에요','follows':'구독은 서버마다 20개까지예요','when':'예약은 20초 뒤부터 30일 안으로 정해 주세요','sched':'예약은 20개까지예요','marks':'저장한 글은 200개까지예요','blocks':'차단은 200명까지예요','blocked':'서로 차단한 사이라 보낼 수 없어요','dmno':'같은 서버에 있거나 친구인 사람에게만 쪽지를 보낼 수 있어요','dms':'쪽지 대화는 100개까지예요','group':'그룹 쪽지는 나를 뺀 2~9명으로 만들어 주세요'};

var sb, me=null, S={servers:[],cur:null,chans:[],members:[],ch:null,msgs:[],reacts:{},refs:{},unread:{},lastRead:0,view:'chat',pane:'list',
  online:{},typing:{},names:{},hasMore:false,detached:false,reply:null,editing:null,focus:null,pendJoin:null,joinInfo:null,sel:null,q:'',found:[],pinsList:[],invites:[],bans:[],loaded:false,emojis:[],stickers:[],att:null,tray:false,trayTab:'emoji',roles:[],mr:{},acl:[],audit:[],prof:{},disc:null,fwd:null,pendGo:null,goFail:false,atts:[],polls:{},pollIx:{},pollForm:false,events:[],rsvp:[],hooks:[],newHook:null,mutes:{},myRoles:{},prev:{},ogOff:false,threads:{},blocks:{},marks:{},unb:{},dms:[],dm:null,dmMsgs:[],dmMode:false,thr:null,ttl:0,holdRead:null,tmrTray:false,friends:[]};
var X=null,F=null,G=null;
var MX={all:null,rx:null,names:[]};
var rtMe=null, rtSrv=null, nodes={}, noteT=0, tmrRead=0, typeSent=0, tm={};
function later(k,fn,ms){clearTimeout(tm[k]);tm[k]=setTimeout(fn,ms||150)}

/* ───────── 작은 도구 ───────── */
function h(t,p){var e=document.createElement(t);if(p)for(var k in p){var v=p[k];if(v==null||v===false)continue;
  if(k==='c')e.className=v;else if(k==='t')e.textContent=v;else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);else if(k==='s')e.style.cssText=v;else if(k==='v')e.value=v;else e.setAttribute(k,v===true?'':v)}
  for(var i=2;i<arguments.length;i++){var c=arguments[i];if(c==null||c===false)continue;if(Array.isArray(c))c.forEach(function(x){x&&e.appendChild(typeof x==='string'?document.createTextNode(x):x)});else e.appendChild(typeof c==='string'?document.createTextNode(c):c)}return e}
function $(i){return document.getElementById(i)}
function clr(e){while(e.firstChild)e.removeChild(e.firstChild);return e}
function lsGet(k){try{return localStorage.getItem(k)}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function colorOf(id){var n=0,s=String(id||'');for(var i=0;i<s.length;i++)n=(n*31+s.charCodeAt(i))>>>0;return COLORS[n%COLORS.length]}
function pubUrl(path){try{return sb.storage.from('ptt').getPublicUrl(path).data.publicUrl}catch(e){return ''}}
function emoByName(n){for(var i=0;i<S.emojis.length;i++)if(S.emojis[i].name.toLowerCase()===String(n).toLowerCase())return S.emojis[i];return null}
function emoNode(e){var m=/^:([A-Za-z0-9_]{2,20}):$/.exec(e),em=m&&emoByName(m[1]);return em?h('img',{c:'em',src:pubUrl(em.path),alt:e,title:e}):document.createTextNode(e)}
function uuid(){try{return crypto.randomUUID()}catch(e){return 'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,10)}}
function shrink(file,max,gifMax){return new Promise(function(ok,no){
  if(!/^image\//.test(file.type))return no(new Error('mime'));
  if(file.type==='image/gif'&&file.size<=gifMax)return ok(file);
  var img=new Image(),u=URL.createObjectURL(file);
  img.onload=function(){URL.revokeObjectURL(u);var w=img.naturalWidth,hh=img.naturalHeight,k=Math.min(1,max/Math.max(w,hh)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(hh*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);c.toBlob(function(b){b?ok(b):no(new Error('img'))},'image/webp',0.85)};
  img.onerror=function(){URL.revokeObjectURL(u);no(new Error('img'))};img.src=u})}
var FTYPES={'application/pdf':'pdf','text/plain':'txt','application/zip':'zip','audio/mpeg':'mp3','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav','video/mp4':'mp4','video/webm':'webm','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx'};
var FEXT={pdf:'application/pdf',txt:'text/plain',zip:'application/zip',mp3:'audio/mpeg',ogg:'audio/ogg',wav:'audio/wav',mp4:'video/mp4',webm:'video/webm',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
function fsize(n){return n<1024?n+'B':n<1048576?Math.round(n/1024)+'KB':(n/1048576).toFixed(1)+'MB'}
async function upload(blob,kind,xext,xct){
  var ext=xext||{'image/webp':'webp','image/png':'png','image/jpeg':'jpg','image/gif':'gif'}[blob.type];if(!ext)throw new Error('mime');
  var path=S.cur.id+'/'+kind+'/'+uuid()+'.'+ext,r=await sb.storage.from('ptt').upload(path,blob,{contentType:xct||blob.type,upsert:false,cacheControl:'31536000'});
  if(r.error)throw r.error;return path}
function dropFile(path){if(path)try{sb.storage.from('ptt').remove([path]).then(function(){},function(){})}catch(e){}}
async function purgeFiles(sid){try{for(var k of ['emoji','sticker','img','icon','banner','file','avatar']){for(var i=0;i<5;i++){var r=await sb.storage.from('ptt').list(sid+'/'+k,{limit:1000});var l=(r.data||[]).map(function(f){return sid+'/'+k+'/'+f.name});if(!l.length)break;await sb.storage.from('ptt').remove(l)}}}catch(e){}}
async function loadRoles(){var id=S.cur.id,a=await Promise.all([sb.from('ptt_roles').select('*').eq('server_id',id).order('pos'),sb.from('ptt_member_roles').select('user_id,role_id').eq('server_id',id)]);
  S.roles=a[0].data||[];S.mr={};(a[1].data||[]).forEach(function(x){(S.mr[x.user_id]=S.mr[x.user_id]||[]).push(x.role_id)});S.myRoles[id]=(S.mr[me.id]||[]).slice()}
async function loadMyRoles(){var r=await sb.from('ptt_member_roles').select('server_id,role_id').eq('user_id',me.id);S.myRoles={};(r.data||[]).forEach(function(x){(S.myRoles[x.server_id]=S.myRoles[x.server_id]||[]).push(x.role_id)})}
async function loadMutes(){var r=await sb.from('ptt_mutes').select('ref,scope,until');S.mutes={};(r.data||[]).forEach(function(x){S.mutes[x.ref]=x.until?new Date(x.until).getTime():Infinity})}
function muted(id){var t=S.mutes[id];return t!=null&&t>Date.now()}
function chMuted(c){return muted(c.id)||muted(c.server_id||(S.cur&&S.cur.id))}
function pinged(m){return (m.mentions||[]).indexOf(me.id)>=0||!!m.mention_all||(m.mention_roles||[]).some(function(id){return (S.myRoles[m.server_id]||[]).indexOf(id)>=0})}
async function loadAcl(){var ids=S.chans.map(function(c){return c.id});if(!ids.length){S.acl=[];return}var r=await sb.from('ptt_chan_acl').select('*').in('channel_id',ids);S.acl=r.data||[]}
async function syncAccess(){if(!S.cur)return;var cur=S.ch&&S.ch.id;await Promise.all([loadRoles(),refreshChans()]);await loadAcl();await loadUnread();if(can('messages'))loadRptN();else S.rptN=0;
  if(cur&&!S.ch){S.view='chat';return openChan(S.chans[0]&&S.chans[0].id)}renderRail();renderChans();renderMembers();if(S.view==='chat')renderMain()}
async function loadMedia(id){var a=await Promise.all([sb.from('ptt_emojis').select('*').eq('server_id',id).order('name'),sb.from('ptt_stickers').select('*').eq('server_id',id).order('created_at')]);S.emojis=a[0].data||[];S.stickers=a[1].data||[]}
Object.assign(ERR,{'automod_words':'이 서버에서 쓸 수 없는 말이 들어 있어요','automod_links':'이 서버에서는 링크를 올릴 수 없어요','automod_mentions':'한 번에 멘션할 수 있는 사람 수를 넘었어요','automod_spam':'너무 빨리 글을 올리고 있어요. 잠시 뒤에 해 주세요','automod_many':'금지 단어는 50개까지예요','reported':'이미 신고한 글이에요','ratelimit':'신고는 한 시간에 10번까지 할 수 있어요','self':'내가 쓴 글은 신고할 수 없어요'});
function errText(er){var m=String((er&&er.message)||er||'');for(var k in ERR)if(m.indexOf(k)>=0)return ERR[k];return '처리하지 못했어요. 잠시 뒤 다시 해 주세요'}
function note(t){var n=$('note');if(!n)return;n.textContent=t;n.style.display=t?'block':'none';clearTimeout(noteT);if(t)noteT=setTimeout(function(){note('')},5000)}
async function rpc(n,a){var r=await sb.rpc(n,a||{});if(r.error)throw r.error;return r.data}
async function act(fn){try{return await fn()}catch(e){note(errText(e));return undefined}}
function fmt(t){var d=new Date(t),n=new Date(),tm=d.toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'});
  if(d.toDateString()===n.toDateString())return '오늘 '+tm;var y=new Date(n);y.setDate(n.getDate()-1);if(d.toDateString()===y.toDateString())return '어제 '+tm;
  return d.toLocaleDateString('ko-KR',{year:'numeric',month:'numeric',day:'numeric'})+' '+tm}
function myRole(){return S.cur?S.cur.role:null}
function isAdmin(){var r=myRole();return r==='owner'||r==='admin'}
var PERMS=[['channels','채널 만들기·고치기·지우기, 비공개·접근 설정'],['messages','다른 사람 글 지우기'],['pins','글 고정·해제'],['members','타임아웃·내보내기'],['bans','차단·차단 풀기'],['invites','초대 링크 관리'],['emojis','이모티콘·스티커 관리'],['audit','감사 로그 보기'],['events','이벤트 만들기·지우기'],['everyone','@everyone·@here·역할 멘션 쓰기']];
var ACT={invite_create:'초대 링크를 만들었어요',invite_revoke:'초대 링크를 껐어요',kick:'내보냈어요',ban:'차단했어요',unban:'차단을 풀었어요',timeout:'타임아웃을 줬어요',timeout_off:'타임아웃을 풀었어요',set_admin:'관리자로 올렸어요',set_member:'관리자를 해제했어요',transfer:'서버 주인을 넘겼어요',server_edit:'서버 이름·색을 바꿨어요',channel_create:'채널을 만들었어요',channel_edit:'채널을 고쳤어요',channel_delete:'채널을 지웠어요',channel_private:'채널을 비공개로 바꿨어요',channel_public:'채널을 공개로 바꿨어요',channel_acl:'채널 접근 권한을 바꿨어요',role_create:'역할을 만들었어요',role_edit:'역할을 고쳤어요',role_delete:'역할을 지웠어요',role_give:'역할을 줬어요',role_take:'역할을 뺐어요',msg_delete:'글을 지웠어요',pin:'글을 고정했어요',unpin:'고정을 풀었어요',emoji_add:'이모티콘을 올렸어요',emoji_del:'이모티콘을 지웠어요',sticker_add:'스티커를 올렸어요',sticker_del:'스티커를 지웠어요',event_create:'이벤트를 만들었어요',event_delete:'이벤트를 지웠어요',webhook_create:'웹훅을 만들었어요',webhook_delete:'웹훅을 지웠어요'};
Object.assign(ACT,{automod:'자동 관리를 바꿨어요',report_dismiss:'신고를 무시했어요',report_delete:'신고된 글을 지웠어요',report_timeout:'신고된 글을 지우고 타임아웃을 줬어요'});
var UID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var RSN={spam:'스팸·광고',abuse:'욕설·괴롭힘',nsfw:'부적절한 내용',other:'기타'},rtRpt=null;
async function loadRptN(){if(!S.cur||!can('messages')){S.rptN=0;return}var sid=S.cur.id,r=await sb.from('ptt_reports').select('id',{count:'exact',head:true}).eq('server_id',sid).eq('status','open');if(S.cur&&S.cur.id===sid){S.rptN=r.count||0;renderChans()}}
async function loadReports(){var sid=S.cur.id,r=await sb.from('ptt_reports').select('*').eq('server_id',sid).eq('status','open').order('id',{ascending:false}).limit(60);if(!S.cur||S.cur.id!==sid)return;S.rpts=r.data||[];S.rptN=S.rpts.length;var ids=[];S.rpts.forEach(function(x){ids.push(x.reporter);if(x.target)ids.push(x.target)});await loadNames(ids);if(S.view==='reports')renderMain();renderChans()}
async function loadAutomod(){var sid=S.cur.id,r=await sb.from('ptt_automod').select('*').eq('server_id',sid).maybeSingle();if(!S.cur||S.cur.id!==sid)return;var d=r.data||{};S.automod={sid:sid,enabled:!!d.enabled,words:d.words||[],links:!!d.links,max_mentions:d.max_mentions||0,spam_n:d.spam_n||0}}
function subReports(id){if(rtRpt){sb.removeChannel(rtRpt);rtRpt=null}var f='server_id=eq.'+id;
  rtRpt=sb.channel('ptt-r-'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_reports',filter:f},function(){if(can('messages')){S.rptN=(S.rptN||0)+1;renderChans();if(S.view==='reports')loadReports()}})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_reports',filter:f},function(){if(can('messages')){loadRptN();if(S.view==='reports')loadReports()}}).subscribe()}
function rolesOf(u){return (S.mr[u]||[]).map(function(id){return S.roles.filter(function(r){return r.id===id})[0]}).filter(Boolean).sort(function(a,b){return b.pos-a.pos})}
function can(p){if(isAdmin())return true;return rolesOf(me.id).some(function(r){return r.perms.indexOf(p)>=0})}
function canSend(c){if(isAdmin())return true;var ids=S.mr[me.id]||[],rows=S.acl.filter(function(a){return a.channel_id===c.id&&(a.kind==='member'&&a.user_id===me.id||a.kind==='role'&&ids.indexOf(a.role_id)>=0)}),ok=rows.some(function(a){return a.can_send});
  if(c.write_role==='admin'||c.private)return rows.length>0&&ok;return !rows.length||ok}
function nameClr(u){var r=rolesOf(u)[0];return r?r.color:null}
function myStatus(){return (S.prof[me&&me.id]||{}).status||'online'}
function statusOf(u){if(me&&u===me.id)return myStatus()==='invisible'?'':myStatus();return S.online[u]||''}
function myPresence(){if(!rtSrv)return;try{var st=myStatus();if(st==='invisible')rtSrv.untrack();else rtSrv.track({u:me.id,st:st})}catch(e){}}
async function loadProfiles(ids){ids=ids.filter(function(v,i,a){return v&&a.indexOf(v)===i});if(!ids.length)return;var r=await sb.from('ptt_profiles').select('*').in('user_id',ids);(r.data||[]).forEach(function(x){S.prof[x.user_id]=x})}
function needsAgree(){var mm=me&&memberOf(me.id);return !!(S.cur&&S.cur.require_rules&&myRole()==='member'&&mm&&(!mm.agreed_at||(S.cur.rules_at&&new Date(mm.agreed_at)<new Date(S.cur.rules_at))))}
function copyText(t){if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){note('링크를 복사했어요')},function(){note('복사하지 못했어요. 직접 선택해 복사해 주세요')});else note('복사하지 못했어요. 직접 선택해 복사해 주세요')}
function memberOf(u){for(var i=0;i<S.members.length;i++)if(S.members[i].user_id===u)return S.members[i];return null}
function nameOf(u){var m=memberOf(u),p=S.names[u];return (m&&m.nick)||(p&&(p.display_name||p.username))||'알 수 없음'}
function userOf(u){var p=S.names[u];return p&&p.username||''}
function avatar(u,cls){var n=nameOf(u),m=memberOf(u),ap=m&&m.avatar_path;return h('div',{c:'av '+(cls||''),s:'background:'+colorOf(u)},ap?h('img',{src:pubUrl(ap),alt:'',s:'width:100%;height:100%;object-fit:cover;border-radius:50%'}):n.charAt(0).toUpperCase())}
function confirmBtn(label,cls,fn){var b=h('button',{c:'btn '+(cls||''),t:label}),t=0;b.onclick=function(){if(!b.dataset.arm){b.dataset.arm='1';b.textContent='한 번 더 누르면 실행';t=setTimeout(function(){delete b.dataset.arm;b.textContent=label},4000)}else{clearTimeout(t);fn()}};return b}
async function loadNames(ids){var need=ids.filter(function(i){return i&&!S.names[i]});need=need.filter(function(v,i,a){return a.indexOf(v)===i});if(!need.length)return;
  var r=await sb.from('profiles').select('id,username,display_name').in('id',need);(r.data||[]).forEach(function(p){S.names[p.id]=p});need.forEach(function(i){if(!S.names[i])S.names[i]={id:i}})}

/* ───────── 글 꾸미기(굵게·기울임·코드·링크·멘션) — 항상 글자로만 만들어요 ───────── */
var RE=/(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\n]+\*)|(https?:\/\/[^\s<]+)|(@[A-Za-z0-9_]{1,30})|(:[A-Za-z0-9_]{2,20}:)/g;
function inline(text,ment){var f=document.createDocumentFragment(),last=0,m,re=new RegExp(RE.source+(MX.rx?'|('+MX.rx+')':''),'g');
  while((m=re.exec(text))){if(m.index>last)f.appendChild(document.createTextNode(text.slice(last,m.index)));var s=m[0];
    if(m[1])f.appendChild(h('code',{t:s.slice(1,-1)}));
    else if(m[2])f.appendChild(h('b',null,inline(s.slice(2,-2),ment)));
    else if(m[3])f.appendChild(h('s',null,inline(s.slice(2,-2),ment)));
    else if(m[4])f.appendChild(h('i',null,inline(s.slice(1,-1),ment)));
    else if(m[5]){var u=s.replace(/[.,!?)\]]+$/,'');f.appendChild(h('a',{href:u,target:'_blank',rel:'noopener noreferrer',t:u}));if(u.length<s.length)f.appendChild(document.createTextNode(s.slice(u.length)))}
    else if(m[7]){var em=emoByName(s.slice(1,-1));f.appendChild(em?h('img',{c:'em',src:pubUrl(em.path),alt:s,title:s}):document.createTextNode(s))}
    else if(m[8])f.appendChild(h('span',{c:'mt',t:s}));
    else{var un=s.slice(1).toLowerCase(),hit=false;for(var i=0;i<(ment||[]).length;i++)if(userOf(ment[i]).toLowerCase()===un){hit=true;break}
      if(MX.all&&(un==='everyone'||un==='here'))hit=true;if(MX.names.indexOf(un)>=0)hit=true;
      f.appendChild(hit?h('span',{c:'mt',t:s}):document.createTextNode(s))}
    last=m.index+s.length}
  if(last<text.length)f.appendChild(document.createTextNode(text.slice(last)));return f}
function rich(body,ment){var f=document.createDocumentFragment(),parts=String(body).split('```');
  parts.forEach(function(p,i){if(i%2===1&&i<parts.length-1||(i%2===1&&parts.length%2===1))f.appendChild(h('pre',{t:p.replace(/^\n/,'').replace(/\n$/,'')}));else f.appendChild(inline(i%2===1?'```'+p:p,ment))});return f}

/* ───────── 시작 ───────── */
async function boot(){
  if(!window.FFAuth)return setTimeout(boot,150);
  await FFAuth.ready;sb=FFAuth.client();me=FFAuth.user();
  FFAuth.onChange(function(){var u=FFAuth.user();if((u&&u.id)!==(me&&me.id)){me=u;start()}});
  var m=/[?&]join=([A-Za-z0-9]+)/.exec(location.search);if(m){S.pendJoin=m[1];try{history.replaceState(null,'',location.pathname)}catch(e){}}
  var g=/[?&]go=([0-9a-f-]{36})~([0-9a-f-]{36})~(\d{1,15})/.exec(location.search);if(g){S.pendGo=[g[1],g[2],+g[3]];try{history.replaceState(null,'',location.pathname)}catch(e){}}
  document.addEventListener('visibilitychange',function(){if(!document.hidden)markRead()});
  start();
}
async function start(){
  S.loaded=false;unsub();
  if(!me){S.servers=[];S.cur=null;S.dmMode=false;X.stop();F.stop();render();return}
  await loadServers();await loadProfiles([me.id]);await Promise.all([loadMutes(),loadMyRoles()]);await loadUnread();subMe();await X.start();await F.start();await G.start();
  if(S.pendJoin){await showJoin(S.pendJoin);S.pendJoin=null;S.loaded=true;render();return}
  if(S.pendGo){var g=S.pendGo;S.pendGo=null;if(S.servers.some(function(x){return x.id===g[0]})){S.loaded=true;await openServer(g[0],g[1]);await openChan(g[1],g[2],true);return}S.goFail=true}
  var last=lsGet('ptt_last'),s=S.servers.filter(function(x){return x.id===last})[0]||S.servers[0];
  S.loaded=true;if(s)await openServer(s.id);else{S.view='home';render()}
  if(S.goFail){S.goFail=false;note('이 서버에 참여해야 글 링크를 열 수 있어요')}
}
async function loadServers(){
  var r=await sb.from('ptt_members').select('server_id,role,joined_at,ptt_servers(*)').eq('user_id',me.id).order('joined_at');
  S.servers=(r.data||[]).filter(function(x){return x.ptt_servers}).map(function(x){return Object.assign({},x.ptt_servers,{id:x.server_id,role:x.role})});
  if(S.cur){var c=S.servers.filter(function(x){return x.id===S.cur.id})[0];if(c)S.cur=c}
}
async function loadUnread(){var r=await sb.rpc('ptt_unread');S.unread={};(r.data||[]).forEach(function(x){S.unread[x.channel_id]={s:x.server_id,u:x.unread,m:x.mentions}});title()}
function serverUnread(sid){var u=0,m=0,sm=muted(sid);for(var k in S.unread){var x=S.unread[k];if(x.s===sid){if(!sm&&!muted(k))u+=x.u;m+=x.m}}return {u:u,m:m}}
function title(){var t=0;if(myStatus()!=='dnd')for(var k in S.unread)t+=S.unread[k].m;document.title=(t?'('+t+') ':'')+'Patatas'}

/* ───────── 서버·채널 열기 ───────── */
async function openServer(id,chId){
  var s=S.servers.filter(function(x){return x.id===id})[0];if(!s){S.cur=null;S.view='home';render();return}
  S.cur=s;lsSet('ptt_last',id);S.dmMode=false;S.thr=null;S.view='chat';S.reply=null;S.editing=null;S.online={};S.typing={};
  var a=await Promise.all([sb.from('ptt_channels').select('*').eq('server_id',id).order('pos'),sb.from('ptt_members').select('*').eq('server_id',id)]);
  S.chans=a[0].data||[];S.members=a[1].data||[];S.roles=[];S.mr={};S.acl=[];await Promise.all([loadRoles(),loadAcl()]);await loadNames(S.members.map(function(m){return m.user_id}));await loadProfiles(S.members.map(function(m){return m.user_id}));await loadMedia(id);S.atts=[];S.pollForm=false;S.tray=false;
  subServer(id);S.rptN=0;S.rpts=[];S.automod=null;S.rpt=null;subReports(id);if(can('messages'))loadRptN();
  var want=chId||lsGet('ptt_ch_'+id),c=S.chans.filter(function(x){return x.id===want})[0]||S.chans[0];
  await openChan(c?c.id:null);
  if(needsAgree()&&S.cur&&S.cur.id===id){S.view='rules';S.pane='chat';render()}
}
async function openChan(id,around,go){
  S.holdRead=null;S.thr=null;S.threads={};S.ch=S.chans.filter(function(x){return x.id===id})[0]||null;S.msgs=[];S.reacts={};S.refs={};S.polls={};S.pollIx={};S.detached=false;S.focus=around||null;S.view='chat';if(go)S.pane='chat';S.q='';
  if(!S.ch){render();return}
  lsSet('ptt_ch_'+S.cur.id,S.ch.id);
  var rd=await sb.from('ptt_reads').select('last_id').eq('channel_id',S.ch.id).maybeSingle();S.lastRead=(rd.data&&rd.data.last_id)||0;
  var q,rows;
  if(around){S.detached=true;q=await qMsgs(function(x){return x.gte('id',Math.max(1,around-20)).order('id').limit(PAGE*2)});rows=q.data||[];S.hasMore=true}
  else{q=await qMsgs(function(x){return x.order('id',{ascending:false}).limit(PAGE)});rows=(q.data||[]).reverse();S.hasMore=rows.length===PAGE}
  await absorb(rows);await X.loadThreads();S.msgs=rows;render();
  if(around){var n=nodes[around];if(n){n.scrollIntoView({block:'center'});n.classList.add('hl');setTimeout(function(){n.classList.remove('hl')},2500)}}
  else{scrollEnd(true);markRead()}
}
/* 스레드 글(thread_id)은 본문 목록에서 빼요. E묶음 SQL을 아직 안 돌렸으면 예전 방식으로 읽어요 */
async function qMsgs(f){var cid=S.ch.id,r=await f(sb.from('ptt_msgs').select('*').eq('channel_id',cid).is('thread_id',null));if(r.error&&/thread_id/.test(r.error.message||''))r=await f(sb.from('ptt_msgs').select('*').eq('channel_id',cid));return r}
async function absorb(rows){
  if(!rows.length)return;var ids=rows.map(function(m){return m.id}),need=[];
  await loadNames(rows.map(function(m){return m.user_id}).concat.apply([],rows.map(function(m){return m.mentions||[]})));
  var r=await sb.from('ptt_reacts').select('msg_id,user_id,emoji').in('msg_id',ids);(r.data||[]).forEach(function(x){(S.reacts[x.msg_id]=S.reacts[x.msg_id]||[]).push(x)});
  var pids=rows.filter(function(x){return x.kind==='poll'}).map(function(x){return x.id});if(pids.length)await loadPolls(pids);
  rows.forEach(function(m){if(m.reply_to&&!rows.some(function(x){return x.id===m.reply_to})&&!S.refs[m.reply_to])need.push(m.reply_to)});
  S.msgs.forEach(function(m){S.refs[m.id]=m});rows.forEach(function(m){S.refs[m.id]=m});
  if(need.length){var q=await sb.from('ptt_msgs').select('id,user_id,body').in('id',need);(q.data||[]).forEach(function(m){S.refs[m.id]=m});await loadNames((q.data||[]).map(function(m){return m.user_id}))}
}
async function loadPolls(ids){var r=await sb.from('ptt_polls').select('*').in('msg_id',ids),ps=r.data||[];if(!ps.length)return;
  ps.forEach(function(p){S.polls[p.msg_id]={p:p,v:[]};S.pollIx[p.id]=p.msg_id});
  var v=await sb.from('ptt_poll_votes').select('poll_id,user_id,opt').in('poll_id',ps.map(function(p){return p.id})),vs=v.data||[];
  vs.forEach(function(x){var mid=S.pollIx[x.poll_id];if(mid&&S.polls[mid])S.polls[mid].v.push(x)});await loadNames(vs.map(function(x){return x.user_id}))}
async function addMine(mid){if(!mid||S.detached||S.msgs.some(function(x){return x.id===mid}))return;var r=await sb.from('ptt_msgs').select('*').eq('id',mid).single();if(!r.data)return;await absorb([r.data]);if(S.msgs.some(function(x){return x.id===mid}))return;S.msgs.push(r.data);S.refs[mid]=r.data;addMsgNode(r.data);scrollEnd(true)}
async function olderMsgs(){
  if(!S.msgs.length)return;var first=S.msgs[0].id,box=$('msgs'),hb=box.scrollHeight;
  var q=await qMsgs(function(x){return x.lt('id',first).order('id',{ascending:false}).limit(PAGE)}),rows=(q.data||[]).reverse();
  S.hasMore=rows.length===PAGE;await absorb(rows);S.msgs=rows.concat(S.msgs);renderMain();box=$('msgs');box.scrollTop=box.scrollHeight-hb;
}
function markRead(){clearTimeout(tmrRead);tmrRead=setTimeout(async function(){
  if(!S.ch||document.hidden||S.detached||S.view!=='chat'||!S.msgs.length||S.holdRead===S.ch.id)return;var last=S.msgs[S.msgs.length-1].id,u=S.unread[S.ch.id];
  if(u&&(u.u||u.m)){u.u=0;u.m=0;renderRail();renderChans();title()}
  try{await sb.rpc('ptt_mark_read',{cid:S.ch.id,mid:last})}catch(e){}},400)}
function scrollEnd(force){var b=$('msgs');if(!b)return;if(force||b.scrollHeight-b.scrollTop-b.clientHeight<120)b.scrollTop=b.scrollHeight}

/* ───────── 실시간 ───────── */
function unsub(){try{if(rtMe)sb.removeChannel(rtMe);if(rtSrv)sb.removeChannel(rtSrv)}catch(e){}rtMe=rtSrv=null}
function subMe(){
  var pg=function(ev,tb,f,fn){return {ev:ev,tb:tb,f:f,fn:fn}};
  rtMe=sb.channel('ptt-me')
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_msgs'},onMsgIns)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_dm_msgs'},function(p){X.onDmIns(p)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_dm_members',filter:'user_id=eq.'+me.id},function(){X.loadDms()})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_members',filter:'user_id=eq.'+me.id},async function(){await loadServers();await loadUnread();render()})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_members'},async function(p){if(p.old&&p.old.user_id===me.id)await goneFrom(p.old.server_id)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_servers'},async function(p){if(p.old)await goneFrom(p.old.id)})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_servers'},async function(){await loadServers();renderRail();renderChans();if(S.cur&&S.view!=='home'&&S.view!=='server'){if(needsAgree()&&S.view==='chat')S.view='rules';renderMain()}})
   .subscribe();
}
async function goneFrom(sid){
  await loadServers();await loadUnread();
  if(S.cur&&S.cur.id===sid){S.cur=null;S.ch=null;S.msgs=[];S.view='home';S.pane='list';var s=S.servers[0];if(s)return openServer(s.id);if(rtSrv){sb.removeChannel(rtSrv);rtSrv=null}}
  render();
}
function subServer(id){
  if(rtSrv)sb.removeChannel(rtSrv);
  var f='server_id=eq.'+id;
  var ch=sb.channel('ptt-s-'+id,{config:{presence:{key:me.id},broadcast:{self:false}}})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_msgs',filter:f},onMsgUpd)
   .on('postgres_changes',{event:'*',schema:'public',table:'ptt_threads',filter:f},function(p){X.onThread(p)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_msgs'},onMsgDel)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_reacts',filter:f},function(p){var x=p.new;(S.reacts[x.msg_id]=S.reacts[x.msg_id]||[]).push(x);repaint(x.msg_id)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_reacts'},function(p){var x=p.old,l=S.reacts[x.msg_id];if(!l)return;S.reacts[x.msg_id]=l.filter(function(r){return !(r.user_id===x.user_id&&r.emoji===x.emoji)});repaint(x.msg_id)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_members',filter:f},async function(p){if(S.members.some(function(m){return m.user_id===p.new.user_id}))return;S.members.push(p.new);await loadNames([p.new.user_id]);await loadProfiles([p.new.user_id]);renderMembers()})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_members',filter:f},function(p){var m=memberOf(p.new.user_id);if(m){m.role=p.new.role;m.nick=p.new.nick;m.muted_until=p.new.muted_until;m.agreed_at=p.new.agreed_at;m.avatar_path=p.new.avatar_path}
      if(p.new.user_id===me.id&&S.cur){S.cur.role=p.new.role;var sv=S.servers.filter(function(x){return x.id===S.cur.id})[0];if(sv)sv.role=p.new.role;render()}else{renderMembers();renderMain()}})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_members'},function(p){if(p.old&&S.cur&&p.old.server_id===S.cur.id&&p.old.user_id!==me.id){S.members=S.members.filter(function(m){return m.user_id!==p.old.user_id});renderMembers()}})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_channels',filter:f},function(p){if(S.chans.some(function(c){return c.id===p.new.id}))return;S.chans.push(p.new);S.chans.sort(function(a,b){return a.pos-b.pos});S.unread[p.new.id]={s:p.new.server_id,u:0,m:0};renderChans()})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_channels',filter:f},function(p){var i=S.chans.findIndex(function(c){return c.id===p.new.id});if(i>=0)S.chans[i]=p.new;S.chans.sort(function(a,b){return a.pos-b.pos});if(S.ch&&S.ch.id===p.new.id)S.ch=p.new;renderChans();if(S.view==='chat')renderMain();later('acc',syncAccess,400)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_channels'},function(p){var id=p.old&&p.old.id;if(!id)return;S.chans=S.chans.filter(function(c){return c.id!==id});delete S.unread[id];if(S.ch&&S.ch.id===id){openChan(S.chans[0]&&S.chans[0].id)}else renderChans()})
   .on('postgres_changes',{event:'*',schema:'public',table:'ptt_profiles'},function(p){var x=p.new;if(!x||!x.user_id)return;S.prof[x.user_id]=x;if(x.user_id===me.id){myPresence();title()}renderMembers()})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_polls',filter:f},function(p){var x=p.new;S.polls[x.msg_id]={p:x,v:[]};S.pollIx[x.id]=x.msg_id;repaint(x.msg_id)})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_polls',filter:f},function(p){var x=p.new,e=S.polls[x.msg_id];if(e&&e!=='x'){e.p=x;repaint(x.msg_id)}})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_poll_votes',filter:f},function(p){var x=p.new,mid=S.pollIx[x.poll_id],e=mid&&S.polls[mid];if(!e||e==='x')return;if(!e.v.some(function(y){return y.user_id===x.user_id&&y.opt===x.opt}))e.v.push(x);loadNames([x.user_id]).then(function(){repaint(mid)});repaint(mid)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_poll_votes'},function(p){var x=p.old,mid=x&&S.pollIx[x.poll_id],e=mid&&S.polls[mid];if(!e||e==='x')return;e.v=e.v.filter(function(y){return !(y.user_id===x.user_id&&y.opt===x.opt)});repaint(mid)})
   .on('postgres_changes',{event:'*',schema:'public',table:'ptt_events',filter:f},function(){if(S.view==='events')later('ev',loadEvents)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_event_rsvp',filter:f},function(){if(S.view==='events')later('ev',loadEvents)})
   .on('postgres_changes',{event:'UPDATE',schema:'public',table:'ptt_event_rsvp',filter:f},function(){if(S.view==='events')later('ev',loadEvents)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_event_rsvp'},function(){if(S.view==='events')later('ev',loadEvents)})
   .on('postgres_changes',{event:'*',schema:'public',table:'ptt_roles',filter:f},function(){later('acc',syncAccess)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_member_roles',filter:f},function(){later('acc',syncAccess)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_member_roles'},function(){later('acc',syncAccess)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_chan_acl'},function(){later('acc',syncAccess)})
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_chan_acl'},function(){later('acc',syncAccess)})
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_emojis',filter:f},mediaChanged)
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_emojis'},mediaChanged)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'ptt_stickers',filter:f},mediaChanged)
   .on('postgres_changes',{event:'DELETE',schema:'public',table:'ptt_stickers'},mediaChanged)
   .on('presence',{event:'sync'},function(){var st=ch.presenceState();S.online={};for(var k in st){var mt=st[k][st[k].length-1]||{};S.online[k]=mt.st||'online'}renderMembers()})
   .on('broadcast',{event:'typing'},function(p){var d=p.payload||{};if(!S.ch||d.ch!==S.ch.id)return;S.typing[d.u]=Date.now();showTyping();setTimeout(showTyping,5200)})
   ;rtSrv=ch;ch.subscribe(function(st){if(st==='SUBSCRIBED')myPresence()});
}
async function mediaChanged(){if(!S.cur)return;await loadMedia(S.cur.id);if(S.view==='chat'||S.view==='server')renderMain()}
function beep(){try{var C=window.AudioContext||window.webkitAudioContext;if(!C)return;var a=window._pa||(window._pa=new C());if(a.resume)a.resume();var o=a.createOscillator(),g=a.createGain();o.type='sine';o.frequency.value=880;g.gain.value=0.05;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+0.12)}catch(e){}}
async function goTo(sid,cid){if(!S.servers.some(function(x){return x.id===sid}))return;S.pane='chat';if(!S.cur||S.cur.id!==sid)await openServer(sid,cid);await openChan(cid,null,true)}
async function notifyMsg(m){
  if(m.user_id===me.id||myStatus()==='dnd'||muted(m.channel_id)||muted(m.server_id))return;
  var lv=lsGet('ptt_nl')||'0',ping=pinged(m);if(!(lv==='a'||(lv==='m'&&ping)))return;
  if(lsGet('ptt_snd')==='1')beep();
  if(!(document.hidden||!document.hasFocus())||!window.Notification||Notification.permission!=='granted')return;
  await loadNames([m.user_id]);var pr=S.names[m.user_id]||{},who=pr.display_name||pr.username||'누군가',sv=S.servers.filter(function(x){return x.id===m.server_id})[0],ch=S.cur&&S.cur.id===m.server_id?S.chans.filter(function(x){return x.id===m.channel_id})[0]:null;
  var txt=m.kind==='sticker'?'[스티커]':m.kind==='poll'?'📊 '+m.body:m.body||'[파일]';
  try{var n=new Notification((ch?'# '+ch.name+' · ':'')+(sv?sv.name:'Patatas'),{body:(ping?'🔔 ':'')+who+': '+txt.slice(0,100),tag:m.channel_id});n.onclick=function(){window.focus();n.close();goTo(m.server_id,m.channel_id)}}catch(e){}}
async function onMsgIns(p){
  var m=p.new;if(!m)return;
  if(S.cur&&m.server_id===S.cur.id&&S.ch&&m.channel_id===S.ch.id&&!S.detached&&((S.view==='chat'&&!m.thread_id)||(S.view==='thread'&&S.thr&&m.thread_id===S.thr.id))){
    if(S.msgs.some(function(x){return x.id===m.id}))return;
    await absorb([m]);if(S.msgs.some(function(x){return x.id===m.id}))return;S.msgs.push(m);S.refs[m.id]=m;delete S.typing[m.user_id];
    var box=$('msgs'),near=box&&(box.scrollHeight-box.scrollTop-box.clientHeight<120);addMsgNode(m);if(near||m.user_id===me.id)scrollEnd(true);showTyping();
    if(m.user_id!==me.id){markRead();if((document.hidden||!document.hasFocus())&&!X.blocked(m.user_id)&&m.kind!=='system')notifyMsg(m)}return}
  if(m.user_id===me.id||m.thread_id||m.kind==='system'||X.blocked(m.user_id))return;
  var u=S.unread[m.channel_id]||(S.unread[m.channel_id]={s:m.server_id,u:0,m:0});u.u++;if(pinged(m))u.m++;title();renderRail();renderChans();notifyMsg(m);
}
function onMsgUpd(p){var m=p.new,i=S.msgs.findIndex(function(x){return x.id===m.id});if(i<0)return;S.msgs[i]=m;S.refs[m.id]=m;repaint(m.id);if($('pinsPane'))loadPins()}
function onMsgDel(p){var id=p.old&&p.old.id;if(!id)return;var i=S.msgs.findIndex(function(x){return x.id===id});if(i<0)return;S.msgs.splice(i,1);var n=nodes[id];if(n&&n.parentNode)n.parentNode.removeChild(n);delete nodes[id]}
function repaint(id){var n=nodes[id],m=S.msgs.filter(function(x){return x.id===id})[0];if(!n||!m||!n.parentNode)return;var nn=msgEl(m);n.parentNode.replaceChild(nn,n);nodes[id]=nn}
function showTyping(){var e=$('typ');if(!e)return;var now=Date.now(),l=[];for(var u in S.typing)if(now-S.typing[u]<5000&&u!==me.id)l.push(nameOf(u));
  e.textContent=l.length?(l.length>2?'여러 명이':l.join(', ')+'님이')+' 입력 중…':''}

/* ───────── 화면 ───────── */
function render(){$('app').dataset.pane=S.pane;renderRail();renderChans();renderMain();renderMembers()}
function setPane(p){S.pane=p;$('app').dataset.pane=p}
function renderRail(){
  var r=clr($('rail')),home=h('button',{c:'logo','aria-label':'홈',onclick:function(){S.view='home';S.dmMode=false;S.disc=null;S.pane='chat';render()}});home.appendChild(h('img',{src:'logo.svg',alt:'Patatas',width:48,height:48}));r.appendChild(home);var dmb=me&&X.dmBtn();if(dmb)r.appendChild(dmb);r.appendChild(h('hr'));
  S.servers.forEach(function(s){var un=serverUnread(s.id),on=S.cur&&S.cur.id===s.id&&!S.dmMode;
    r.appendChild(h('button',{c:'sv'+(on?' on':''),s:'background:'+s.color,title:s.name,'aria-label':s.name,onclick:function(){S.pane='list';openServer(s.id)}},s.icon_path?h('img',{src:pubUrl(s.icon_path),alt:''}):s.name.charAt(0).toUpperCase(),
      !on&&(un.m||un.u)?h('span',{c:'bd',t:un.m?String(Math.min(un.m,99)):'•'}):null))});
  if(me)r.appendChild(h('button',{c:'add','aria-label':'서버 추가',t:'+',onclick:function(){S.view='home';S.disc=null;S.pane='chat';render()}}));
}
function renderChans(){
  var p=clr($('chp'));
  if(me&&S.dmMode)return X.dmPanel(p);
  if(!me||!S.cur){p.appendChild(h('div',{c:'top'},h('span',{t:'Patatas'})));p.appendChild(h('div',{c:'chs'},h('div',{c:'cat',t:me?'서버를 고르거나 만들어 주세요':'로그인해 주세요'})));p.appendChild(h('div',{c:'mfoot'},'© 2026 Frenchfries777 CC BY-NC-ND 4.0',h('br'),'Created by Frenchfries777'));return}
  var top=h('div',{c:'top'},h('span',{t:S.cur.name}),h('span',{s:'display:flex;gap:2px'},
    S.eOff?null:h('button',{c:'lnk',t:'받은함','aria-label':'저장한 글과 멘션 받은함',onclick:function(){X.openInbox('mention')}}),
    h('button',{c:'lnk',t:'이벤트','aria-label':'서버 이벤트',onclick:function(){S.view='events';S.events=[];S.rsvp=[];S.pane='chat';renderMain();setPane('chat');loadEvents()}}),
    (S.cur.welcome||S.cur.rules||S.cur.description)?h('button',{c:'lnk',t:'소개','aria-label':'서버 소개와 규칙',onclick:function(){S.view='rules';S.pane='chat';renderMain();setPane('chat')}}):null,
    can('invites')?h('button',{c:'lnk',t:'초대',onclick:function(){S.view='invite';S.pane='chat';loadInvites().then(renderMain);renderMain();setPane('chat')}}):null,
    (can('messages')&&S.rptN)?h('button',{c:'lnk',t:'🚩'+S.rptN,'aria-label':'신고함',onclick:function(){S.view='reports';S.rpts=[];S.pane='chat';renderMain();setPane('chat');loadReports()}}):null,
    h('button',{c:'lnk',t:'설정','aria-label':'서버 설정',onclick:function(){S.view='server';setPane('chat');F.loadSettings();Promise.all([can('bans')?loadBans():null,isAdmin()?loadAutomod():null,can('messages')?loadRptN():null]).then(renderMain);renderMain()}})));
  if(S.cur.banner_path)p.appendChild(h('div',{c:'bnr',s:'background-image:url("'+pubUrl(S.cur.banner_path)+'")'}));
  p.appendChild(top);var box=h('div',{c:'chs'}),cats=[];
  S.chans.forEach(function(c){if(cats.indexOf(c.cat)<0)cats.push(c.cat)});
  var chanBtn=function(c){var u=S.unread[c.id]||{u:0,m:0},on=S.ch&&S.ch.id===c.id&&S.view!=='home';
    return h('button',{c:'ch'+(on?' on':'')+(u.u&&!on&&!chMuted(c)?' un':''),onclick:function(){openChan(c.id,null,true)}},h('span',{c:'g',t:c.private?'🔒':c.write_role==='admin'?'📢':'#'}),h('span',{c:'n',t:c.name+(chMuted(c)?' 🔕':'')}),
        u.m&&!on?h('span',{c:'b',t:String(Math.min(u.m,99))}):null,
        can('channels')?h('span',{c:'g',t:'⚙',role:'button','aria-label':c.name+' 설정',onclick:function(e){e.stopPropagation();S.view='chset';S.sel=c.id;S.newHook=null;setPane('chat');renderMain();loadHooks();X.loadFollows()}}):null)};
  F.chanList(box,chanBtn,cats);
  if(can('channels')){var f=h('form',{s:'display:flex;gap:4px;padding:8px 4px 0',onsubmit:function(e){e.preventDefault();var n=f.n.value.trim(),k=f.k.value.trim();if(!n)return;act(async function(){var id=await rpc('ptt_create_channel',{sid:S.cur.id,cname:n,ccat:k||'대화'});f.n.value='';await refreshChans();openChan(id,null,true)})}},
    h('input',{name:'n',type:'text',placeholder:'새 채널 이름',maxlength:'30','aria-label':'새 채널 이름',s:'flex:1;min-width:0;background:var(--bg4);border:0;border-radius:6px;padding:6px 8px'}),
    h('input',{name:'k',type:'text',placeholder:'분류',maxlength:'20','aria-label':'채널 분류',list:'cats',s:'width:64px;background:var(--bg4);border:0;border-radius:6px;padding:6px 4px'}),
    h('button',{c:'lnk',t:'+','aria-label':'채널 추가'}),h('datalist',{id:'cats'},cats.map(function(k){return h('option',{value:k})})));box.appendChild(f)}
  p.appendChild(box);
  p.appendChild(h('div',{c:'mfoot'},'© 2026 Frenchfries777 CC BY-NC-ND 4.0',h('br'),'Created by Frenchfries777'));
  p.appendChild(h('div',{c:'me'},(function(){var a=avatar(me.id,'s');if(statusOf(me.id))a.appendChild(h('span',{c:'on '+statusOf(me.id)}));return a})(),h('div',{c:'nm'},h('b',{t:nameOf(me.id)}),h('i',{t:[{owner:'서버 주인',admin:'관리자',member:'멤버'}[myRole()]||''].concat(rolesOf(me.id).map(function(r){return r.name})).join(' · ')}))));
}
async function refreshChans(){var r=await sb.from('ptt_channels').select('*').eq('server_id',S.cur.id).order('pos');S.chans=r.data||[];if(S.ch)S.ch=S.chans.filter(function(c){return c.id===S.ch.id})[0]||null;renderChans()}

function head(title,topic){var ex=[].slice.call(arguments,2);return h('div',{c:'hd'},h('button',{c:'lnk back',t:'‹','aria-label':'목록으로',onclick:function(){setPane('list')}}),title,topic,h('span',{c:'sp'}),ex)}
function renderMain(){
  var d=$('inp'),draft=d?d.value:'',bx=$('msgs'),top=bx?bx.scrollTop:0,end=bx?bx.scrollHeight-bx.scrollTop-bx.clientHeight<4:false,had=!!d;
  renderMain0();
  var n=$('inp');if(had&&n&&draft){n.value=draft;n.style.height='auto';n.style.height=Math.min(n.scrollHeight,140)+'px'}
  var nb=$('msgs');if(had&&nb)nb.scrollTop=end?nb.scrollHeight:top;
}
function renderMain0(){
  var m=clr($('main'));m.appendChild(h('div',{id:'note',style:'display:none'}));
  if(!me){m.appendChild(head(h('span',{c:'t',t:'Patatas'})));m.appendChild(h('div',{c:'login'},h('img',{src:'logo.svg',alt:'',width:72,height:72,s:'border-radius:20px;margin-bottom:10px'}),h('h2',{t:'Patatas'}),h('p',{t:'Frenchfries777 계정으로 로그인하면 서버를 만들고 대화할 수 있어요.',s:'color:var(--mu);margin:0'}),h('button',{c:'btn p',t:'로그인 / 회원가입',onclick:function(){FFAuth.openLogin('in')}})));return}
  if(S.dmMode)return X.viewDm(m);
  var v=S.view;if(v==='chat'&&(!S.cur||!S.ch))v=S.cur?'chat':'home';
  if(v==='thread'&&S.thr)return X.viewThread(m);if(v==='threads')return X.viewThreads(m);if(v==='inbox')return X.viewInbox(m);
  if(v==='home')return viewHome(m);if(v==='join')return viewJoin(m);if(v==='invite')return viewInvite(m);if(v==='server')return viewServer(m);if(v==='chset')return viewChset(m);
  if(v==='events')return viewEvents(m);if(v==='rules')return viewRules(m);if(v==='audit')return viewAudit(m);if(v==='reports')return viewReports(m);if(v==='search')return viewSearch(m);if(v==='pins')return viewPins(m);
  if(!S.ch){m.appendChild(head(h('span',{c:'t',t:S.cur.name})));m.appendChild(h('div',{c:'pg'},h('p',{t:'채널이 없어요.',s:'color:var(--mu)'})));return}
  if(S.ch.kind==='forum')return X.viewForum(m);
  viewChat(m);
}
function viewHome(m){
  m.appendChild(head(h('span',{c:'t',t:'Patatas'})));
  var pg=h('div',{c:'pg'}),cf=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var n=cf.n.value.trim();if(!n)return;act(async function(){var id=await rpc('ptt_create_server',{sname:n,scolor:S.pick||COLORS[0]});await loadServers();await loadUnread();await openServer(id)})}},
    h('h3',{t:'서버 만들기'}),h('p',{t:'내 서버를 만들면 "일반" 채널이 같이 생겨요. 서버는 5개까지 만들 수 있어요.'}),
    h('div',{c:'row'},h('input',{type:'text',name:'n',maxlength:'30',placeholder:'서버 이름','aria-label':'서버 이름'}),h('button',{c:'btn p',t:'만들기'})),swatches(S.pick||COLORS[0],function(c){S.pick=c}));
  var jf=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var v=jf.c.value.trim(),mm=/join=([A-Za-z0-9]+)/.exec(v),code=mm?mm[1]:v;if(!/^[A-Za-z0-9]{6,20}$/.test(code)){note('초대 링크나 코드를 확인해 주세요');return}showJoin(code).then(renderMain)}},
    h('h3',{t:'초대 링크로 참여'}),h('p',{t:'받은 초대 링크나 코드를 붙여넣어 주세요.'}),h('div',{c:'row'},h('input',{type:'text',name:'c',placeholder:'초대 링크 또는 코드','aria-label':'초대 링크 또는 코드'}),h('button',{c:'btn',t:'확인'})));
  pg.appendChild(cf);var tc=F.homeCard();if(tc)pg.appendChild(tc);pg.appendChild(jf);pg.appendChild(discoverCard());pg.appendChild(profileCard());pg.appendChild(notifyCard(false));pg.appendChild(G.displayCard());var dc2=G.dataCard();if(dc2)pg.appendChild(dc2);m.appendChild(pg);
  if(S.disc===null){S.disc=[];loadDisc('')}
  if(!S.f.tplDone)F.loadTpls();
}
async function loadDisc(q){try{S.disc=await rpc('ptt_discover',{q:q||'',lim:30})}catch(e){S.disc=[];note(errText(e))}if(S.view==='home')renderMain()}
function discoverCard(){
  var c=h('div',{c:'card'},h('h3',{t:'공개 서버 찾기'}),h('p',{t:'서버 주인이 공개로 연 서버예요. 초대 링크 없이 참여할 수 있어요.'}));
  var f=h('form',{c:'row',onsubmit:function(e){e.preventDefault();loadDisc(f.elements.q.value.trim())}},h('input',{type:'text',name:'q',maxlength:'40',placeholder:'서버 이름·소개 검색','aria-label':'공개 서버 검색'}),h('button',{c:'btn',t:'찾기'}));c.appendChild(f);
  (S.disc||[]).forEach(function(x){c.appendChild(h('div',{c:'li'},h('div',{c:'av s',s:'background:'+x.color+';overflow:hidden'},x.icon_path?h('img',{src:pubUrl(x.icon_path),alt:'',s:'width:100%;height:100%;object-fit:cover'}):x.name.charAt(0).toUpperCase()),
    h('span',{c:'sp'},h('b',{t:x.name}),h('br'),h('small',{t:'멤버 '+x.members+'명 · '+(x.description||'')})),
    x.joined?h('button',{c:'btn',t:'열기',onclick:function(){S.pane='list';openServer(x.id)}}):h('button',{c:'btn p',t:'참여',onclick:function(){act(async function(){var id=await rpc('ptt_join_public',{sid:x.id});if(!F.joined(id)){return}await loadServers();await loadUnread();await openServer(id)})}})))});
  if(S.disc&&!S.disc.length)c.appendChild(h('p',{t:'공개된 서버가 아직 없어요.'}));return c}
function profileCard(){
  var pr=S.prof[me.id]||{status:'online',status_msg:'',bio:''};
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var a={sstatus:f.elements.st.value,smsg:f.elements.sm.value,sbio:f.elements.bio.value};
    act(async function(){await rpc('ptt_set_profile',a);S.prof[me.id]={user_id:me.id,status:a.sstatus,status_msg:a.smsg.trim(),bio:a.sbio.trim()};myPresence();title();renderChans();renderMembers();note('저장했어요')})}},
    h('h3',{t:'내 상태와 소개'}),h('p',{t:'모든 서버에 같이 보여요. "방해 금지"는 탭 제목의 멘션 숫자를 꺼요. "오프라인으로 보이기"는 접속 표시를 숨겨요.'}),
    h('select',{name:'st','aria-label':'상태'},[['online','접속 중'],['away','자리 비움'],['dnd','방해 금지'],['invisible','오프라인으로 보이기']].map(function(o){return h('option',{value:o[0],t:o[1],selected:pr.status===o[0]})})),
    h('input',{type:'text',name:'sm',maxlength:'60',v:pr.status_msg||'',placeholder:'상태 메시지 (60자)','aria-label':'상태 메시지'}),
    h('textarea',{name:'bio',maxlength:'190',rows:'3',placeholder:'소개 (190자)','aria-label':'소개',v:pr.bio||''}),h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function swatches(cur,on){var row=h('div',{c:'row',role:'group','aria-label':'서버 색'});COLORS.forEach(function(c){var b=h('button',{type:'button',c:'sw'+(c===cur?' on':''),s:'background:'+c,'aria-label':'색 '+c,onclick:function(){on(c);Array.prototype.forEach.call(row.children,function(x){x.classList.remove('on')});b.classList.add('on')}});row.appendChild(b)});return row}
async function showJoin(code){S.joinInfo=null;try{S.joinInfo=await rpc('ptt_invite_info',{icode:code});S.joinInfo.code=code}catch(e){S.joinInfo={valid:false,code:code}}S.view='join';setPane('chat')}
function viewJoin(m){
  m.appendChild(head(h('span',{c:'t',t:'초대'})));var i=S.joinInfo||{valid:false},pg=h('div',{c:'pg'}),c=h('div',{c:'card'});
  if(!i.valid||i.banned){c.appendChild(h('h3',{t:i.banned?'이 서버에서 차단됐어요':'쓸 수 없는 초대예요'}));c.appendChild(h('p',{t:i.banned?'참여할 수 없어요.':'만료됐거나 막힌 초대예요. 보낸 사람에게 새 링크를 부탁해 주세요.'}))}
  else if(i.joined){c.appendChild(h('h3',{t:'이미 참여한 서버예요'}));c.appendChild(h('button',{c:'btn p',t:'서버 열기',onclick:function(){openServer(i.server_id)}}))}
  else{c.appendChild(h('h3',{t:'"'+i.name+'" 서버에 초대받았어요'}));c.appendChild(h('p',{t:'멤버 '+i.members+'명'}));
    if(i.locked)c.appendChild(h('p',{t:'🔒 지금은 이 서버가 잠겨 있어 들어갈 수 없어요.'}));
    else if(i.pending)c.appendChild(h('p',{t:'⏳ 가입 신청을 보냈어요. 관리자가 승인하면 들어갈 수 있어요.'}));
    else c.appendChild(h('button',{c:'btn p',t:i.approval?'가입 신청하기':'참여하기',onclick:function(){act(async function(){var id=await rpc('ptt_join',{icode:i.code});if(!F.joined(id,i)){renderMain();return}await loadServers();await loadUnread();await openServer(id)})}}))}
  pg.appendChild(c);m.appendChild(pg);
}
async function loadInvites(){var r=await sb.from('ptt_invites').select('*').eq('server_id',S.cur.id).order('created_at',{ascending:false});S.invites=r.data||[]}
function viewInvite(m){
  m.appendChild(head(h('span',{c:'t',t:'초대 링크'}),h('span',{c:'tp',t:S.cur.name})));var pg=h('div',{c:'pg'});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var d=f.d.value,u=f.u.value;act(async function(){await rpc('ptt_create_invite',{sid:S.cur.id,days:d?+d:null,maxuses:u?+u:null});await loadInvites();renderMain()})}},
    h('h3',{t:'새 초대 링크'}),h('div',{c:'row'},h('label',null,'기간 ',h('select',{name:'d',s:'background:var(--bg4);border:0;border-radius:8px;padding:8px'},h('option',{value:'1',t:'1일'}),h('option',{value:'7',t:'7일',selected:true}),h('option',{value:'',t:'만료 없음'}))),
      h('label',null,'사용 횟수 ',h('select',{name:'u',s:'background:var(--bg4);border:0;border-radius:8px;padding:8px'},h('option',{value:'',t:'제한 없음'}),h('option',{value:'1',t:'1번'}),h('option',{value:'10',t:'10번'}),h('option',{value:'100',t:'100번'}))),
      h('button',{c:'btn p',t:'링크 만들기'})));pg.appendChild(f);
  var l=h('div',{c:'card'},h('h3',{t:'켜져 있는 링크'}));var now=Date.now(),any=false;
  S.invites.forEach(function(i){var dead=i.revoked||(i.expires_at&&new Date(i.expires_at)<now)||(i.max_uses&&i.uses>=i.max_uses);if(dead)return;any=true;var url=location.origin+'/?join='+i.code;
    l.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:url}),h('small',{t:(i.expires_at?fmt(i.expires_at)+'까지':'만료 없음')+' · '+i.uses+(i.max_uses?'/'+i.max_uses:'')+'번 사용'}),
      h('button',{c:'btn',t:'복사',onclick:function(e){copy(url,e.target)}}),h('button',{c:'btn d',t:'끄기',onclick:function(){act(async function(){await rpc('ptt_revoke_invite',{icode:i.code});await loadInvites();renderMain()})}})))});
  if(!any)l.appendChild(h('p',{t:'아직 없어요.'}));pg.appendChild(l);m.appendChild(pg);
}
function copy(t,btn){var done=function(){btn.textContent='복사됨';setTimeout(function(){btn.textContent='복사'},1500)};
  if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,function(){note('복사하지 못했어요. 직접 선택해 복사해 주세요')});else note('복사하지 못했어요. 직접 선택해 복사해 주세요')}
function mediaCard(kind){
  var em=kind==='emoji',list=em?S.emojis:S.stickers,max=em?50:20,c=h('div',{c:'card'}),fi=h('input',{type:'file',accept:'image/*','aria-label':em?'이모티콘 사진':'스티커 사진',s:'flex:1;min-width:0'});
  c.appendChild(h('h3',{t:(em?'서버 이모티콘 ':'서버 스티커 ')+list.length+'/'+max}));
  c.appendChild(h('p',{t:em?'글에 :이름: 으로 쓰고 반응에도 쓸 수 있어요. 이름은 영문·숫자·_ 2~20자. 128px로 줄여 저장해요.':'대화창의 🙂에서 누르면 스티커만 보내져요. 320px로 줄여 저장해요.'}));
  var f=h('form',{c:'row',onsubmit:function(e){e.preventDefault();var n=f.n.value.trim(),file=fi.files&&fi.files[0];
    if(em&&!/^[A-Za-z0-9_]{2,20}$/.test(n)){note('이름은 영문·숫자·_ 2~20자로 해 주세요');return}if(!em&&(!n||n.length>20)){note('이름은 1~20자로 해 주세요');return}if(!file){note('사진을 골라 주세요');return}
    var btn=f.querySelector('button');btn.disabled=true;
    act(async function(){var b=await shrink(file,em?128:320,em?256*1024:512*1024),path=await upload(b,kind);var args={sid:S.cur.id};args[em?'ename':'sname']=n;args[em?'epath':'spath']=path;try{await rpc(em?'ptt_add_emoji':'ptt_add_sticker',args)}catch(er){dropFile(path);throw er}
      await loadMedia(S.cur.id);renderMain()}).then(function(){btn.disabled=false})}},
    h('input',{type:'text',name:'n',maxlength:'20',placeholder:'이름','aria-label':'이름',s:'flex:0 0 120px'}),fi,h('button',{c:'btn p',t:'올리기'}));
  c.appendChild(f);
  var g=h('div',{c:'tg'});list.forEach(function(x){g.appendChild(h('div',{c:'li',s:'flex-direction:column;align-items:center;width:110px'},h('img',{src:pubUrl(x.path),alt:x.name,s:'max-width:80px;max-height:80px'}),h('small',{t:em?':'+x.name+':':x.name}),
    confirmBtn('삭제','d',function(){act(async function(){dropFile(await rpc(em?'ptt_del_emoji':'ptt_del_sticker',em?{eid:x.id}:{stid:x.id}));await loadMedia(S.cur.id);renderMain()})})))});
  c.appendChild(g);return c}
async function loadBans(){var r=await sb.from('ptt_bans').select('user_id,created_at').eq('server_id',S.cur.id);S.bans=r.data||[];await loadNames(S.bans.map(function(b){return b.user_id}))}
async function loadEvents(){var r=await sb.from('ptt_events').select('*').eq('server_id',S.cur.id).gte('starts_at',new Date(Date.now()-864e5).toISOString()).order('starts_at').limit(60);S.events=r.data||[];
  var ids=S.events.map(function(e){return e.id}),rs=ids.length?await sb.from('ptt_event_rsvp').select('event_id,user_id,status').in('event_id',ids):{data:[]};S.rsvp=rs.data||[];
  await loadNames(S.rsvp.map(function(x){return x.user_id}).concat(S.events.map(function(e){return e.created_by})));if(S.view==='events')renderMain()}
function viewEvents(m){
  m.appendChild(head(h('span',{c:'t',t:'이벤트'}),h('span',{c:'tp',t:S.cur.name}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';renderMain()}})));var pg=h('div',{c:'pg'});
  if(can('events')){var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var el=f.elements;if(!el.s.value){note('시작 시간을 골라 주세요');return}
      act(async function(){await rpc('ptt_create_event',{sid:S.cur.id,etitle:el.t.value,edescr:el.d.value,eplace:el.p.value,estart:new Date(el.s.value).toISOString(),eend:el.e.value?new Date(el.e.value).toISOString():null});await loadEvents()})}},
      h('h3',{t:'이벤트 만들기'}),h('input',{type:'text',name:'t',maxlength:'60',placeholder:'이벤트 이름','aria-label':'이벤트 이름'}),h('input',{type:'text',name:'p',maxlength:'60',placeholder:'장소 (선택)','aria-label':'장소'}),
      h('textarea',{name:'d',maxlength:'300',rows:'2',placeholder:'설명 (선택)','aria-label':'설명'}),
      h('div',{c:'row'},h('label',null,'시작 ',h('input',{type:'datetime-local',name:'s','aria-label':'시작 시간'})),h('label',null,'끝 ',h('input',{type:'datetime-local',name:'e','aria-label':'끝 시간'}))),h('div',{c:'row'},h('button',{c:'btn p',t:'만들기'})));pg.appendChild(f)}
  if(!S.events.length)pg.appendChild(h('p',{t:'예정된 이벤트가 없어요.',s:'color:var(--mu)'}));
  var now=Date.now();
  S.events.forEach(function(e){var st=new Date(e.starts_at).getTime(),en=e.ends_at?new Date(e.ends_at).getTime():st+36e5,tag=now>en?'지난 이벤트':now>=st?'진행 중':st-now<36e5?'곧 시작':'';
    var rs=S.rsvp.filter(function(x){return x.event_id===e.id}),mineSt=(rs.filter(function(x){return x.user_id===me.id})[0]||{}).status,names=function(k){return rs.filter(function(x){return x.status===k}).map(function(x){return nameOf(x.user_id)}).join(', ')};
    var c=h('div',{c:'card',s:now>en?'opacity:.6':''},h('h3',{t:e.title+(tag?'  · '+tag:'')}),h('p',{t:fmt(e.starts_at)+(e.ends_at?' ~ '+fmt(e.ends_at):'')+(e.place?' · '+e.place:'')+(e.created_by?' · '+nameOf(e.created_by)+' 님':'')}));
    if(e.descr)c.appendChild(h('p',{t:e.descr,s:'white-space:pre-wrap;color:var(--tx)'}));
    var row=h('div',{c:'row'});[['yes','참가'],['maybe','관심']].forEach(function(k){var n=rs.filter(function(x){return x.status===k[0]}).length;
      row.appendChild(h('button',{c:'btn'+(mineSt===k[0]?' p':''),title:names(k[0]),t:(mineSt===k[0]?'✓ ':'')+k[1]+' '+n,onclick:function(){act(async function(){await rpc('ptt_rsvp',{eid:e.id,st:mineSt===k[0]?'':k[0]});await loadEvents()})}}))});
    if(e.created_by===me.id||can('events'))row.appendChild(confirmBtn('지우기','d',function(){act(async function(){await rpc('ptt_delete_event',{eid:e.id});await loadEvents()})}));
    c.appendChild(row);pg.appendChild(c)});
  m.appendChild(pg)}
async function loadHooks(){if(!S.cur||!can('channels'))return;var r=await sb.from('ptt_webhooks').select('id,channel_id,name,created_at').eq('server_id',S.cur.id);S.hooks=r.data||[];if(S.view==='chset')renderMain()}
function hookCard(c){
  var box=h('div',{c:'card'},h('h3',{t:'웹훅 (밖에서 이 채널로 글 보내기)'}),h('p',{t:'만든 토큰으로 아래 주소에 POST하면 "봇" 표시가 붙은 글이 올라와요. 토큰은 만들 때 한 번만 보여요. 분당 20개까지예요.'}));
  S.hooks.filter(function(x){return x.channel_id===c.id}).forEach(function(w){box.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:w.name}),h('small',{t:fmt(w.created_at)}),confirmBtn('지우기','d',function(){act(async function(){await rpc('ptt_delete_webhook',{wid:w.id});await loadHooks()})})))});
  var f=h('form',{c:'row',onsubmit:function(e){e.preventDefault();var n=f.elements.n.value.trim();if(!n)return;act(async function(){var tok=await rpc('ptt_create_webhook',{cid:c.id,wname:n});S.newHook={tok:tok,name:n,cid:c.id};await loadHooks();renderMain()})}},
    h('input',{type:'text',name:'n',maxlength:'32',placeholder:'봇 이름','aria-label':'봇 이름'}),h('button',{c:'btn p',t:'웹훅 만들기'}));box.appendChild(f);
  if(S.newHook&&S.newHook.cid===c.id){var url=(sb.supabaseUrl||'https://<프로젝트>.supabase.co')+'/rest/v1/rpc/ptt_webhook_post',cmd="curl -X POST '"+url+"' -H 'apikey: "+(sb.supabaseKey||'<공개 키>')+"' -H 'Content-Type: application/json' -d '"+JSON.stringify({tok:S.newHook.tok,txt:'안녕하세요',uname:S.newHook.name})+"'";
    box.appendChild(h('p',{t:'"'+S.newHook.name+'" 웹훅이 만들어졌어요. 지금 복사해 두세요. 이 창을 벗어나면 토큰을 다시 볼 수 없어요.',s:'color:var(--tx)'}));
    var ta=h('textarea',{readonly:true,rows:'4','aria-label':'호출 예시',s:'font-family:monospace;font-size:12px'});ta.value=cmd;box.appendChild(ta);
    box.appendChild(h('div',{c:'row'},h('button',{c:'btn',t:'복사',onclick:function(e){copy(cmd,e.target)}})))}
  return box}
var OGQ=[],OGN=0;
function ogGet(url){if(S.prev[url])return S.prev[url];
  try{var ls=JSON.parse(lsGet('ptt_og')||'{}'),e=ls[url];if(e&&Date.now()-e.at<6048e5)return S.prev[url]=Promise.resolve(e.d)}catch(e){}
  return S.prev[url]=new Promise(function(ok){OGQ.push([url,ok]);ogPump()})}
function ogPump(){while(OGN<3&&OGQ.length){var j=OGQ.shift();OGN++;(function(j){
  if(S.ogOff){OGN--;j[1](null);return}
  fetch('/_og?u='+encodeURIComponent(j[0]),{credentials:'omit'}).then(function(r){var ct=r.headers.get('content-type')||'';if(r.status===403||r.status===404||!/json/.test(ct)){S.ogOff=true;return null}return r.json()}).catch(function(){return null}).then(function(d){OGN--;
    if(d&&typeof d==='object'&&(d.t||d.d)){ogSave(j[0],d);j[1](d)}else j[1](null);ogPump()})})(j)}}
function ogSave(url,d){try{var ls=JSON.parse(lsGet('ptt_og')||'{}');ls[url]={at:Date.now(),d:d};var ks=Object.keys(ls);if(ks.length>150)ks.sort(function(a,b){return ls[a].at-ls[b].at}).slice(0,ks.length-120).forEach(function(k){delete ls[k]});lsSet('ptt_og',JSON.stringify(ls))}catch(e){}}
function prevEl(url){var box=h('div',{c:'lp',s:'display:none'});
  ogGet(url).then(function(d){if(!d||!box)return;box.style.display='';box.appendChild(h('div',{c:'lpt'},d.s?h('small',{t:d.s}):null,h('a',{href:url,target:'_blank',rel:'noopener noreferrer',t:d.t||url}),d.d?h('p',{t:d.d}):null));
    if(d.i)box.appendChild(h('img',{src:d.i,alt:'',loading:'lazy',referrerpolicy:'no-referrer',onerror:function(){this.remove()}}))});return box}
async function setMute(scope,ref,v){var hrs=v==='on'?0:v==='forever'?null:+v;await act(async function(){await rpc('ptt_set_mute',{mscope:scope,mref:ref,hours:hrs});if(hrs===0)delete S.mutes[ref];else S.mutes[ref]=hrs===null?Infinity:Date.now()+hrs*36e5;title();renderRail();renderChans();renderMain()})}
function muteSel(scope,ref){var t=S.mutes[ref],on=t!=null&&t>Date.now(),opts=[['on','알림 켜짐'],['1','1시간 끄기'],['8','8시간 끄기'],['24','24시간 끄기'],['forever','계속 끄기']];
  if(on&&t!==Infinity)opts.splice(1,0,['keep','~'+new Date(t).toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})+'까지 꺼짐']);
  var sel=h('select',{'aria-label':'알림 끄기',onchange:function(){if(sel.value!=='keep')setMute(scope,ref,sel.value)}},opts.map(function(o){return h('option',{value:o[0],t:o[1],selected:(o[0]==='on'&&!on)||(o[0]==='forever'&&on&&t===Infinity)||(o[0]==='keep')})}));return sel}
function notifyCard(withServer){
  var perm=window.Notification?Notification.permission:'unsupported',c=h('div',{c:'card'},h('h3',{t:'알림'}),h('p',{t:'탭이 열려 있을 때 소리와 브라우저 알림을 보내요. 브라우저를 닫으면 알림은 오지 않아요. "방해 금지" 상태에서는 모두 꺼져요.'}));
  var lv=h('select',{'aria-label':'알림 받을 글',onchange:function(){lsSet('ptt_nl',lv.value)}},[['0','알림 끔'],['m','나를 멘션한 글만'],['a','새 글 모두']].map(function(o){return h('option',{value:o[0],t:o[1],selected:(lsGet('ptt_nl')||'0')===o[0]})}));
  c.appendChild(h('div',{c:'row'},h('label',null,'받을 글 ',lv)));
  c.appendChild(h('label',null,h('input',{type:'checkbox',checked:lsGet('ptt_snd')==='1',onchange:function(e){lsSet('ptt_snd',e.target.checked?'1':'0');if(e.target.checked)beep()}}),' 소리 내기'));
  c.appendChild(h('div',{c:'row'},perm==='granted'?h('span',{t:'브라우저 알림 허용됨',s:'color:var(--mu)'}):perm==='denied'?h('span',{t:'브라우저에서 알림이 막혀 있어요. 주소창의 사이트 설정에서 허용해 주세요.',s:'color:var(--mu)'}):perm==='unsupported'?h('span',{t:'이 브라우저는 알림을 지원하지 않아요.',s:'color:var(--mu)'}):h('button',{c:'btn',t:'브라우저 알림 허용',onclick:function(){Notification.requestPermission().then(function(){renderMain()})}})));
  c.appendChild(G.pushRow());
  c.appendChild(h('label',null,h('input',{type:'checkbox',checked:lsGet('ptt_prev')!=='0',onchange:function(e){lsSet('ptt_prev',e.target.checked?'1':'0');note(e.target.checked?'새로 열리는 글부터 미리보기가 보여요':'')}}),' 링크 미리보기 보기 (링크한 사이트에 접속해 제목·그림을 가져와요)'));
  if(withServer&&S.cur){c.appendChild(h('h4',{t:S.cur.name+' 서버',s:'margin:6px 0 0'}));c.appendChild(h('div',{c:'row'},h('label',null,'서버 전체 ',muteSel('server',S.cur.id))));
    S.chans.forEach(function(ch){c.appendChild(h('div',{c:'row'},h('label',{s:'min-width:120px'},(ch.private?'🔒 ':'# ')+ch.name),muteSel('channel',ch.id)))})}
  return c}
function infoCard(){
  var s=S.cur,own=myRole()==='owner';
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_set_info',{sid:s.id,sdesc:f.elements.d.value,swelcome:f.elements.w.value,srules:f.elements.r.value,sreq:f.elements.q.checked,spublic:f.elements.p.checked});await loadServers();renderChans();renderMain();note('저장했어요')})}},
    h('h3',{t:'서버 소개·환영·규칙'}),h('p',{t:'소개(200자)는 공개 서버 목록에, 환영 인사(500자)와 규칙(1500자)은 서버의 "소개" 화면에 보여요.'}),
    h('input',{type:'text',name:'d',maxlength:'200',v:s.description||'',placeholder:'한 줄 소개','aria-label':'서버 소개'}),
    h('textarea',{name:'w',maxlength:'500',rows:'3',placeholder:'환영 인사','aria-label':'환영 인사',v:s.welcome||''}),
    h('textarea',{name:'r',maxlength:'1500',rows:'5',placeholder:'규칙','aria-label':'규칙',v:s.rules||''}),
    h('label',null,h('input',{type:'checkbox',name:'q',checked:!!s.require_rules}),' 새로 들어오는 사람은 규칙에 동의해야 글을 쓸 수 있어요'),
    h('label',null,h('input',{type:'checkbox',name:'p',checked:!!s.is_public,disabled:!own}),' 공개 서버 (누구나 찾아서 참여, 서버 주인만 바꿀 수 있어요)'),
    h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function artCard(){
  var c=h('div',{c:'card'},h('h3',{t:'서버 아이콘과 배너'}),h('p',{t:'아이콘은 256px, 배너는 폭 1200px로 줄여 저장해요. 사진은 2MB까지예요.'}));
  [['icon','아이콘',256],['banner','배너',1200]].forEach(function(k){var fi=h('input',{type:'file',accept:'image/*','aria-label':k[1]+' 사진',s:'flex:1;min-width:0'}),has=S.cur[k[0]+'_path'];
    c.appendChild(h('div',{c:'row'},h('b',{t:k[1],s:'width:48px'}),has?h('img',{src:pubUrl(has),alt:'',s:'height:36px;max-width:90px;border-radius:6px;object-fit:cover'}):null,fi,
      h('button',{c:'btn p',t:'올리기',onclick:function(){var file=fi.files&&fi.files[0];if(!file){note('사진을 골라 주세요');return}
        act(async function(){var b=await shrink(file,k[2],0),path=await upload(b,k[0]),old;try{old=await rpc('ptt_set_art',{sid:S.cur.id,kind:k[0],spath:path})}catch(er){dropFile(path);throw er}dropFile(old);await loadServers();render()})}}),
      has?confirmBtn('지우기','d',function(){act(async function(){dropFile(await rpc('ptt_set_art',{sid:S.cur.id,kind:k[0],spath:null}));await loadServers();render()})}):null))});
  return c}
function viewRules(m){
  var s=S.cur;m.appendChild(head(h('span',{c:'t',t:'서버 소개'}),h('span',{c:'tp',t:s.name})));var pg=h('div',{c:'pg'}),c=h('div',{c:'card'});
  if(s.banner_path)c.appendChild(h('img',{src:pubUrl(s.banner_path),alt:'',s:'width:100%;max-height:140px;object-fit:cover;border-radius:8px'}));
  c.appendChild(h('h3',{t:s.name}));if(s.description)c.appendChild(h('p',{t:s.description}));
  if(s.welcome){c.appendChild(h('h4',{t:'환영해요',s:'margin:6px 0 0'}));c.appendChild(h('p',{t:s.welcome,s:'white-space:pre-wrap;color:var(--tx)'}))}
  if(s.rules){c.appendChild(h('h4',{t:'규칙',s:'margin:6px 0 0'}));c.appendChild(h('p',{t:s.rules,s:'white-space:pre-wrap;color:var(--tx)'}))}
  if(!s.welcome&&!s.rules&&!s.description)c.appendChild(h('p',{t:'아직 소개가 없어요.'}));
  var sr=S.roles.filter(function(r){return r.selfassign});
  if(sr.length){c.appendChild(h('h4',{t:'역할 고르기',s:'margin:6px 0 0'}));var rw=h('div',{c:'row'});sr.forEach(function(r){var on=(S.mr[me.id]||[]).indexOf(r.id)>=0;rw.appendChild(h('button',{c:'btn'+(on?' p':''),s:'border-left:6px solid '+r.color,t:(on?'✓ ':'')+r.name,onclick:function(){act(async function(){await rpc('ptt_assign_role',{sid:s.id,uid:me.id,rid:r.id,v:!on});await loadRoles();renderMembers();renderMain()})}}))});c.appendChild(rw)}
  c.appendChild(h('div',{c:'row'},needsAgree()?h('button',{c:'btn p',t:'규칙에 동의하고 시작',onclick:function(){act(async function(){await rpc('ptt_agree',{sid:s.id});var mm=memberOf(me.id);if(mm)mm.agreed_at=new Date().toISOString();S.view='chat';render()})}}):h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';renderMain()}})));
  pg.appendChild(c);m.appendChild(pg)}
function rolesCard(){
  var c=h('div',{c:'card'},h('h3',{t:'역할 '+S.roles.length+'/15'}),h('p',{t:'역할마다 색과 권한을 정해요. 서버 주인·관리자는 모든 권한이 있어요. 역할은 멤버 목록에서 사람을 눌러 줄 수 있고, "스스로 고르기"를 켠 역할은 누구나 서버 설정에서 켜고 끌 수 있어요.'}));
  S.roles.forEach(function(r){c.appendChild(roleForm(r))});if(S.roles.length<15)c.appendChild(roleForm(null));return c}
function roleForm(r){
  var f=h('form',{c:'rl',onsubmit:function(e){e.preventDefault();var perms=PERMS.filter(function(x){return f.elements['p_'+x[0]].checked}).map(function(x){return x[0]});
    act(async function(){var a={rname:f.elements.n.value,rcolor:f.elements.c.value,rperms:perms,rself:f.elements.sa.checked};if(r){a.rid=r.id;await rpc('ptt_edit_role',a)}else{a.sid=S.cur.id;await rpc('ptt_create_role',a)}await loadRoles();renderMembers();renderMain()})}},
    h('div',{c:'row'},h('input',{type:'color',name:'c',v:r?r.color:'#a79b8c','aria-label':'역할 색',s:'width:40px;height:36px;padding:0;border:0;background:none;flex:none'}),h('input',{type:'text',name:'n',maxlength:'20',v:r?r.name:'',placeholder:r?'':'새 역할 이름','aria-label':'역할 이름'}),
      h('button',{c:'btn p',t:r?'저장':'만들기'}),r?confirmBtn('삭제','d',function(){act(async function(){await rpc('ptt_delete_role',{rid:r.id});await loadRoles();renderMembers();renderMain()})}):null),
    h('div',{c:'pm'},PERMS.map(function(x){return h('label',null,h('input',{type:'checkbox',name:'p_'+x[0],checked:!!(r&&r.perms.indexOf(x[0])>=0)}),' '+x[1])}),
      h('label',null,h('input',{type:'checkbox',name:'sa',checked:!!(r&&r.selfassign)}),' 스스로 고르기 (누구나 켜고 끌 수 있어요)')));
  return f}
async function loadAudit(){var r=await sb.from('ptt_audit').select('*').eq('server_id',S.cur.id).order('id',{ascending:false}).limit(100);S.audit=r.data||[];
  var ids=[];S.audit.forEach(function(a){ids.push(a.actor);if(a.target&&UID.test(a.target))ids.push(a.target)});await loadNames(ids);if(S.view==='audit')renderMain()}
function viewAudit(m){
  m.appendChild(head(h('span',{c:'t',t:'감사 로그'}),h('span',{c:'tp',t:S.cur.name}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='server';renderMain()}})));
  var pg=h('div',{c:'pg'});if(!S.audit.length)pg.appendChild(h('p',{t:'기록이 없어요.',s:'color:var(--mu)'}));
  S.audit.forEach(function(a){var tg=a.target?(UID.test(a.target)?nameOf(a.target):a.target):'';
    pg.appendChild(h('div',{c:'li'},h('span',{c:'sp'},h('b',{t:a.actor?nameOf(a.actor):'알 수 없음'}),' '+(tg?'· '+tg+' · ':'· ')+(ACT[a.action]||a.action)+(a.detail?' ('+a.detail+')':'')),h('small',{t:fmt(a.created_at)})))});
  m.appendChild(pg)}
function viewReports(m){
  m.appendChild(head(h('span',{c:'t',t:'신고함'}),h('span',{c:'tp',t:S.cur.name}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='server';renderMain()}})));
  var pg=h('div',{c:'pg'});if(!S.rpts.length)pg.appendChild(h('p',{t:'처리할 신고가 없어요.',s:'color:var(--mu)'}));
  S.rpts.forEach(function(x){
    var done=function(a){return function(){act(async function(){((await rpc('ptt_resolve_report',{rid:x.id,sact:a}))||[]).forEach(function(pt){dropFile(pt)});await loadReports()})}};
    var c=h('div',{c:'card'},h('div',{c:'row'},h('b',{t:RSN[x.reason]||x.reason}),h('small',{t:fmt(x.created_at)})),
      h('p',{t:'“'+x.snap+'”',s:'white-space:pre-wrap;word-break:break-word'}),
      h('small',{t:'쓴 사람 '+(x.target?nameOf(x.target):'웹훅')+' · 신고한 사람 '+nameOf(x.reporter)+(x.note?' · '+x.note:'')}));
    c.appendChild(h('div',{c:'row'},
      h('button',{c:'btn',t:'글로 가기',onclick:function(){act(function(){S.pane='chat';return openChan(x.channel_id,x.msg_id,true)})}}),
      h('button',{c:'btn',t:'무시',onclick:done('dismiss')}),
      confirmBtn('글 지우기','d',done('delete')),
      (x.target&&can('members'))?confirmBtn('지우고 10분 타임아웃','d',done('timeout')):null));
    pg.appendChild(c)});
  m.appendChild(pg)}
function automodCard(){
  var a=S.automod;if(!a||a.sid!==S.cur.id)return null;
  var opts=function(base,v,lab){var l=base.slice();if(!l.some(function(o){return o[0]===v}))l.push([v,lab(v)]);return l.sort(function(p,q){return p[0]-q[0]})};
  var mxo=opts([[0,'끔'],[1,'1명'],[3,'3명'],[5,'5명'],[10,'10명']],a.max_mentions,function(v){return v+'명'}),spo=opts([[0,'끔'],[3,'10초에 3개'],[5,'10초에 5개'],[10,'10초에 10개']],a.spam_n,function(v){return '10초에 '+v+'개'});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();var ws=f.elements.w.value.split(/[\n,]+/).map(function(x){return x.trim()}).filter(Boolean);
    act(async function(){await rpc('ptt_set_automod',{sid:S.cur.id,senabled:f.elements.on.checked,swords:ws,slinks:f.elements.ln.checked,smax:+f.elements.mx.value||0,sspam:+f.elements.sp.value||0});await loadAutomod();renderMain();note('저장했어요')})}},
    h('h3',{t:'자동 관리'}),h('p',{t:'규칙에 걸리는 글은 올라가지 않고, 쓴 사람에게 이유가 보여요. 글 지우기 권한이 있는 사람과 관리자는 걸리지 않아요. 웹훅 글은 검사하지 않아요.'}),
    h('label',null,h('input',{type:'checkbox',name:'on',checked:a.enabled}),' 켜기'),
    h('textarea',{name:'w',rows:'3',maxlength:'1500',placeholder:'금지 단어 (쉼표나 줄바꿈으로 나눠요, 50개까지. 대소문자 구분 없이 글 어디에 들어 있어도 걸려요)','aria-label':'금지 단어',v:a.words.join('\n')}),
    h('label',null,h('input',{type:'checkbox',name:'ln',checked:a.links}),' 링크 막기'),
    h('label',null,'멘션 한도 ',h('select',{name:'mx'},mxo.map(function(o){return h('option',{value:String(o[0]),t:o[1],selected:o[0]===a.max_mentions})}))),
    h('label',null,'도배 막기 ',h('select',{name:'sp'},spo.map(function(o){return h('option',{value:String(o[0]),t:o[1],selected:o[0]===a.spam_n})}))),
    h('div',{c:'row'},h('button',{c:'btn p',t:'저장'})));
  return f}
function reportsCard(){return h('div',{c:'card'},h('h3',{t:'신고함'}),h('p',{t:'멤버가 신고한 글을 확인하고 무시하거나 지울 수 있어요.'}),h('div',{c:'row'},h('button',{c:'btn',t:'신고함 열기'+(S.rptN?' ('+S.rptN+')':''),onclick:function(){S.view='reports';S.rpts=[];renderMain();loadReports()}})))}
function aclCard(c){
  var rows=S.acl.filter(function(a){return a.channel_id===c.id}),box=h('div',{c:'card'},h('h3',{t:'접근과 글쓰기'}));
  box.appendChild(h('p',{t:c.private?'비공개 채널이에요. 아래 목록의 역할·사람(과 관리자)만 볼 수 있고, "글쓰기 가능"인 대상만 쓸 수 있어요.':c.write_role==='admin'?'공지 채널이에요. 아래 목록에서 "글쓰기 가능"인 대상은 관리자가 아니어도 쓸 수 있어요.':'공개 채널이에요. 아래 목록에 "보기만"으로 넣은 역할·사람은 글을 쓸 수 없어요.'}));
  box.appendChild(h('div',{c:'row'},h('button',{c:'btn'+(c.private?' p':''),t:c.private?'비공개 끄기':'비공개로 바꾸기',onclick:function(){act(async function(){await rpc('ptt_set_private',{cid:c.id,v:!c.private});await refreshChans();renderMain()})}})));
  rows.forEach(function(a){var nm=a.kind==='role'?'역할 · '+((S.roles.filter(function(r){return r.id===a.role_id})[0]||{}).name||'?'):'사람 · '+nameOf(a.user_id);
    box.appendChild(h('div',{c:'li'},h('span',{c:'sp',t:nm}),
      h('button',{c:'btn',t:a.can_send?'글쓰기 가능':'보기만',onclick:function(){act(async function(){await rpc('ptt_set_acl',{cid:c.id,akind:a.kind,rid:a.role_id,uid:a.user_id,cansend:!a.can_send});await loadAcl();renderMain()})}}),
      h('button',{c:'btn d',t:'빼기',onclick:function(){act(async function(){await rpc('ptt_set_acl',{cid:c.id,akind:a.kind,rid:a.role_id,uid:a.user_id,cansend:true,remove:true});await loadAcl();renderMain()})}})))});
  var f=h('form',{c:'row',onsubmit:function(e){e.preventDefault();var v=f.elements.t.value;if(!v)return;var k=v.charAt(0),id=v.slice(2);
    act(async function(){await rpc('ptt_set_acl',{cid:c.id,akind:k==='r'?'role':'member',rid:k==='r'?id:null,uid:k==='m'?id:null,cansend:f.elements.w.value==='1'});await loadAcl();renderMain()})}},
    h('select',{name:'t','aria-label':'대상'},h('option',{value:'',t:'대상 고르기'}),S.roles.map(function(r){return h('option',{value:'r:'+r.id,t:'역할 · '+r.name})}),S.members.filter(function(x){return x.role==='member'}).map(function(x){return h('option',{value:'m:'+x.user_id,t:'사람 · '+nameOf(x.user_id)})})),
    h('select',{name:'w','aria-label':'권한'},h('option',{value:'1',t:'글쓰기 가능'}),h('option',{value:'0',t:'보기만'})),h('button',{c:'btn p',t:'추가'}));
  box.appendChild(f);return box}
function viewServer(m){
  m.appendChild(head(h('span',{c:'t',t:'서버 설정'}),h('span',{c:'tp',t:S.cur.name})));var pg=h('div',{c:'pg'}),sid=S.cur.id;
  pg.appendChild(profileCard());pg.appendChild(notifyCard(true));pg.appendChild(G.displayCard());
  var nf=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_set_nick',{sid:sid,nname:nf.n.value});var me2=memberOf(me.id);if(me2)me2.nick=nf.n.value.trim()||null;note('');renderMembers();renderChans()})}},h('h3',{t:'이 서버에서 쓸 별명'}),
    h('div',{c:'row'},h('input',{type:'text',name:'n',maxlength:'30',v:(memberOf(me.id)||{}).nick||'',placeholder:'비우면 계정 이름','aria-label':'별명'}),h('button',{c:'btn',t:'저장'})));pg.appendChild(nf);
  if(myRole()==='owner'){var pick=S.cur.color,ef=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_edit_server',{sid:sid,sname:ef.n.value,scolor:pick});await loadServers();render()})}},h('h3',{t:'서버 이름과 색'}),
      h('div',{c:'row'},h('input',{type:'text',name:'n',maxlength:'30',v:S.cur.name,'aria-label':'서버 이름'}),h('button',{c:'btn p',t:'저장'})),swatches(pick,function(c){pick=c}));pg.appendChild(ef)}
  if(can('bans')){var bc=h('div',{c:'card'},h('h3',{t:'차단 목록'}));if(!S.bans.length)bc.appendChild(h('p',{t:'차단한 사람이 없어요.'}));
    S.bans.forEach(function(b){bc.appendChild(h('div',{c:'li'},avatar(b.user_id,'s'),h('span',{c:'sp',t:nameOf(b.user_id)}),h('button',{c:'btn',t:'차단 풀기',onclick:function(){act(async function(){await rpc('ptt_unban',{sid:sid,uid:b.user_id});await loadBans();renderMain()})}})))});pg.appendChild(bc)}
  var sr=S.roles.filter(function(r){return r.selfassign});
  if(sr.length){var rc=h('div',{c:'card'},h('h3',{t:'내 역할 고르기'}),h('p',{t:'눌러서 켜고 끌 수 있는 역할이에요.'}));var rw=h('div',{c:'row'});
    sr.forEach(function(r){var on=(S.mr[me.id]||[]).indexOf(r.id)>=0;rw.appendChild(h('button',{c:'btn'+(on?' p':''),s:'border-left:6px solid '+r.color,t:(on?'✓ ':'')+r.name,onclick:function(){act(async function(){await rpc('ptt_assign_role',{sid:sid,uid:me.id,rid:r.id,v:!on});await loadRoles();renderMembers();renderMain()})}}))});rc.appendChild(rw);pg.appendChild(rc)}
  if(isAdmin()){pg.appendChild(infoCard());pg.appendChild(artCard());pg.appendChild(rolesCard())}
  F.settingsCards(pg);
  if(can('messages'))pg.appendChild(reportsCard());
  if(isAdmin()){var amc=automodCard();if(amc)pg.appendChild(amc)}
  if(can('audit'))pg.appendChild(h('div',{c:'card'},h('h3',{t:'감사 로그'}),h('p',{t:'누가 무엇을 바꿨는지 최근 기록을 볼 수 있어요. 서버마다 최근 1000건만 남아요.'}),h('div',{c:'row'},h('button',{c:'btn',t:'감사 로그 열기',onclick:function(){S.view='audit';S.audit=[];renderMain();loadAudit()}}))));
  if(can('emojis')){pg.appendChild(mediaCard('emoji'));pg.appendChild(mediaCard('sticker'))}
  var dc=h('div',{c:'card'},h('h3',{t:myRole()==='owner'?'서버 삭제':'서버 나가기'}));
  if(myRole()==='owner'){dc.appendChild(h('p',{t:'서버와 모든 채널·글이 지워져요. 되돌릴 수 없어요. 주인을 넘기려면 멤버 목록에서 사람을 눌러 주세요.'}));dc.appendChild(confirmBtn('서버 삭제','d',function(){act(async function(){await purgeFiles(sid);await rpc('ptt_delete_server',{sid:sid});await goneFrom(sid)})}))}
  else{dc.appendChild(h('p',{t:'나가도 초대 링크로 다시 들어올 수 있어요.'}));dc.appendChild(confirmBtn('서버 나가기','d',function(){act(async function(){await rpc('ptt_leave',{sid:sid});await goneFrom(sid)})}))}
  pg.appendChild(dc);m.appendChild(pg);
}
function viewChset(m){
  var c=S.chans.filter(function(x){return x.id===S.sel})[0];if(!c){S.view='chat';return renderMain()}
  m.appendChild(head(h('span',{c:'t',t:'# '+c.name+' 설정'})));var pg=h('div',{c:'pg'});
  var f=h('form',{c:'card',onsubmit:function(e){e.preventDefault();act(async function(){await rpc('ptt_edit_channel',{cid:c.id,cname:f.n.value,ccat:f.k.value,ctopic:f.t.value,cwrite:f.w.value,cslow:+f.s.value});await refreshChans();S.view='chat';renderMain()})}},
    h('h3',{t:'채널 설정'}),h('input',{type:'text',name:'n',maxlength:'30',v:c.name,'aria-label':'채널 이름'}),h('input',{type:'text',name:'k',maxlength:'20',v:c.cat,'aria-label':'분류'}),h('input',{type:'text',name:'t',maxlength:'100',v:c.topic||'',placeholder:'채널 설명','aria-label':'채널 설명'}),
    h('label',null,'글쓰기 ',h('select',{name:'w'},h('option',{value:'all',t:'모두',selected:c.write_role==='all'}),h('option',{value:'admin',t:'관리자만 (공지용)',selected:c.write_role==='admin'}))),
    h('label',null,'천천히 모드 ',h('select',{name:'s'},[[0,'끔'],[5,'5초'],[15,'15초'],[60,'1분'],[600,'10분']].map(function(o){return h('option',{value:String(o[0]),t:o[1],selected:c.slow===o[0]})}))),
    h('div',{c:'row'},h('button',{c:'btn p',t:'저장'}),h('button',{type:'button',c:'btn',t:'위로',onclick:function(){act(async function(){await rpc('ptt_move_channel',{cid:c.id,dir:-1});await refreshChans()})}}),h('button',{type:'button',c:'btn',t:'아래로',onclick:function(){act(async function(){await rpc('ptt_move_channel',{cid:c.id,dir:1});await refreshChans()})}}),
      h('button',{type:'button',c:'btn',t:'닫기',onclick:function(){S.view='chat';renderMain()}})));
  pg.appendChild(f);pg.appendChild(X.kindCard(c));pg.appendChild(X.followCard(c));pg.appendChild(aclCard(c));pg.appendChild(hookCard(c));pg.appendChild(h('div',{c:'card'},h('h3',{t:'채널 삭제'}),h('p',{t:'채널의 모든 글이 지워져요.'}),confirmBtn('채널 삭제','d',function(){act(async function(){await rpc('ptt_delete_channel',{cid:c.id});S.view='chat';await refreshChans();if(S.ch&&S.ch.id===c.id)await openChan(S.chans[0].id);else renderMain()})})));
  m.appendChild(pg);
}
function parseQ(q){var f={text:[],from:null,inch:null,has:null,after:null,before:null,pinned:false};
  String(q||'').split(/\s+/).forEach(function(w){if(!w)return;var m=/^(from|in|has|after|before|pinned):(.+)$/i.exec(w);if(!m){f.text.push(w);return}var k=m[1].toLowerCase(),v=m[2];
    if(k==='from')f.from=v.replace(/^@/,'').toLowerCase();else if(k==='in')f.inch=v.replace(/^#/,'').toLowerCase();else if(k==='has')f.has=v.toLowerCase();else if(k==='pinned')f.pinned=/^(true|yes|1)$/i.test(v);
    else if(/^\d{4}-\d{2}-\d{2}$/.test(v))f[k]=v;else f.text.push(w)});f.text=f.text.join(' ');return f}
async function doSearch(q){
  S.q=q;var f=parseQ(q);if(!q||!(f.text||f.from||f.inch||f.has||f.after||f.before||f.pinned)){S.view='chat';S.q='';return renderMain()}
  var none=function(){S.found=[];S.view='search';renderMain()},qq=sb.from('ptt_msgs').select('id,channel_id,user_id,body,created_at,kind,image_path,has_att').eq('server_id',S.cur.id);
  if(f.text)qq=qq.ilike('body','%'+f.text.replace(/[%_\\]/g,'\\$&')+'%');
  if(f.from){var u=S.members.filter(function(x){return userOf(x.user_id).toLowerCase()===f.from||nameOf(x.user_id).toLowerCase()===f.from})[0];if(!u)return none();qq=qq.eq('user_id',u.user_id)}
  if(f.inch){var c=S.chans.filter(function(x){return x.name.toLowerCase().replace(/\s+/g,'_')===f.inch})[0];if(!c)return none();qq=qq.eq('channel_id',c.id)}
  if(f.has==='image'||f.has==='사진'||f.has==='file'||f.has==='파일')qq=qq.eq('has_att',true);else if(f.has==='sticker'||f.has==='스티커')qq=qq.eq('kind','sticker');else if(f.has==='link'||f.has==='링크')qq=qq.ilike('body','%http%');
  if(f.after)qq=qq.gte('created_at',new Date(f.after+'T00:00:00').toISOString());if(f.before)qq=qq.lt('created_at',new Date(f.before+'T00:00:00').toISOString());if(f.pinned)qq=qq.eq('pinned',true);
  var r=await qq.order('id',{ascending:false}).limit(50);
  S.found=r.data||[];await loadNames(S.found.map(function(x){return x.user_id}));S.view='search';renderMain();
}
function searchForm(){
  var f0=parseQ(S.q),sel=function(n,l,items,cur){return h('select',{name:n,'aria-label':l},h('option',{value:'',t:l+' 전체'}),items.map(function(o){return h('option',{value:o[0],t:o[1],selected:cur===o[0]})}))};
  var f=h('form',{c:'card',s:'max-width:none',onsubmit:function(e){e.preventDefault();var el=f.elements,t=[el.t.value.trim()];if(el.from.value)t.push('from:'+el.from.value);if(el.inch.value)t.push('in:'+el.inch.value);if(el.has.value)t.push('has:'+el.has.value);
      if(el.after.value)t.push('after:'+el.after.value);if(el.before.value)t.push('before:'+el.before.value);if(el.pin.checked)t.push('pinned:true');doSearch(t.filter(Boolean).join(' '))}},
    h('div',{c:'row'},h('input',{type:'text',name:'t',v:f0.text,placeholder:'검색어','aria-label':'검색어'}),h('button',{c:'btn p',t:'검색'})),
    h('div',{c:'row'},sel('from','작성자',S.members.filter(function(x){return userOf(x.user_id)}).map(function(x){return [userOf(x.user_id).toLowerCase(),nameOf(x.user_id)]}),f0.from),
      sel('inch','채널',S.chans.map(function(x){return [x.name.toLowerCase().replace(/\s+/g,'_'),'# '+x.name]}),f0.inch),
      sel('has','종류',[['image','사진·파일'],['link','링크'],['sticker','스티커']],f0.has==='사진'?'image':f0.has==='링크'?'link':f0.has==='스티커'?'sticker':f0.has)),
    h('div',{c:'row'},h('label',null,'부터 ',h('input',{type:'date',name:'after',v:f0.after||'','aria-label':'시작 날짜'})),h('label',null,'까지(전날) ',h('input',{type:'date',name:'before',v:f0.before||'','aria-label':'끝 날짜'})),h('label',null,h('input',{type:'checkbox',name:'pin',checked:f0.pinned}),' 고정한 글만')));
  return f}
function viewSearch(m){
  m.appendChild(head(h('span',{c:'t',t:'검색'}),h('span',{c:'tp',t:'"'+S.q+'" '+S.found.length+'건'}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';S.q='';renderMain()}})));
  var pg=h('div',{c:'pg'});pg.appendChild(searchForm());if(!S.found.length)pg.appendChild(h('p',{t:'찾은 글이 없어요.',s:'color:var(--mu)'}));
  S.found.forEach(function(x){var c=S.chans.filter(function(k){return k.id===x.channel_id})[0];pg.appendChild(h('button',{c:'sr-item',onclick:function(){openChan(x.channel_id,x.id,true)}},h('small',{t:'#'+(c?c.name:'?')+' · '+nameOf(x.user_id)+' · '+fmt(x.created_at)}),h('div',{t:(x.body||(x.kind==='sticker'?'[스티커]':'[사진·파일]')).slice(0,200)})))});
  m.appendChild(pg);
}
async function loadPins(){var r=await sb.from('ptt_msgs').select('id,channel_id,user_id,body,created_at').eq('channel_id',S.ch.id).eq('pinned',true).order('id',{ascending:false});S.pinsList=r.data||[];await loadNames(S.pinsList.map(function(x){return x.user_id}));if(S.view==='pins')renderMain()}
function viewPins(m){
  m.appendChild(head(h('span',{c:'t',t:'📌 고정한 글'}),h('span',{c:'tp',t:'# '+S.ch.name}),h('button',{c:'btn',t:'닫기',onclick:function(){S.view='chat';renderMain()}})));
  var pg=h('div',{id:'pinsPane',c:'pg'});if(!S.pinsList.length)pg.appendChild(h('p',{t:'고정한 글이 없어요.',s:'color:var(--mu)'}));
  S.pinsList.forEach(function(x){pg.appendChild(h('button',{c:'sr-item',onclick:function(){openChan(x.channel_id,x.id)}},h('small',{t:nameOf(x.user_id)+' · '+fmt(x.created_at)}),h('div',{t:x.body.slice(0,200)})))});m.appendChild(pg);
}

/* ───────── 대화 화면 ───────── */
function viewChat(m){
  var c=S.ch,na=needsAgree(),ro=!canSend(c)||na,mm=memberOf(me.id),mu=mm&&mm.muted_until&&new Date(mm.muted_until)>new Date()&&myRole()==='member';
  m.appendChild(head(h('span',{c:'t',t:(c.private?'🔒 ':'# ')+c.name}),h('span',{c:'tp',t:c.topic||''}),
    S.eOff?null:h('button',{c:'lnk',t:'🧵','aria-label':'스레드 목록',onclick:function(){S.view='threads';S.showArch=false;renderMain()}}),
    h('button',{c:'lnk',t:'📌','aria-label':'고정한 글',onclick:function(){S.view='pins';S.pinsList=[];loadPins();renderMain()}}),
    h('form',{onsubmit:function(e){e.preventDefault();doSearch(e.target.q.value.trim())}},h('input',{name:'q',type:'search',placeholder:'검색',title:'예: 감자 from:mina in:일반 has:image after:2026-12-01','aria-label':'서버 안 글 검색',v:S.q})),
    h('button',{c:'lnk mbtn',t:'멤버','aria-label':'멤버 목록',onclick:function(){setPane('members')}})));
  var bn=F.banner();if(bn)m.appendChild(bn);
  var box=h('div',{c:'msgs',id:'msgs'});nodes={};
  if(S.hasMore)box.appendChild(h('button',{c:'more',t:'이전 글 더 보기',onclick:olderMsgs}));
  else box.appendChild(h('div',{s:'padding:16px 8px;color:var(--mu)'},h('b',{t:'# '+c.name+' 채널의 시작이에요',s:'display:block;font-size:18px;color:var(--tx)'}),c.topic||''));
  var shown=false;S.msgs.forEach(function(x){if(!shown&&S.lastRead&&x.id>S.lastRead&&x.user_id!==me.id&&!S.detached){shown=true;box.appendChild(h('div',{c:'nw',t:'여기부터 새 글'}))}box.appendChild(nodes[x.id]=msgEl(x))});
  m.appendChild(box);
  if(S.detached)m.appendChild(h('div',{c:'bar',s:'padding:8px 20px;background:var(--bg1)'},h('button',{c:'btn p',t:'최신 글로 돌아가기',onclick:function(){openChan(S.ch.id)}})));
  m.appendChild(h('div',{c:'typ',id:'typ'}));
  composer(m,ro,mu,na,'# '+c.name+'에 메시지 보내기');
  if(S.focus)S.focus=null;
}
function nodesReset(){nodes={}}
function regNode(id,el){nodes[id]=el;return el}
function composer(m,ro,mu,na,ph){
  var c=S.ch,fb=F.blockReason();if(fb)ro=true;
  var cmp=h('div',{c:'cmp'});
  if(S.reply){var r=S.reply;cmp.appendChild(h('div',{c:'bar'},h('span',{t:'↩ '+nameOf(r.user_id)+': '+(r.body||'[사진]').slice(0,80)}),h('button',{c:'lnk',t:'✕','aria-label':'답장 취소',onclick:function(){S.reply=null;renderMain()}})))}
  var ta=h('textarea',{id:'inp',rows:'1',maxlength:'2000','aria-label':'메시지 쓰기',placeholder:mu?'타임아웃 중이에요':fb?fb:na?'서버 소개의 규칙에 동의하면 글을 쓸 수 있어요':ro?'이 채널에는 글을 쓸 수 없어요':ph,disabled:ro||mu});
  ta.addEventListener('input',function(){ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,140)+'px';ac(ta);var n=Date.now();if(n-typeSent>3000&&rtSrv&&ta.value){typeSent=n;try{rtSrv.send({type:'broadcast',event:'typing',payload:{u:me.id,ch:S.ch.id}})}catch(e){}}});
  ta.addEventListener('keydown',function(e){var a=$('acl');if(a&&a.children.length){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();var k=[].indexOf.call(a.children,a.querySelector('.on')),n=(k+(e.key==='ArrowDown'?1:-1)+a.children.length)%a.children.length;[].forEach.call(a.children,function(b,i){b.classList.toggle('on',i===n)});return}
      if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();var s=a.querySelector('.on')||a.children[0];s.click();return}if(e.key==='Escape'){a.parentNode.removeChild(a);return}}
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send(ta)}});
  if(S.atts.length)cmp.appendChild(h('div',{c:'bar',s:'flex-wrap:wrap;gap:6px'},S.atts.map(function(a,i){return h('span',{s:'display:inline-flex;align-items:center;gap:4px;background:var(--bg4);border-radius:8px;padding:4px 6px'},a.img?h('img',{src:a.url,alt:'첨부할 사진',s:'height:36px;border-radius:4px'}):h('span',{t:'📄'}),h('span',{t:a.name.slice(0,24)+' · '+fsize(a.size),s:'font-size:12px'}),h('button',{type:'button',c:'lnk',t:'✕','aria-label':a.name+' 빼기',onclick:function(){if(a.url)URL.revokeObjectURL(a.url);S.atts.splice(i,1);renderMain()}}))})));
  if(S.pollForm)cmp.appendChild(pollForm());
  if(S.tray)cmp.appendChild(tray(ta));
  if(S.tmrTray)cmp.appendChild(X.timerTray(ta));
  var fi=h('input',{type:'file',multiple:true,accept:'image/*,.pdf,.txt,.zip,.mp3,.ogg,.wav,.mp4,.webm,.docx',c:'sr',tabindex:'-1','aria-label':'파일 고르기',onchange:function(){var fl=[].slice.call(fi.files||[]);fi.value='';if(fl.length)attach(fl)}});
  ta.addEventListener('paste',function(e){var its=[].filter.call((e.clipboardData&&e.clipboardData.items)||[],function(x){return x.kind==='file'}).map(function(x){return x.getAsFile()}).filter(Boolean);if(its.length){e.preventDefault();attach(its)}});
  cmp.appendChild(G.toolbar(ta,ro||mu));
  cmp.appendChild(h('div',{c:'cin'},h('button',{c:'ib',type:'button',t:'📎','aria-label':'파일 붙이기',disabled:ro||mu,onclick:function(){fi.click()}}),h('button',{c:'ib',type:'button',t:'📊','aria-label':'투표 만들기',disabled:ro||mu||S.view==='thread',onclick:function(){S.pollForm=!S.pollForm;renderMain()}}),X.timerBtn(ro||mu),ta,h('button',{c:'ib',type:'button',t:'🙂','aria-label':'이모티콘과 스티커',disabled:ro||mu,onclick:function(){S.tray=!S.tray;renderMain();var i=$('inp');i&&i.focus()}}),fi));
  m.appendChild(cmp);showTyping();
}
async function attach(fs){
  for(var f of fs){if(S.atts.length>=5){note('한 글에 5개까지 붙일 수 있어요');break}
    try{if(/^image\//.test(f.type)){var b=await shrink(f,1600,2*1024*1024);if(b.size>2*1024*1024){note(errText('exceeded'));continue}
        S.atts.push({blob:b,url:URL.createObjectURL(b),name:f.name||'사진',size:b.size,type:b.type,img:true,ext:{'image/webp':'webp','image/png':'png','image/jpeg':'jpg','image/gif':'gif'}[b.type]})}
      else{var ex=(/\.([A-Za-z0-9]{1,5})$/.exec(f.name||'')||[])[1];ex=ex&&ex.toLowerCase();var ty=FTYPES[f.type]?f.type:FEXT[ex];if(!ty){note('이 형식은 올릴 수 없어요 (사진, PDF, 글, zip, 소리, 영상, docx)');continue}
        if(f.size>8*1024*1024){note('파일은 8MB까지예요');continue}S.atts.push({blob:f,name:f.name||'파일',size:f.size,type:ty,img:false,ext:FTYPES[ty]})}
    }catch(e){note(errText(e))}}
  renderMain();var i=$('inp');i&&i.focus()}
function pollForm(){
  var f=h('form',{c:'tray',s:'display:flex;flex-direction:column;gap:6px',onsubmit:function(e){e.preventDefault();var el=f.elements,opts=['o1','o2','o3','o4','o5'].map(function(k){return el[k].value.trim()}).filter(Boolean);
      act(async function(){var mid=await rpc('ptt_create_poll',{cid:S.ch.id,q:el.q.value,opts:opts,multi:el.mu.checked,hours:el.hr.value?+el.hr.value:null});S.pollForm=false;renderMain();await addMine(mid)})}},
    h('input',{type:'text',name:'q',maxlength:'200',placeholder:'투표 질문','aria-label':'투표 질문'}),
    [1,2,3,4,5].map(function(n){return h('input',{type:'text',name:'o'+n,maxlength:'60',placeholder:'선택지 '+n+(n<3?'':' (선택)'),'aria-label':'선택지 '+n})}),
    h('div',{c:'row'},h('label',null,h('input',{type:'checkbox',name:'mu'}),' 여러 개 고르기'),h('select',{name:'hr','aria-label':'기간'},h('option',{value:'',t:'기간 제한 없음'}),h('option',{value:'1',t:'1시간'}),h('option',{value:'24',t:'1일'}),h('option',{value:'168',t:'1주일'})),
      h('button',{c:'btn p',t:'투표 올리기'}),h('button',{type:'button',c:'btn',t:'닫기',onclick:function(){S.pollForm=false;renderMain()}})));
  return f}
function pollEl(m){
  var e=S.polls[m.id],box=h('div',{c:'poll'});
  if(!e||e==='x'){box.appendChild(h('div',{c:'tx'},h('b',{t:'📊 '+m.body})));box.appendChild(h('small',{t:'투표를 불러오는 중…',s:'color:var(--mu)'}));
    if(e===undefined){S.polls[m.id]='x';loadPolls([m.id]).then(function(){if(S.polls[m.id]==='x')delete S.polls[m.id];else repaint(m.id)})}return box}
  var p=e.p,ended=p.closed||(p.ends_at&&new Date(p.ends_at)<=new Date()),tot={},mine={},voters={},seen={};
  e.v.forEach(function(x){tot[x.opt]=(tot[x.opt]||0)+1;(voters[x.opt]=voters[x.opt]||[]).push(nameOf(x.user_id));seen[x.user_id]=1;if(x.user_id===me.id)mine[x.opt]=1});var people=Object.keys(seen).length;
  box.appendChild(h('div',{c:'tx'},h('b',{t:'📊 '+p.question})));
  p.opts.forEach(function(o,i){var n=tot[i]||0,pc=people?Math.round(n*100/people):0;
    box.appendChild(h('button',{type:'button',c:'po'+(mine[i]?' me':''),disabled:ended?true:null,title:(voters[i]||[]).join(', '),onclick:function(ev){ev.stopPropagation();vote(m.id,i,!mine[i])}},
      h('span',{c:'pb',s:'width:'+pc+'%'}),h('span',{c:'pt',t:(mine[i]?'✓ ':'')+o}),h('span',{c:'pn',t:n+'표 · '+pc+'%'})))});
  box.appendChild(h('small',{s:'color:var(--mu)',t:people+'명 참여'+(p.multi?' · 여러 개 선택':' · 하나만 선택')+(ended?' · 투표 종료':p.ends_at?' · '+fmt(p.ends_at)+'까지':'')}));
  if(!ended&&(p.created_by===me.id||can('messages')))box.appendChild(confirmBtn('투표 끝내기','',function(){act(async function(){await rpc('ptt_close_poll',{pid:p.id});p.closed=true;repaint(m.id)})}));
  return box}
async function vote(mid,i,v){var e=S.polls[mid];if(!e||e==='x')return;
  await act(async function(){await rpc('ptt_vote',{pid:e.p.id,oidx:i,v:v});
    if(v){if(!e.p.multi)e.v=e.v.filter(function(x){return x.user_id!==me.id});if(!e.v.some(function(x){return x.user_id===me.id&&x.opt===i}))e.v.push({poll_id:e.p.id,user_id:me.id,opt:i})}
    else e.v=e.v.filter(function(x){return !(x.user_id===me.id&&x.opt===i)});repaint(mid)})}
var SLASH=[['me','글 — 행동을 기울임으로 보내요'],['shrug','글 — 끝에 ¯\\_(ツ)_/¯ 를 붙여요'],['flip','동전 던지기'],['roll','2d6 — 주사위 굴리기 (기본 1d6)'],['poll','질문 | 선택1 | 선택2 — 투표 만들기']];
function rnd(n){try{var a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n}catch(e){return Math.floor(Math.random()*n)}}
async function slash(text,ta){
  var m=/^\/([a-z]+)(?:\s+([\s\S]*))?$/.exec(text);if(!m||!SLASH.some(function(c){return c[0]===m[1]}))return false;var cmd=m[1],arg=(m[2]||'').trim(),out=null,nm=nameOf(me.id);
  if(cmd==='me'){if(!arg){note('/me 뒤에 글을 써 주세요');return true}out='*'+nm+' '+arg+'*'}
  else if(cmd==='shrug')out=(arg?arg+' ':'')+'¯\\_(ツ)_/¯';
  else if(cmd==='flip')out='🪙 '+nm+'님이 동전을 던졌어요: '+(rnd(2)?'앞면':'뒷면');
  else if(cmd==='roll'){var r=/^(\d{1,2})?d(\d{1,4})$/i.exec(arg||'1d6');if(!r){note('/roll 2d6 처럼 써 주세요');return true}var n=+(r[1]||1),f=+r[2];if(n<1||n>10||f<2||f>1000){note('주사위는 10개, 1000면까지예요');return true}
    var t=0,l=[];for(var i=0;i<n;i++){var v=rnd(f)+1;t+=v;l.push(v)}out='🎲 '+nm+'님이 '+n+'d'+f+'을(를) 굴려 '+t+'이(가) 나왔어요'+(n>1?' ('+l.join(', ')+')':'')}
  else if(cmd==='poll'){if(S.view==='thread'){note('스레드에서는 투표를 만들 수 없어요');return true}var pp=arg.split('|').map(function(x){return x.trim()}).filter(Boolean);if(pp.length<3){note('/poll 질문 | 선택1 | 선택2 처럼 써 주세요');return true}
    ta.disabled=true;var ok=await act(async function(){var mid=await rpc('ptt_create_poll',{cid:S.ch.id,q:pp[0],opts:pp.slice(1,11),multi:false,hours:null});await addMine(mid);return 1});ta.disabled=false;if(ok){ta.value='';ta.style.height='auto';S.reply=null}ta.focus();return true}
  ta.disabled=true;var ok2=await postRow(tid({channel_id:S.ch.id,server_id:S.cur.id,user_id:me.id,body:out,mentions:[]}));ta.disabled=false;
  if(ok2){ta.value='';ta.style.height='auto';S.reply=null;renderMain();scrollEnd(true);markRead()}ta.focus();return true}
function tray(ta){
  var box=h('div',{c:'tray'}),tabs=h('div',{c:'row'}),body=h('div',{c:'tg'});
  [['emoji','이모티콘'],['sticker','스티커']].forEach(function(t){tabs.appendChild(h('button',{type:'button',c:'btn'+(S.trayTab===t[0]?' p':''),t:t[1],onclick:function(){S.trayTab=t[0];renderMain();var i=$('inp');i&&i.focus()}}))});
  box.appendChild(tabs);
  if(S.trayTab==='emoji'){EMOJI.forEach(function(e){body.appendChild(h('button',{type:'button',c:'eb',t:e,onclick:function(){ins(ta,e)}}))});
    S.emojis.forEach(function(x){var tk=':'+x.name+':';body.appendChild(h('button',{type:'button',c:'eb',title:tk,onclick:function(){ins(ta,tk+' ')}},h('img',{c:'em',src:pubUrl(x.path),alt:tk})))})}
  else{if(!S.stickers.length)body.appendChild(h('p',{t:'이 서버에는 스티커가 없어요.'+(isAdmin()?' 서버 설정에서 올릴 수 있어요.':''),s:'color:var(--mu);margin:8px'}));
    S.stickers.forEach(function(x){body.appendChild(h('button',{type:'button',c:'sb',title:x.name,onclick:function(){sendSticker(x)}},h('img',{src:pubUrl(x.path),alt:x.name,loading:'lazy'})))})}
  box.appendChild(body);return box}
function ins(ta,t){var a=ta.selectionStart||ta.value.length,b=ta.selectionEnd||a;ta.value=ta.value.slice(0,a)+t+ta.value.slice(b);ta.focus();ta.selectionStart=ta.selectionEnd=a+t.length}
async function sendSticker(st){
  var row=tid({channel_id:S.ch.id,server_id:S.cur.id,user_id:me.id,body:st.name,kind:'sticker',image_path:st.path,mentions:[]});if(S.reply)row.reply_to=S.reply.id;
  S.tray=false;var ok=await postRow(row);if(ok){S.reply=null}renderMain();scrollEnd(true);markRead()}
function tid(r){if(S.view==='thread'&&S.thr)r.thread_id=S.thr.id;return r}
async function postRow(row){
  var r=await sb.from('ptt_msgs').insert(row).select('*').single();if(r.error){note(errText(r.error));return false}
  if(!S.msgs.some(function(x){return x.id===r.data.id})){await absorb([r.data]);if(S.msgs.some(function(x){return x.id===r.data.id}))return true;S.msgs.push(r.data);S.refs[r.data.id]=r.data;S.detached?0:addMsgNode(r.data)}return true}
function ac(ta){var old=$('acl');if(old)old.parentNode.removeChild(old);
  var sm=/^\/([a-z]*)$/.exec(ta.value);if(sm){var sl=SLASH.filter(function(c){return c[0].indexOf(sm[1])===0});if(!sl.length)return;var bx=h('div',{c:'ac',id:'acl'});
    sl.forEach(function(c,i){bx.appendChild(h('button',{type:'button',c:i?'':'on',onclick:function(){ta.value='/'+c[0]+(c[0]==='flip'?'':' ');ta.focus();if(bx.parentNode)bx.parentNode.removeChild(bx);if(c[0]==='flip')send(ta)}},h('b',{t:'/'+c[0]}),' '+c[1]))});ta.parentNode.appendChild(bx);return}
  var pos=ta.selectionStart,mm=/(^|\s)@([A-Za-z0-9_가-힣]{0,30})$/.exec(ta.value.slice(0,pos));if(!mm)return;
  var q=mm[2].toLowerCase(),items=[];
  if(can('everyone')){[['everyone','모두에게 알림'],['here','모두에게 알림']].forEach(function(e){if(e[0].indexOf(q)===0)items.push({ins:e[0],lab:'@'+e[0]+' — '+e[1]})});S.roles.forEach(function(r){if(r.name.toLowerCase().indexOf(q)===0)items.push({ins:r.name,lab:'@'+r.name+' — 역할'})})}
  S.members.filter(function(x){return userOf(x.user_id)&&(userOf(x.user_id).toLowerCase().indexOf(q)===0||nameOf(x.user_id).toLowerCase().indexOf(q)>=0)}).slice(0,6).forEach(function(x){items.push({ins:userOf(x.user_id),lab:nameOf(x.user_id)+' (@'+userOf(x.user_id)+')',u:x.user_id})});
  items=items.slice(0,8);if(!items.length)return;
  var box=h('div',{c:'ac',id:'acl'});items.forEach(function(x,i){box.appendChild(h('button',{type:'button',c:i?'':'on',onclick:function(){var before=ta.value.slice(0,pos).replace(/@[A-Za-z0-9_가-힣]{0,30}$/,'@'+x.ins+' ');ta.value=before+ta.value.slice(pos);ta.focus();ta.selectionStart=ta.selectionEnd=before.length;box.parentNode&&box.parentNode.removeChild(box)}},x.u?avatar(x.u,'xs'):null,x.lab))});
  ta.parentNode.appendChild(box)}
function mentionsIn(text){var out=[],re=/@([A-Za-z0-9_]{1,30})/g,m;while((m=re.exec(text))){var n=m[1].toLowerCase();S.members.forEach(function(x){if(userOf(x.user_id).toLowerCase()===n&&out.indexOf(x.user_id)<0)out.push(x.user_id)})}return out.slice(0,20)}
async function send(ta){
  var body=ta.value.trim();if((!body&&!S.atts.length)||!S.ch)return;
  if(!S.atts.length&&body.charAt(0)==='/'&&await slash(body,ta))return;
  var row=tid({channel_id:S.ch.id,server_id:S.cur.id,user_id:me.id,body:body,mentions:mentionsIn(body)});if(S.reply)row.reply_to=S.reply.id;
  if(S.ttl>0){if(S.atts.length){note('사진·파일이 든 글은 사라지게 할 수 없어요');return}row.expires_at=new Date(Date.now()+S.ttl*1000).toISOString()}
  ta.disabled=true;
  var ups=[];
  try{if(S.atts.length){var fl=[];for(var a of S.atts){var pt=await upload(a.blob,'file',a.ext,a.type);ups.push(pt);fl.push({p:pt,n:a.name.slice(0,100),s:a.size,t:a.type})}row.files=fl}}catch(e){ups.forEach(dropFile);ta.disabled=false;note(errText(e));ta.focus();return}
  var ok=await postRow(row);ta.disabled=false;
  if(!ok){ups.forEach(dropFile);ta.focus();return}
  ta.value='';ta.style.height='auto';S.reply=null;S.tray=false;S.pollForm=false;S.atts.forEach(function(a){if(a.url)URL.revokeObjectURL(a.url)});S.atts=[];
  renderMain();scrollEnd(true);var i=$('inp');i&&i.focus();markRead();
}
function addMsgNode(m){var box=$('msgs');if(!box)return;var n=nodes[m.id]=msgEl(m);box.appendChild(n)}
function msgEl(m){
  if(m.kind==='system')return X.sysEl(m);
  if(m.user_id!==me.id&&X.blocked(m.user_id)&&!S.unb[m.id])return X.blockedEl(m);
  var mine=m.user_id===me.id,mem=memberOf(m.user_id),role=mem?mem.role:'member',ment=m.mentions||[],tome=pinged(m)&&!mine;
  var ref=m.reply_to&&S.refs[m.reply_to],bot=!!m.bot_name;
  var body=h('div',{c:'bd'});
  if(m.reply_to)body.appendChild(h('div',{c:'rp',onclick:function(){if(nodes[m.reply_to]){nodes[m.reply_to].scrollIntoView({block:'center'});nodes[m.reply_to].classList.add('hl');var n=nodes[m.reply_to];setTimeout(function(){n.classList.remove('hl')},2000)}else openChan(S.ch.id,m.reply_to)}},h('span',{t:'↩'}),ref?[avatar(ref.user_id,'xs'),h('b',{t:nameOf(ref.user_id)}),h('span',{t:(ref.body||'[사진]').slice(0,80)})]:h('span',{t:'지워진 글'})));
  body.appendChild(h('div',{c:'hdr'},h('span',{c:'who',t:bot?m.bot_name:nameOf(m.user_id),s:(nameClr(m.user_id)?'color:'+nameClr(m.user_id)+';':'')+'cursor:pointer',onclick:function(ev){ev.stopPropagation();if(bot)return;S.sel=m.user_id;renderMembers();if(window.matchMedia&&matchMedia('(max-width:820px)').matches)setPane('members')}}),h('span',{c:'rb '+(bot?'member':role),t:bot?'봇':{owner:'주인',admin:'관리자',member:'멤버'}[role]}),h('span',{c:'tm',t:fmt(m.created_at)}),m.pinned?h('span',{c:'pin',t:'📌 고정'}):null,m.edited_at?h('span',{c:'ed',t:'(수정됨)'}):null,X.tag(m),(bot?[]:rolesOf(m.user_id).slice(0,2)).map(function(r){return h('span',{c:'rb rc',s:'border-color:'+r.color+';color:'+r.color,t:r.name})})));
  if(m.fwd_name)body.appendChild(h('div',{c:'fwd',t:'↪ '+m.fwd_name+'님의 글을 전달했어요'}));
  if(S.editing===m.id){var ta=h('textarea',{maxlength:'2000','aria-label':'글 고치기',s:'width:100%;background:var(--bg4);border:0;border-radius:8px;padding:8px;min-height:60px'});ta.value=m.body;
    body.appendChild(ta);body.appendChild(h('div',{c:'row',s:'margin-top:6px'},h('button',{c:'btn p',t:'저장',onclick:function(){var v=ta.value.trim();if(!v)return;act(async function(){await rpc('ptt_edit_msg',{mid:m.id,newbody:v,newmentions:mentionsIn(v)});S.editing=null;m.body=v;m.edited_at=new Date().toISOString();m.mentions=mentionsIn(v);repaint(m.id)})}}),h('button',{c:'btn',t:'취소',onclick:function(){S.editing=null;repaint(m.id)}})));setTimeout(function(){ta.focus()},0)}
  else if(m.kind==='poll')body.appendChild(pollEl(m));
  else{if(m.kind!=='sticker'&&m.body){MX.all=m.mention_all||null;MX.names=S.roles.filter(function(r){return (m.mention_roles||[]).indexOf(r.id)>=0}).map(function(r){return r.name.toLowerCase()});MX.rx=MX.names.length?S.roles.filter(function(r){return (m.mention_roles||[]).indexOf(r.id)>=0}).map(function(r){return '@'+r.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}).join('|'):null;
      body.appendChild(h('div',{c:'tx'},rich(m.body,ment)));MX.all=null;MX.rx=null;MX.names=[];
      var lu=m.kind==='text'&&lsGet('ptt_prev')!=='0'&&!S.ogOff?/https?:\/\/[^\s<]+/.exec(m.body):null;if(lu){var lurl=lu[0].replace(/[.,!?)\]]+$/,'');if(lurl.indexOf(location.origin)!==0)body.appendChild(prevEl(lurl))}}
    if(m.image_path){var u=pubUrl(m.image_path);body.appendChild(m.kind==='sticker'?h('img',{c:'stk',src:u,alt:m.body,title:m.body,loading:'lazy'}):h('a',{href:u,target:'_blank',rel:'noopener noreferrer'},h('img',{c:'pic',src:u,alt:'올린 사진',loading:'lazy'})))}
    (m.files||[]).forEach(function(fl){var fu=pubUrl(fl.p),ty=String(fl.t||'');
      if(/^image\//.test(ty))body.appendChild(h('a',{href:fu,target:'_blank',rel:'noopener noreferrer'},h('img',{c:'pic',src:fu,alt:fl.n,loading:'lazy'})));
      else if(/^audio\//.test(ty))body.appendChild(h('div',{c:'fl'},h('span',{t:'🎵 '+fl.n+' · '+fsize(fl.s)}),h('audio',{controls:true,preload:'none',src:fu})));
      else if(/^video\//.test(ty))body.appendChild(h('div',{c:'fl'},h('span',{t:'🎬 '+fl.n+' · '+fsize(fl.s)}),h('video',{controls:true,preload:'none',src:fu,s:'max-width:min(360px,100%);max-height:260px;border-radius:8px'})));
      else body.appendChild(h('a',{c:'fl',href:fu,target:'_blank',rel:'noopener noreferrer',download:fl.n},'📄 '+fl.n+' · '+fsize(fl.s)))})}
  if(S.fwd===m.id){var fsel=h('select',{'aria-label':'전달할 채널'},S.chans.map(function(c){return h('option',{value:c.id,t:'# '+c.name,selected:S.ch&&c.id===S.ch.id})}));
    body.appendChild(h('div',{c:'row',s:'margin-top:6px'},fsel,h('button',{c:'btn p',t:'전달',onclick:function(){act(async function(){await rpc('ptt_forward',{mid:m.id,cid:fsel.value});S.fwd=null;repaint(m.id);note('전달했어요')})}}),h('button',{c:'btn',t:'취소',onclick:function(){S.fwd=null;repaint(m.id)}})))}
  if(S.rpt===m.id){var rsel=h('select',{'aria-label':'신고 이유'},Object.keys(RSN).map(function(k){return h('option',{value:k,t:RSN[k]})})),rn=h('input',{type:'text',maxlength:'200',placeholder:'자세한 내용 (선택)','aria-label':'신고 내용'});
    body.appendChild(h('div',{c:'row',s:'margin-top:6px'},rsel,rn,h('button',{c:'btn p',t:'신고',onclick:function(){act(async function(){await rpc('ptt_report',{mid:m.id,sreason:rsel.value,snote:rn.value});S.rpt=null;repaint(m.id);note('신고했어요. 관리자가 확인해요')})}}),h('button',{c:'btn',t:'취소',onclick:function(){S.rpt=null;repaint(m.id)}})))}
  var rs=S.reacts[m.id]||[];if(rs.length){var g={};rs.forEach(function(x){(g[x.emoji]=g[x.emoji]||[]).push(x.user_id)});var rc=h('div',{c:'rcs'});
    Object.keys(g).forEach(function(e){var on=g[e].indexOf(me.id)>=0;rc.appendChild(h('button',{c:'rc'+(on?' me':''),title:g[e].map(nameOf).join(', '),onclick:function(ev){ev.stopPropagation();act(function(){return rpc('ptt_react',{mid:m.id,emo:e})})}},emoNode(e),' '+g[e].length))});body.appendChild(rc)}
  var tl=X.threadLine(m);if(tl)body.appendChild(tl);var trl=G.trLine(m);if(trl)body.appendChild(trl);
  var acts=h('div',{c:'acts'});
  EMOJI.slice(0,4).forEach(function(e){acts.appendChild(h('button',{t:e,'aria-label':'반응 '+e,onclick:function(ev){ev.stopPropagation();act(function(){return rpc('ptt_react',{mid:m.id,emo:e})})}}))});
  var more=h('button',{t:'＋','aria-label':'반응 더 보기',onclick:function(ev){ev.stopPropagation();more.remove();EMOJI.slice(4).concat(S.emojis.map(function(x){return ':'+x.name+':'})).forEach(function(e){acts.insertBefore(h('button',{title:e,onclick:function(ev2){ev2.stopPropagation();act(function(){return rpc('ptt_react',{mid:m.id,emo:e})})}},emoNode(e)),acts.children[4])})}});acts.appendChild(more);
  acts.appendChild(h('button',{t:'답장',onclick:function(ev){ev.stopPropagation();S.reply=m;S.sel=null;renderMain();var i=$('inp');i&&i.focus()}}));
  acts.appendChild(h('button',{t:'링크','aria-label':'글 링크 복사',onclick:function(ev){ev.stopPropagation();copyText(location.origin+'/?go='+S.cur.id+'~'+m.channel_id+'~'+m.id)}}));
  if(m.kind==='sticker'||(m.kind==='text'&&m.body))acts.appendChild(h('button',{t:'전달',onclick:function(ev){ev.stopPropagation();S.fwd=S.fwd===m.id?null:m.id;repaint(m.id)}}));
  if(!mine||bot)acts.appendChild(h('button',{t:'신고','aria-label':'이 글 신고',onclick:function(ev){ev.stopPropagation();S.rpt=S.rpt===m.id?null:m.id;repaint(m.id)}}));
  if(mine&&m.kind==='text'&&!bot)acts.appendChild(h('button',{t:'수정',onclick:function(ev){ev.stopPropagation();S.editing=m.id;repaint(m.id)}}));
  if(can('pins'))acts.appendChild(h('button',{t:m.pinned?'고정 해제':'고정',onclick:function(ev){ev.stopPropagation();act(function(){return rpc('ptt_pin',{mid:m.id,v:!m.pinned})})}}));
  X.acts(m,acts);G.acts(m,acts);
  if(mine||can('messages'))acts.appendChild(confirmBtn('삭제','',function(){act(async function(){dropFile(await rpc('ptt_delete_msg',{mid:m.id}));(m.files||[]).forEach(function(fl){dropFile(fl.p)})})}));
  acts.lastChild&&(acts.lastChild.className='');
  var el=h('div',{c:'msg'+(tome?' mn':''),'data-id':m.id,onclick:function(e){if(e.target.closest('a,button,textarea'))return;el.classList.toggle('sel')}},bot?h('div',{c:'av',s:'background:'+colorOf(m.webhook_id)},m.bot_name.charAt(0).toUpperCase()):avatar(m.user_id),body,acts);
  return el;
}

/* ───────── 멤버 목록 ───────── */
function renderMembers(){
  var p=clr($('mem'));if(!me||!S.cur||S.dmMode)return;var order=[['owner','서버 주인'],['admin','관리자'],['member','멤버']];
  p.appendChild(h('button',{c:'lnk back',t:'‹ 대화로','aria-label':'대화로',onclick:function(){setPane('chat')}}));
  if(!S.fOff)F.memberTools(p);
  order.forEach(function(o){var l=S.members.filter(function(m){return m.role===o[0]});
    l=F.sortMembers(l);if(!l.length)return;
    var sec=h('div',null,h('h4',{t:o[1]+' — '+l.length}));
    l.forEach(function(m){var on=statusOf(m.user_id),muted=m.muted_until&&new Date(m.muted_until)>new Date();
      sec.appendChild(h('button',{c:'mr'+(on?'':' off'),onclick:function(){S.sel=S.sel===m.user_id?null:m.user_id;renderMembers()}},
        (function(){var a=avatar(m.user_id,'s');if(on)a.appendChild(h('span',{c:'on '+on}));return a})(),h('span',{c:'nm',s:nameClr(m.user_id)?'color:'+nameClr(m.user_id):null,t:nameOf(m.user_id)+(muted?' 🔇':'')})));
      if(S.sel===m.user_id)sec.appendChild(mact(m))});
    p.appendChild(sec)});
}
function mact(m){
  var d=h('div',{c:'mact'}),sid=S.cur.id,u=m.user_id,mine=myRole(),mod=function(pm){return u!==me.id&&m.role!=='owner'&&(mine==='owner'||(mine==='admin'&&m.role==='member')||(mine==='member'&&m.role==='member'&&can(pm)))};
  var done=function(fn){return function(){act(async function(){await fn();S.sel=null})}};
  d.appendChild(h('div',{s:'width:100%;color:var(--mu);font-size:12px',t:'@'+userOf(u)+' · '+fmt(m.joined_at)+' 참여'}));
  var pr=S.prof[u]||{};if(pr.status_msg&&statusOf(u))d.appendChild(h('div',{s:'width:100%;font-size:13px',t:'💬 '+pr.status_msg}));if(pr.bio)d.appendChild(h('div',{s:'width:100%;color:var(--mu);font-size:12px;white-space:pre-wrap',t:pr.bio}));
  X.memberActs(d,u);
  if(mine==='owner'&&u!==me.id&&m.role!=='owner'){d.appendChild(h('button',{c:'btn',t:m.role==='admin'?'관리자 해제':'관리자로',onclick:done(function(){return rpc('ptt_set_role',{sid:sid,uid:u,newrole:m.role==='admin'?'member':'admin'})})}));d.appendChild(confirmBtn('주인 넘기기','',done(function(){return rpc('ptt_transfer',{sid:sid,uid:u})})))}
  if(isAdmin()&&S.roles.length){var rl=h('div',{s:'width:100%;display:flex;flex-wrap:wrap;gap:4px'});S.roles.forEach(function(r){var on=(S.mr[u]||[]).indexOf(r.id)>=0;rl.appendChild(h('button',{c:'btn'+(on?' p':''),s:'border-left:5px solid '+r.color,t:(on?'✓ ':'')+r.name,onclick:function(){act(async function(){await rpc('ptt_assign_role',{sid:sid,uid:u,rid:r.id,v:!on});await loadRoles();renderMembers()})}}))});d.appendChild(rl)}
  if(mod('members')){var muted=m.muted_until&&new Date(m.muted_until)>new Date();
    d.appendChild(h('button',{c:'btn',t:muted?'타임아웃 풀기':'10분 타임아웃',onclick:done(function(){return rpc('ptt_timeout',{sid:sid,uid:u,minutes:muted?0:10})})}));
    if(!muted)d.appendChild(h('button',{c:'btn',t:'1시간',onclick:done(function(){return rpc('ptt_timeout',{sid:sid,uid:u,minutes:60})})}));
    d.appendChild(confirmBtn('내보내기','',done(function(){return rpc('ptt_kick',{sid:sid,uid:u})})))}
  if(mod('bans'))d.appendChild(confirmBtn('차단','d',done(function(){return rpc('ptt_ban',{sid:sid,uid:u})})));
  return d;
}

var ctx={h:h,$:$,clr:clr,S:S,rpc:rpc,act:act,note:note,nameOf:nameOf,userOf:userOf,avatar:avatar,fmt:fmt,confirmBtn:confirmBtn,copyText:copyText,loadNames:loadNames,errText:errText,head:head,setPane:setPane,
  render:render,renderMain:renderMain,renderChans:renderChans,renderRail:renderRail,renderMembers:renderMembers,msgEl:msgEl,absorb:absorb,composer:composer,openChan:openChan,openServer:openServer,goTo:goTo,rich:rich,beep:beep,
  canSend:canSend,can:can,isAdmin:isAdmin,myStatus:myStatus,muted:muted,colorOf:colorOf,pubUrl:pubUrl,lsGet:lsGet,lsSet:lsSet,nodesReset:nodesReset,regNode:regNode,repaint:repaint,mentionsIn:mentionsIn,markRead:markRead,loadUnread:loadUnread,
  refreshChans:refreshChans,statusOf:statusOf,memberOf:memberOf,myRole:myRole,shrink:shrink,uuid:uuid,dropFile:dropFile,loadRoles:loadRoles,loadServers:loadServers,fsize:fsize,sb:function(){return sb},me:function(){return me},nodes:function(){return nodes}};
X=window.PXE(ctx);F=window.PXF(ctx);G=window.PXG(ctx);G.init();
/* Taloric 질문창에 보여 줄 지금 화면 정보(서버·채널 이름만, 글 내용은 안 보냄) */
window.PattaCtx=function(){var o={도구:'Patatas'};if(!me)return o;if(S.dmMode){o.화면='쪽지';return o}if(S.cur)o.서버=String(S.cur.name||'').slice(0,60);if(S.ch&&S.view==='chat')o.채널=String(S.ch.name||'').slice(0,60);o.보는곳=({chat:'채널 대화',home:'홈',server:'서버 설정',threads:'스레드',pins:'고정 글',search:'검색',events:'일정',rules:'규칙',invite:'초대',join:'참여'})[S.view]||String(S.view||'');return o};
boot();
})();
