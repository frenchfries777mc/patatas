/* Patatas G — 화면 꾸미기(테마·글자 크기·촘촘함) · 번역 · 푸시 알림 · 글쓰기 도구줄 · 사진 크게 보기 · 내 데이터 내려받기 · 탈퇴.
   app.js 가 도구 상자(P)를 넘겨 주면 화면 조각을 돌려줘요. app.js 보다 먼저 불러와요. */
window.PXG=function(P){
'use strict';
var h=P.h,S=P.S,rpc=P.rpc,act=P.act,note=P.note,confirmBtn=P.confirmBtn;
function sb(){return P.sb()}
var G={},FN='https://kebsbuvuutilitwlvxzv.supabase.co/functions/v1/ptt-push';
S.g={ui:{th:'dark',fs:'m',den:'cozy',tl:'ko'},tr:{},push:'?',lb:null};

/* ───────── 화면 꾸미기 ───────── */
var TH=[['dark','어둡게'],['warm','따뜻하게'],['oled','아주 어둡게'],['light','밝게']],FS=[['s','작게'],['m','보통'],['l','크게'],['xl','아주 크게']],DEN=[['cozy','넉넉하게'],['compact','촘촘하게']],TL=[['ko','한국어'],['en','English'],['ja','日本語'],['zh','中文']];
function applyUi(){var u=S.g.ui,r=document.documentElement;r.setAttribute('data-th',u.th);r.setAttribute('data-fs',u.fs);r.setAttribute('data-den',u.den);
  var m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',u.th==='light'?'#efe9df':u.th==='oled'?'#000000':'#14110f')}
function saveUi(){P.lsSet('ptt_ui',JSON.stringify(S.g.ui));applyUi()}
G.displayCard=function(){
  var c=h('div',{c:'card'},h('h3',{t:'화면'}),h('p',{t:'이 기기에만 저장돼요.'}));
  [['th','테마',TH],['fs','글자 크기',FS],['den','글 간격',DEN],['tl','번역할 언어',TL]].forEach(function(k){
    var sel=h('select',{'aria-label':k[1],onchange:function(){S.g.ui[k[0]]=sel.value;saveUi()}},k[2].map(function(o){return h('option',{value:o[0],t:o[1],selected:S.g.ui[k[0]]===o[0]})}));
    c.appendChild(h('div',{c:'row'},h('b',{t:k[1],s:'width:84px'}),sel))});
  return c};

/* ───────── 번역 ───────── */
function trUrl(t){return 'https://translate.google.com/?sl=auto&tl='+S.g.ui.tl+'&op=translate&text='+encodeURIComponent(t.slice(0,1500))}
G.trLine=function(m){var t=S.g.tr[m.id];return t?h('div',{c:'trl'},h('small',{t:'🌐 번역 ('+t.lang+')'}),h('div',{t:t.text})):null};
async function translate(m){
  if(S.g.tr[m.id]){delete S.g.tr[m.id];P.repaint(m.id);return}
  var txt=m.body||'';
  try{
    if(window.Translator&&window.LanguageDetector){
      var det=await (await window.LanguageDetector.create()).detect(txt),src=det&&det[0]&&det[0].detectedLanguage;
      if(src&&src!=='und'&&src.slice(0,2)!==S.g.ui.tl){
        var tr=await window.Translator.create({sourceLanguage:src,targetLanguage:S.g.ui.tl});S.g.tr[m.id]={text:await tr.translate(txt),lang:src+' → '+S.g.ui.tl};P.repaint(m.id);return}
      if(src&&src.slice(0,2)===S.g.ui.tl){note('이미 선택한 언어예요');return}}
  }catch(e){}
  window.open(trUrl(txt),'_blank','noopener,noreferrer')};
G.acts=function(m,acts){
  if(m.kind!=='text'||!m.body||m.bot_name)return;
  acts.insertBefore(h('button',{t:'번역',title:'브라우저에 번역 기능이 있으면 바로 번역하고, 없으면 Google 번역이 새 탭으로 열려요','aria-label':'글 번역',onclick:function(ev){ev.stopPropagation();translate(m)}}),acts.firstChild&&acts.children[4]||null)};

/* ───────── 글쓰기 도구줄 ───────── */
function wrap(ta,a,b){var s=ta.selectionStart||0,e=ta.selectionEnd||0,sel=ta.value.slice(s,e);
  ta.setRangeText(a+sel+b,s,e,'end');if(!sel){var p=s+a.length;ta.selectionStart=ta.selectionEnd=p}
  ta.focus();ta.dispatchEvent(new Event('input'))}
G.toolbar=function(ta,off){
  var bar=h('div',{c:'tbar',role:'toolbar','aria-label':'글 꾸미기'});
  [['B','굵게 (Ctrl+B)','**','**','font-weight:800'],['I','기울임 (Ctrl+I)','*','*','font-style:italic'],['S','취소선','~~','~~','text-decoration:line-through'],['</>','코드','`','`',''],['▦','코드 블록','```\n','\n```','']].forEach(function(k){
    bar.appendChild(h('button',{type:'button',c:'ib sm',s:k[4],t:k[0],title:k[1],'aria-label':k[1],disabled:off,onclick:function(){wrap(ta,k[2],k[3])}}))});
  ta.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey){if(e.key==='b'||e.key==='B'){e.preventDefault();wrap(ta,'**','**')}else if(e.key==='i'||e.key==='I'){e.preventDefault();wrap(ta,'*','*')}}});
  return bar};

/* ───────── 사진 크게 보기 ───────── */
function closeLb(){var o=document.getElementById('lbx');if(o)o.parentNode.removeChild(o);document.removeEventListener('keydown',lbKey,true);if(S.g.lb&&S.g.lb.back)try{S.g.lb.back.focus()}catch(e){}S.g.lb=null}
function lbKey(e){var l=S.g.lb;if(!l)return;if(e.key==='Escape'){e.preventDefault();closeLb()}else if(e.key==='ArrowRight'){e.preventDefault();showLb(l.i+1)}else if(e.key==='ArrowLeft'){e.preventDefault();showLb(l.i-1)}}
function showLb(i){var l=S.g.lb;if(!l)return;l.i=(i+l.list.length)%l.list.length;var o=document.getElementById('lbx');if(!o)return;var u=l.list[l.i];
  o.querySelector('img').src=u.src;o.querySelector('img').alt=u.alt||'올린 사진';o.querySelector('.cnt').textContent=(l.i+1)+' / '+l.list.length;o.querySelector('a.open').href=u.href;
  [].forEach.call(o.querySelectorAll('.nv'),function(b){b.style.display=l.list.length>1?'':'none'})}
function openLb(img){
  var list=[].map.call(document.querySelectorAll('#msgs img.pic'),function(x){var a=x.closest('a');return {src:x.src,alt:x.alt,href:a&&a.href||x.src}}),i=[].indexOf.call(document.querySelectorAll('#msgs img.pic'),img);
  if(i<0)return;S.g.lb={list:list,i:i,back:document.activeElement};
  var o=h('div',{id:'lbx',role:'dialog','aria-modal':'true','aria-label':'사진 크게 보기',onclick:function(e){if(e.target===o||e.target.classList.contains('stage'))closeLb()}},
    h('div',{c:'stage'},h('button',{c:'nv l',type:'button',t:'‹','aria-label':'이전 사진',onclick:function(e){e.stopPropagation();showLb(S.g.lb.i-1)}}),h('img',{alt:''}),h('button',{c:'nv r',type:'button',t:'›','aria-label':'다음 사진',onclick:function(e){e.stopPropagation();showLb(S.g.lb.i+1)}})),
    h('div',{c:'bar2'},h('span',{c:'cnt'}),h('a',{c:'open',href:'#',target:'_blank',rel:'noopener noreferrer',t:'원본 열기'}),h('button',{type:'button',c:'x',t:'✕','aria-label':'닫기',onclick:closeLb})));
  document.body.appendChild(o);document.addEventListener('keydown',lbKey,true);showLb(i);o.querySelector('.x').focus()}

/* ───────── 푸시 알림 ───────── */
function supported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window}
function key64(s){var p='='.repeat((4-s.length%4)%4),b=(s+p).replace(/-/g,'+').replace(/_/g,'/'),r=atob(b),a=new Uint8Array(r.length);for(var i=0;i<r.length;i++)a[i]=r.charCodeAt(i);return a}
async function curSub(){var r=await navigator.serviceWorker.getRegistration();return r?await r.pushManager.getSubscription():null}
async function pushState(){
  if(S.gOff||!supported())return 'unsup';
  if(Notification.permission==='denied')return 'denied';
  try{var s=await curSub();return s&&Notification.permission==='granted'?'on':'off'}catch(e){return 'off'}}
async function pushOn(){
  var p=await Notification.requestPermission();if(p!=='granted')throw new Error('denied');
  var r=await navigator.serviceWorker.register('sw.js?v=1');await navigator.serviceWorker.ready;
  var k=(await (await fetch(FN)).json()).pub;if(!k)throw new Error('push');
  var sub=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key64(k)}),j=sub.toJSON();
  await rpc('ptt_push_sub',{ep:j.endpoint,p256:j.keys.p256dh,au:j.keys.auth,agent:navigator.userAgent.slice(0,120)})}
async function pushOff(){var s=await curSub();if(s){try{await rpc('ptt_push_unsub',{ep:s.endpoint})}catch(e){}await s.unsubscribe()}}
G.pushRow=function(){
  var box=h('div',{c:'pushrow'});
  if(S.gOff)return box;
  var st=S.g.push;
  var msg={unsup:'이 브라우저는 앱을 닫았을 때의 알림을 지원하지 않아요. iPhone은 사파리의 "홈 화면에 추가"로 설치한 뒤에 돼요.',denied:'브라우저에서 알림이 막혀 있어요. 주소창의 사이트 설정에서 허용해 주세요.',off:'앱을 닫아도 나를 멘션하거나 내 글에 답하거나 쪽지가 오면 알려줘요. 이 기기에서만 켜져요.',on:'이 기기에서 켜져 있어요. 나를 멘션하거나 내 글에 답하거나 쪽지가 오면 알려줘요.','?':'확인하는 중이에요.'}[st];
  box.appendChild(h('b',{t:'앱을 닫아도 오는 알림 (푸시)'}));box.appendChild(h('p',{t:msg,s:'margin:2px 0;color:var(--mu);font-size:14px'}));
  if(st==='off'||st==='on')box.appendChild(h('div',{c:'row'},h('button',{c:'btn'+(st==='off'?' p':''),t:st==='on'?'이 기기에서 끄기':'이 기기에서 켜기',onclick:function(){act(async function(){if(st==='on')await pushOff();else await pushOn();S.g.push=await pushState();P.renderMain()}).then(function(){pushState().then(function(x){S.g.push=x;P.renderMain()})})}})));
  return box};

/* ───────── 내 데이터 · 탈퇴 ───────── */
function dl(name,obj){var b=new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}),u=URL.createObjectURL(b),a=h('a',{href:u,download:name});document.body.appendChild(a);a.click();document.body.removeChild(a);setTimeout(function(){URL.revokeObjectURL(u)},4000)}
G.dataCard=function(){
  if(S.gOff)return null;
  var c=h('div',{c:'card'},h('h3',{t:'내 데이터'}),h('p',{t:'Patatas에 남긴 내 글·쪽지·참여한 서버·설정을 파일(JSON)로 내려받아요. 최근 글 1만 개까지 담겨요.'}));
  c.appendChild(h('div',{c:'row'},h('button',{c:'btn',t:'내 데이터 내려받기',onclick:function(){act(async function(){var d=await rpc('ptt_export_me');dl('patatas-my-data-'+new Date().toISOString().slice(0,10)+'.json',d);note('내려받았어요')})}})));
  var conf=h('input',{type:'text',placeholder:'"탈퇴"라고 입력','aria-label':'탈퇴 확인 입력',s:'max-width:160px'}),exit=confirmBtn('Patatas 탈퇴','d',function(){
    if(conf.value.trim()!=='탈퇴'){note('입력창에 "탈퇴"라고 적어 주세요');return}
    act(async function(){var paths=await rpc('ptt_delete_me')||[];for(var i=0;i<paths.length;i+=100){try{await sb().storage.from('ptt').remove(paths.slice(i,i+100))}catch(e){}}
      P.lsSet('ptt_last','');note('탈퇴했어요. 잠시 뒤 첫 화면으로 돌아가요');setTimeout(function(){location.href='/'},1200)})});
  c.appendChild(h('h3',{t:'Patatas 탈퇴',s:'margin-top:10px;font-size:15px'}));
  c.appendChild(h('p',{t:'Patatas에서 쓴 내 글·쪽지·참여 기록이 지워지고 모든 서버에서 나가요. Frenchfries777 계정과 다른 사이트는 그대로예요. 서버 주인이면 먼저 서버를 넘기거나 지워야 해요. 되돌릴 수 없어요.'}));
  c.appendChild(h('div',{c:'row'},conf,exit));return c};

/* ───────── 시작 ───────── */
G.init=function(){
  try{var u=JSON.parse(P.lsGet('ptt_ui')||'{}');['th','fs','den','tl'].forEach(function(k){if(u[k])S.g.ui[k]=u[k]})}catch(e){}
  applyUi();
  document.addEventListener('click',function(e){var im=e.target&&e.target.closest&&e.target.closest('#msgs img.pic');if(!im||e.defaultPrevented||e.button||e.ctrlKey||e.metaKey||e.shiftKey)return;e.preventDefault();openLb(im)})};
G.start=async function(){
  S.gOff=false;
  try{var r=await sb().rpc('ptt_push_unsub',{ep:'-'});if(r.error&&/PGRST202|find the function|does not exist/i.test((r.error.code||'')+' '+(r.error.message||'')))S.gOff=true}catch(e){S.gOff=true}
  S.g.push=await pushState()};

return G;
};
