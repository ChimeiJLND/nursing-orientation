'use strict';
const DEMO = !String(window.ORIENTATION_CONFIG?.API_URL||'').trim();
const makeToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
const demoCfg={title:'新進人員報到暨教育訓練',description:'歡迎加入護理團隊。請完成基本資料、兩部必修影片及線上簽到。',units:['一般病房','加護病房','急診','門診','其他'],videos:[{id:1,title:'新進人員教育訓練（一）',url:'videos/demo.mp4',duration:12,version:'demo1'},{id:2,title:'新進人員教育訓練（二）',url:'videos/demo.mp4',duration:12,version:'demo2'}]};
const nowText=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Taipei'});
const demoRecords=new Map();
let demoProfile=null,demoToken='',demoPlay='',demoPrev=0,demoSlot=0;
function demoApi(action,a){
 if(action==='config')return demoCfg;
 if(action==='adminLogin'){if(String(a.account||'').toLowerCase()!=='admin'||a.password!=='demo12345678')throw Error('示範帳號：admin，密碼：demo12345678');return {token:'demo-admin'};}
 if(action==='adminList'){if(a.token!=='demo-admin')throw Error('請重新登入');return {config:demoCfg,records:[{staff:'DEMO001',name:'示範新人甲',unit:'一般病房',date:'2026-12-22',progress:[12,12],completed:['已完成','已完成'],signed:'2026-12-22 09:30:00',updated:'2026-12-22 09:30:00',created:'2026-12-22 09:20:00',versions:['demo1','demo2']},{staff:'DEMO002',name:'示範新人乙',unit:'急診',date:'2026-12-22',progress:[12,6],completed:['已完成',''],signed:'',updated:'2026-12-22 10:30:00',created:'2026-12-22 10:20:00',versions:['demo1','demo2']}]};}
 if(action==='adminLogout')return true;
 if(action==='enter'){
  const staff=String(a.staff||'').trim().toUpperCase(),name=String(a.name||'').trim();
  if(!staff||!name)throw Error('請輸入人事號及姓名。');
  let record=demoRecords.get(staff);
  if(record&&record.name!==name)throw Error('人事號或姓名不符，請確認後再試。');
  if(!record){if(!a.unit||!a.date)throw Error('首次報到請填寫任職單位及報到日期。');record={staff,name,unit:a.unit,date:a.date,progress:[0,0],completed:['',''],signed:'',updated:nowText()};demoRecords.set(staff,record);}
  demoProfile=record;demoToken=makeToken();demoPlay='';return {profile:structuredClone(record),token:demoToken};
 }
 if(action==='leave'){if(demoProfile&&a.staff===demoProfile.staff&&a.token===demoToken){demoProfile=null;demoToken='';demoPlay='';}return true;}
 if(!demoProfile||a.token!==demoToken||a.staff!==demoProfile.staff)throw Error('示範模式重新整理後不會保留資料。');
 if(action==='resume')return structuredClone(demoProfile);
 if(action==='start'){demoPlay=makeToken();demoPrev=Date.now();demoSlot=a.video;return {...structuredClone(demoProfile),play:demoPlay};}
 if(action==='tick'){let i=a.video-1;if(a.play!==demoPlay||demoSlot!==a.video||a.position-demoProfile.progress[i]>(Date.now()-demoPrev)/1000+1)throw Error('進度驗證失敗。');demoPrev=Date.now();demoProfile.progress[i]=Math.min(12,a.position);if(a.ended&&a.position>=11.25){demoProfile.progress[i]=12;demoProfile.completed[i]=nowText();}demoProfile.updated=nowText();}
 if(action==='sign'){if(!a.confirm||!demoProfile.completed.every(Boolean))throw Error('請完成影片及確認。');demoProfile.signed=demoProfile.signed||nowText();}
 return structuredClone(demoProfile);
}
let bridgePromise=null,bridgeWindow,bridgeOrigin,bridgeNonce,bridgeFrame,requests=new Map();
function bridge(){
 if(bridgePromise)return bridgePromise;
 bridgePromise=new Promise((resolve,reject)=>{
  const url=String(window.ORIENTATION_CONFIG.API_URL).trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)){reject(Error('config.js 的 Apps Script 網址格式不正確。'));return;}
  bridgeNonce=makeToken();bridgeFrame=document.createElement('iframe');bridgeFrame.title='Google 後台通訊';bridgeFrame.style.cssText='position:absolute;width:1px;height:1px;border:0;clip-path:inset(50%);pointer-events:none';bridgeFrame.setAttribute('aria-hidden','true');bridgeFrame.tabIndex=-1;
  let timer=setTimeout(()=>{reject(Error('無法連線至 Google 後台。確認部署為任何人、GitHub 網站來源設定正確，並以正式 GitHub 網址開啟。'));},25000);
  window.addEventListener('message',e=>{
   const d=e.data;if(!d||d.nonce!==bridgeNonce||!/^https:\/\/([a-z0-9-]+\.)?(googleusercontent\.com|script\.google\.com)$/i.test(e.origin))return;
   if(d.type==='orientation-ready'){if(!bridgeWindow){bridgeWindow=e.source;bridgeOrigin=e.origin;}if(e.source!==bridgeWindow||e.origin!==bridgeOrigin)return;clearTimeout(timer);bridgeWindow.postMessage({type:'orientation-ack',nonce:bridgeNonce},bridgeOrigin);resolve();return;}
   if(e.source!==bridgeWindow||e.origin!==bridgeOrigin||d.type!=='orientation-response')return;
   const req=requests.get(d.id);if(!req)return;requests.delete(d.id);clearTimeout(req.timer);if(d.result?.ok)req.resolve(d.result.data);else req.reject(Error(d.result?.error||'後台回應異常。'));
  });
  bridgeFrame.src=url+'?nonce='+bridgeNonce;document.body.append(bridgeFrame);
 });
 return bridgePromise;
}
async function api(action,args={}){
 if(DEMO)return demoApi(action,args);
 await bridge();
 return new Promise((resolve,reject)=>{const id=makeToken(),timer=setTimeout(()=>{requests.delete(id);reject(Error('後台回應逾時；請確認網路並重新整理後續看。'));},28000);requests.set(id,{resolve,reject,timer});bridgeWindow.postMessage({type:'orientation-request',nonce:bridgeNonce,id,action,args},bridgeOrigin);});
}
