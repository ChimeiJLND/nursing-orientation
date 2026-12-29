'use strict';
const $=id=>document.getElementById(id);
const KEY='nursing-orientation-v1:'+location.pathname.replace(/index\.html$/,'');
let cfg=null,profile=null,credentials=null,players=[],active=null,op=false,initialized=false,expandedUnits=false;
const escTime=s=>{s=Math.max(0,Math.floor(Number(s)||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
const show=(el,message,type='error')=>{el.textContent=message;el.className='alert '+type;el.hidden=false;};
const hide=el=>{el.hidden=true;};
// 僅清理舊版記憶，不在 localStorage / sessionStorage 存放任何個人登入資料。
function forgetLegacy(){try{localStorage.removeItem(KEY);}catch(_){}}
function friendly(err){return String(err?.message||'系統暫時無法連線。');}
function taipeiToday(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function auth(extra={}){return {...credentials,...extra};}
function setStep(id,state){$(id).className='step '+state;$(id).querySelector('.dot').textContent=state==='done'?'✓':id.slice(-1);}
function labelTag(id,label,good=false){$(id).textContent=label;$(id).className='tag'+(good?' good':'');}
function recUI(){
 const has=!!profile,signed=!!profile?.signed,complete=profile?.completed.filter(Boolean).length||0;
 for(const id of ['staff','name','unit','date'])$(id).disabled=has||op;
 $('register').disabled=has||op||!initialized;$('register').hidden=has;
 $('switch-person').hidden=!has;$('switch-person').disabled=op;$('switch-signed').disabled=op;
 if(has){$('staff').value=profile.staff;$('name').value=profile.name;$('unit').value=profile.unit;$('date').value=profile.date;}
 $('unit-suggestions').hidden=has||!cfg?.units?.length;
 syncUnitChoices();
 labelTag('identity-tag',has?'已確認':'待填寫',has);labelTag('training-tag',complete+' / 2 完成',complete===2);labelTag('sign-tag',signed?'已簽到':complete===2?'可簽到':'未開放',signed);
 setStep('step-1',has?'done':'active');setStep('step-2',complete===2?'done':has?'active':'');setStep('step-3',signed?'done':complete===2?'active':'');
 const pct=(has?25:0)+complete*25+(signed?25:0);$('hero-percent').textContent=pct+'%';$('hero-bar').style.width=pct+'%';$('hero-hint').textContent=signed?'已完成報到':complete===2?'請進行線上簽到':has?'觀看必修影片':'尚未開始';
 $('side-identity').textContent=has?'已確認':'尚未填寫';$('side-sign').textContent=signed?'已簽到':'未完成';
 $('last-save').textContent=profile?.updated?'最後更新：'+profile.updated:'完成後台驗證後會自動更新。';
  $('confirm').disabled=complete!==2||signed||op;
 $('sign').disabled=complete!==2||signed||op||!$('confirm').checked;
 $('sign').textContent=complete!==2?'完成影片後開放簽到':'確認並送出線上簽到';
 $('signed').hidden=!signed;$('sign-content').hidden=signed;
 if(signed)$('signed-time').textContent='簽到時間：'+profile.signed;
 players.forEach(p=>{const done=!!profile?.completed[p.i],saved=profile?.progress[p.i]||0,percent=done?100:Math.min(99,Math.floor(saved/p.info.duration*100));p.badge.textContent=done?'已完成':saved?'觀看中':'未觀看';p.badge.className='tag'+(done?' good':saved?' warn':'');p.bar.style.width=percent+'%';p.time.textContent=escTime(saved)+' / '+escTime(p.info.duration)+' · '+percent+'%';$('side-v'+(p.i+1)).textContent=done?'已完成':percent+'%';p.button.disabled=!has||done||signed||op;p.button.textContent=done?'✓ 已完成':active===p&&!p.video.paused?'Ⅱ 暫停':saved?'▶ 續看':'▶ 播放';p.poster.hidden=has&&p.loaded||done;if(!has)p.poster.hidden=false;});
}
function syncUnitChoices(){
 const value=$('unit').value.trim();
 $('unit-chips').querySelectorAll('button').forEach(button=>{const selected=button.dataset.unit===value;button.setAttribute('aria-pressed',String(selected));button.disabled=!!profile||op;});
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
function adopt(result){
 if(!result||!result.profile||!result.token)throw Error('後台尚未更新，請聯絡管理者。');
 profile=result.profile;credentials={staff:profile.staff,token:result.token};
 players.forEach(resetTime);recUI();
}
$('identity-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!initialized||profile||op)return;hide($('profile-alert'));
 const staff=$('staff').value.trim().toUpperCase(),name=$('name').value.trim(),unit=$('unit').value.trim(),date=$('date').value;
 if(!staff||!name){show($('profile-alert'),'請輸入人事號及姓名。');return;}
 op=true;recUI();
 try{
  const result=await api('enter',{staff,name,unit,date});
  adopt(result);
  $(profile.signed?'attendance':'training').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(err){show($('profile-alert'),friendly(err));}
 finally{op=false;recUI();}
});
$('confirm').addEventListener('change',recUI);
$('sign').addEventListener('click',async()=>{
 if(op||!profile||profile.signed||!profile.completed.every(Boolean)||!$('confirm').checked)return;
 op=true;recUI();hide($('sign-alert'));
 try{profile=await api('sign',auth({confirm:true}));$('attendance').scrollIntoView({behavior:'smooth',block:'center'});}
 catch(err){show($('sign-alert'),friendly(err));}
 finally{op=false;recUI();}
});
function resetPerson(){
 players.forEach(p=>{p.video.pause();p.playKey='';p.armedAt=0;});
 active=null;profile=null;credentials=null;forgetLegacy();
 $('identity-form').reset();$('staff').value='';$('name').value='';$('unit').value='';$('date').value=taipeiToday();$('confirm').checked=false;
 $('signed-time').textContent='';hide($('profile-alert'));hide($('sign-alert'));
 players.forEach(p=>{resetTime(p);msg(p,'必修影片 · '+escTime(p.info.duration));});
 expandedUnits=false;renderUnitChoices();recUI();
}
async function switchPerson(){
 if(op||!profile)return;
 // 盡力保存正在觀看的片段，再撤銷本次短期工作階段。
 if(active){const previous=active;previous.video.pause();await checkpoint(previous,previous.video.ended,true);}
 const old=credentials;
 // 立即清空畫面；撤銷請求即使延遲，也只能撤銷舊憑證，不能影響新登入者。
 if(old)api('leave',old).catch(()=>{});
 resetPerson();op=false;recUI();$('identity').scrollIntoView({behavior:'smooth',block:'start'});
}
$('switch-person').addEventListener('click',switchPerson);
$('switch-signed').addEventListener('click',switchPerson);
// 瀏覽器返回/快取恢復也不保留前一人的表單與資料。
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
(async function init(){
 forgetLegacy();$('identity-form').reset();$('staff').value='';$('name').value='';$('unit').value='';$('date').value=taipeiToday();
 $('demo-banner').hidden=!DEMO;
 try{cfg=await api('config');$('site-title').textContent=cfg.title;$('site-description').textContent=cfg.description;renderUnitChoices();makePlayers();initialized=true;hide($('connection'));recUI();}
 catch(e){show($('connection'),friendly(e)+'（請重新整理後再試）');}
})();
