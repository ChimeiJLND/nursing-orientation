'use strict';
const $=id=>document.getElementById(id);
const KEY='nursing-orientation-v1:'+location.pathname.replace(/index\.html$/,'');
let cfg=null,profile=null,credentials=null,players=[],active=null,op=false,initialized=false,expandedUnits=false;
const escTime=s=>{s=Math.max(0,Math.floor(Number(s)||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const show=(el,message,type='error')=>{el.textContent=message;el.className='alert '+type;el.hidden=false;};
const hide=el=>{el.hidden=true;};
function storeCred(c){credentials=c;if(!DEMO)try{localStorage.setItem(KEY,JSON.stringify(c));}catch(_){}}
function readCred(){if(DEMO)return null;try{const c=JSON.parse(localStorage.getItem(KEY)||'null');return c&&/^[a-f0-9]{64}$/i.test(c.token)&&c.staff?c:null;}catch(_){return null;}}
function forgetCred(){credentials=null;try{localStorage.removeItem(KEY);}catch(_){}}
function isInvalid(err){return /報到憑證已失效|找不到可續看紀錄或續看碼錯誤/.test(String(err?.message||''));}
function friendly(err){const t=String(err?.message||'系統暫時無法連線。');if(isInvalid(err))return '本裝置先前的報到紀錄已失效。請重新整理頁面後再報到；若有人事號重複提示，請聯絡管理者。';if(t.includes('此人事號已有紀錄'))return '此人事號已登記。請使用原本裝置繼續；若需重新報到，請聯絡管理者。';return t;}
function auth(extra={}){return {...credentials,...extra};}
function setStep(id,state){$(id).className='step '+state;$(id).querySelector('.dot').textContent=state==='done'?'✓':id.slice(-1);}
function labelTag(id,label,good=false){$(id).textContent=label;$(id).className='tag'+(good?' good':'');}
function recUI(){
 const has=!!profile,signed=!!profile?.signed,complete=profile?.completed.filter(Boolean).length||0;
 for(const id of ['staff','name','unit','date'])$(id).disabled=has;
 $('register').disabled=has||!initialized;$('register').hidden=has;
 if(has){$('staff').value=profile.staff;$('name').value=profile.name;$('unit').value=profile.unit;$('date').value=profile.date;}
 $('unit-suggestions').hidden=has||!cfg?.units?.length;
 syncUnitChoices();
 labelTag('identity-tag',has?'已確認':'待填寫',has);labelTag('training-tag',complete+' / 2 完成',complete===2);labelTag('sign-tag',signed?'已簽到':complete===2?'可簽到':'未開放',signed);
 setStep('step-1',has?'done':'active');setStep('step-2',complete===2?'done':has?'active':'');setStep('step-3',signed?'done':complete===2?'active':'');
 const pct=(has?25:0)+complete*25+(signed?25:0);$('hero-percent').textContent=pct+'%';$('hero-bar').style.width=pct+'%';$('hero-hint').textContent=signed?'已完成報到':complete===2?'請進行線上簽到':has?'觀看必修影片':'尚未開始';
 $('side-identity').textContent=has?'已確認':'尚未填寫';$('side-sign').textContent=signed?'已簽到':'未完成';
 $('last-save').textContent=profile?.updated?'最後更新：'+profile.updated:'完成後台驗證後會自動更新。';
 $('resume-card').hidden=!has;$('clear-invalid').hidden=has||!readCred();
 $('confirm').disabled=complete!==2||signed;
 $('sign').disabled=complete!==2||signed||!$('confirm').checked;
 $('sign').textContent=complete!==2?'完成影片後開放簽到':'確認並送出線上簽到';
 $('signed').hidden=!signed;$('sign-content').hidden=signed;
 if(signed)$('signed-time').textContent='簽到時間：'+profile.signed;
 players.forEach(p=>{const done=!!profile?.completed[p.i],saved=profile?.progress[p.i]||0,percent=done?100:Math.min(99,Math.floor(saved/p.info.duration*100));p.badge.textContent=done?'已完成':saved?'觀看中':'未觀看';p.badge.className='tag'+(done?' good':saved?' warn':'');p.bar.style.width=percent+'%';p.time.textContent=escTime(saved)+' / '+escTime(p.info.duration)+' · '+percent+'%';$('side-v'+(p.i+1)).textContent=done?'已完成':percent+'%';p.button.disabled=!has||done||signed||op;p.button.textContent=done?'✓ 已完成':active===p&&!p.video.paused?'Ⅱ 暫停':saved?'▶ 續看':'▶ 播放';p.poster.hidden=has&&p.loaded||done;if(!has)p.poster.hidden=false;});
}
function syncUnitChoices(){
 const value=$('unit').value.trim();
 $('unit-chips').querySelectorAll('button').forEach(button=>{const selected=button.dataset.unit===value;button.setAttribute('aria-pressed',String(selected));button.disabled=!!profile;});
}
function renderUnitChoices(){
 const units=Array.isArray(cfg?.units)?cfg.units:[];
 const root=$('unit-chips'),more=$('unit-more'),options=$('unit-options');root.replaceChildren();options.replaceChildren();
 for(const unit of units){const opt=document.createElement('option');opt.value=unit;options.append(opt);}
 for(const unit of (expandedUnits?units:units.slice(0,8))){
  const btn=document.createElement('button');btn.type='button';btn.className='unit-chip';btn.dataset.unit=unit;btn.textContent=unit;
  btn.addEventListener('click',()=>{if(profile)return;$('unit').value=unit;syncUnitChoices();});root.append(btn);
 }
 more.hidden=units.length<=8;more.textContent=expandedUnits?'收合':'展開全部';more.setAttribute('aria-expanded',String(expandedUnits));$('unit-suggestions').hidden=!!profile||!units.length;syncUnitChoices();
}
$('unit').addEventListener('input',syncUnitChoices);
$('unit-more').addEventListener('click',()=>{expandedUnits=!expandedUnits;renderUnitChoices();});
function makePlayers(){
 $('video-list').replaceChildren();
 const playIcon='<svg viewBox="0 0 52 52" fill="none" stroke="currentColor" stroke-width="2"><circle cx="26" cy="26" r="23"/><path d="m21 16 15 10-15 10z" fill="currentColor" stroke="none"/></svg>';
 players=cfg.videos.map((info,i)=>{
  const root=document.createElement('article');root.className='video-card';root.innerHTML='<div class="head"><div class="video-label"><span class="video-num"></span><h3></h3></div><span class="tag"></span></div><div class="screen"><video playsinline preload="metadata" disablepictureinpicture controlslist="nodownload noplaybackrate noremoteplayback" tabindex="-1"></video><div class="poster">'+playIcon+'<span>確認基本資料後開始播放</span></div></div><div class="controls"><button type="button" class="btn" disabled>▶ 播放</button><div class="track" aria-label="已儲存觀看進度"><span></span></div><span class="time"></span></div><p class="video-message" aria-live="polite">必修影片 · '+escTime(info.duration)+'</p>';
  root.querySelector('.video-num').textContent='0'+(i+1);root.querySelector('h3').textContent=info.title;$('video-list').append(root);
  const p={i,info,video:root.querySelector('video'),poster:root.querySelector('.poster'),badge:root.querySelector('.tag'),button:root.querySelector('button'),bar:root.querySelector('.track span'),time:root.querySelector('.time'),message:root.querySelector('.video-message'),loaded:false,playKey:'',armedAt:0,seeking:false};
  p.video.src=info.url;p.video.disableRemotePlayback=true;
  p.video.addEventListener('loadedmetadata',()=>{p.loaded=true;if(Math.abs(p.video.duration-info.duration)>.75){p.loaded=false;msg(p,'影片長度與後台設定不符，請聯絡管理者。',true);}recUI();});
  p.video.addEventListener('error',()=>{p.loaded=false;msg(p,'影片無法載入。請確認 MP4 網址、網路及檔案權限。',true);if(active===p)halt(p);});
  p.video.addEventListener('ratechange',()=>{if(p.video.playbackRate!==1){p.video.playbackRate=1;if(active===p){halt(p);msg(p,'不允許調整播放速度，請重新播放。',true);}}});
  p.video.addEventListener('seeking',()=>{if(!p.seeking&&active===p){halt(p);msg(p,'不允許跳播，請從上次儲存位置繼續。',true);}});
  p.video.addEventListener('ended',()=>{if(active===p&&!op)checkpoint(p,true);});
  p.video.addEventListener('play',recUI);p.video.addEventListener('pause',recUI);p.button.addEventListener('click',()=>toggle(p));
  p.video.addEventListener('contextmenu',e=>e.preventDefault());return p;
 });
}
function msg(p,t,error=false){p.message.textContent=t;p.message.className='video-message'+(error?' error':'');}
function resetTime(p){if(!p.loaded)return;const target=Math.min(profile?.progress[p.i]||0,p.video.duration||p.info.duration);if(Math.abs(p.video.currentTime-target)<.03)return;p.seeking=true;const clear=()=>{p.seeking=false;};p.video.addEventListener('seeked',clear,{once:true});p.video.currentTime=target;setTimeout(clear,1000);}
function halt(p){p.video.pause();if(active===p)active=null;p.playKey='';resetTime(p);recUI();}
async function toggle(p){
 if(op||!profile||profile.signed||profile.completed[p.i])return;
 if(!p.loaded){msg(p,'影片尚未準備就緒，請確認網路、網址及影片長度。',true);return;}
 // 可任選影片：切換時先暫停目前影片並保存進度，再向後台申請另一部影片的播放驗證。
 if(active&&active!==p){
  const previous=active;
  previous.video.pause();
  const saved=await checkpoint(previous,previous.video.ended,true);
  if(!saved||op||active||document.hidden||!profile||profile.signed||profile.completed[p.i])return;
 }
 if(active===p&&!p.video.paused){p.video.pause();await checkpoint(p,p.video.ended,true);return;}
 if(active===p&&p.playKey&&Date.now()-p.armedAt<20000){try{await p.video.play();msg(p,'正在播放，進度將自動儲存。');recUI();}catch(_){msg(p,'瀏覽器尚未允許播放，請再按播放。',true);}return;}
 op=true;recUI();try{const result=await api('start',auth({video:p.info.id}));profile=result;if(profile.completed[p.i]||profile.signed)return;p.playKey=result.play;p.armedAt=Date.now();resetTime(p);if(document.hidden){halt(p);return;}active=p;
  try{await p.video.play();msg(p,'正在播放，進度將自動儲存。');}catch(_){msg(p,'影片已準備好，請再按一次播放。');}
 }catch(e){halt(p);msg(p,friendly(e),true);}finally{op=false;recUI();}
}
async function checkpoint(p,ended=false,stop=false){
 if(op||active!==p||!p.playKey)return false;
 const pos=p.video.currentTime,delta=pos-(profile.progress[p.i]||0);
 if(delta<.1&&!ended){if(stop){halt(p);msg(p,'已暫停，可繼續觀看。');}return true;}
 op=true;recUI();try{const r=await api('tick',auth({video:p.info.id,position:pos,ended,play:p.playKey}));profile=r;
  if(r.completed[p.i]){halt(p);msg(p,'✓ 已完成觀看並儲存紀錄。');}
  else if(ended){halt(p);msg(p,'結尾尚未通過驗證，請續看最後片段。',true);return false;}
  else if(stop||active!==p||document.hidden){halt(p);msg(p,'已暫停，進度已儲存。');}
  else msg(p,'已儲存 '+escTime(r.progress[p.i])+'，請繼續觀看。');
  return true;
 }catch(e){halt(p);msg(p,friendly(e),true);return false;}finally{op=false;recUI();}
}
setInterval(()=>{
 if(!active||op||document.hidden)return;const p=active;
 if(p.video.ended){checkpoint(p,true);return;}
 if(!p.video.paused&&p.video.currentTime-(profile?.progress[p.i]||0)>=5.7)checkpoint(p);
},350);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active){const p=active;halt(p);msg(p,'因頁面切換已暫停，請回到本頁續看。');}});
window.addEventListener('pagehide',()=>{if(active)active.video.pause();});
function adopt(r,c){storeCred(c);profile=r;players.forEach(resetTime);recUI();}
async function resume(c){const r=await api('resume',c);adopt(r,c);}
$('identity-form').addEventListener('submit',async e=>{e.preventDefault();if(!initialized||profile)return;hide($('profile-alert'));let staff=$('staff').value.trim().toUpperCase(),old=readCred(),c=old&&old.staff===staff?old:{staff,token:makeToken()};storeCred(c);$('register').disabled=true;try{const r=await api('register',{...c,name:$('name').value.trim(),unit:$('unit').value.trim(),date:$('date').value});adopt(r,c);$('training').scrollIntoView({behavior:'smooth',block:'start'});}catch(err){if(isInvalid(err))forgetCred();show($('profile-alert'),friendly(err));}finally{recUI();}});
$('confirm').addEventListener('change',recUI);
$('sign').addEventListener('click',async()=>{if(!profile||profile.signed||!profile.completed.every(Boolean)||!$('confirm').checked)return;$('sign').disabled=true;hide($('sign-alert'));try{profile=await api('sign',auth({confirm:true}));recUI();$('attendance').scrollIntoView({behavior:'smooth',block:'center'});}catch(err){show($('sign-alert'),friendly(err));recUI();}});
function clearDevice(){if(confirm('清除後本裝置將不再記住此次報到，已儲存的後台紀錄仍會保留。未完成者如需重新報到，請聯絡管理者。確定清除？')){forgetCred();location.reload();}}
$('forget').addEventListener('click',clearDevice);$('clear-invalid').addEventListener('click',clearDevice);
(async function init(){
 $('date').value=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 $('demo-banner').hidden=!DEMO;
 try{cfg=await api('config');$('site-title').textContent=cfg.title;$('site-description').textContent=cfg.description;renderUnitChoices();makePlayers();const c=readCred();if(c){try{await resume(c);}catch(err){if(isInvalid(err)){forgetCred();$('staff').value=c.staff;}show($('profile-alert'),friendly(err));}}initialized=true;hide($('connection'));recUI();}catch(e){show($('connection'),e.message+'（請重新整理後再試）');}
})();
