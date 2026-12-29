'use strict';
const $=id=>document.getElementById(id);let token='',records=[],config=null,filtered=[],resetTarget=null,resetting=false;
$('demo-banner').hidden=!DEMO;
const alertBox=(id,message)=>{const e=$(id);e.textContent=message;e.className='alert error';e.hidden=false;};
const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
function videoText(r,i){if(r.completed[i])return '✓ 已完成';const n=Number(r.progress[i])||0,v=config?.videos?.[i];if(v&&r.versions[i]===v.version)return Math.min(99,Math.floor(n/v.duration*100))+'%';return n?fmt(n)+' 已觀看':'未觀看';}
function display(){
 const q=$('search').value.trim().toLowerCase(),month=$('month').value,unit=$('unit-filter').value,status=$('status-filter').value;
 filtered=records.filter(r=>(!q||(r.staff+' '+r.name).toLowerCase().includes(q))&&(!month||r.date.startsWith(month))&&(!unit||r.unit===unit)&&(!status||(status==='done'&&r.signed)||(status==='pending'&&!r.signed)||(status==='ready'&&!r.signed&&r.completed.every(Boolean))));
 const n=filtered.length,c=filtered.filter(r=>r.signed).length;$('total').textContent=n;$('done').textContent=c;$('pending').textContent=n-c;$('rate').textContent=(n?Math.round(c/n*100):0)+'%';$('count').textContent=n+' 筆';
 $('records').replaceChildren();$('empty').hidden=n!==0;
 for(const r of filtered){const tr=document.createElement('tr');const cells=[r.staff,r.name,r.unit,r.date,videoText(r,0),videoText(r,1),r.signed?'已簽到':r.completed.every(Boolean)?'待簽到':'觀看未完成',r.signed||'—',r.updated||'—'];cells.forEach((value,i)=>{const td=document.createElement('td');if(i===6){const badge=document.createElement('span');badge.className='tag '+(r.signed?'good':'warn');badge.textContent=value;td.append(badge);}else td.textContent=value;tr.append(td);});const actionCell=document.createElement('td'),resetButton=document.createElement('button');resetButton.type='button';resetButton.className='btn secondary reset-button';resetButton.textContent='重置報到';resetButton.disabled=DEMO||!r.resetKey||resetting;resetButton.addEventListener('click',()=>openReset(r));actionCell.append(resetButton);tr.append(actionCell);$('records').append(tr);}
}
async function load(){const result=await api('adminList',{token});config=result.config;records=result.records.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));const prev=$('unit-filter').value;const units=[...new Set([...(config?.units||[]),...records.map(r=>r.unit)])].sort();$('unit-filter').replaceChildren(new Option('全部單位',''));units.forEach(u=>$('unit-filter').add(new Option(u,u)));if(units.includes(prev))$('unit-filter').value=prev;$('updated').textContent='資料更新：'+nowText();display();}
function clearSession(){resetTarget=null;if($('reset-dialog').open)$('reset-dialog').close();token='';records=[];filtered=[];config=null;$('records').replaceChildren();$('dashboard').hidden=true;$('login-panel').hidden=false;$('password').value='';}
$('login').addEventListener('submit',async e=>{e.preventDefault();$('login-button').disabled=true;$('login-error').hidden=true;try{const result=await api('adminLogin',{account:$('account').value.trim(),password:$('password').value});token=result.token;$('password').value='';await load();$('login-panel').hidden=true;$('dashboard').hidden=false;}catch(err){clearSession();alertBox('login-error',err.message);}finally{$('login-button').disabled=false;}});
function openReset(record){
 if(!token||!record.resetKey||resetting)return;
 resetTarget=record;$('reset-person').textContent=record.staff+' ／ '+record.name+' ／ '+record.unit;
 $('reset-reason').value='';$('reset-error').hidden=true;$('reset-submit').disabled=false;$('reset-cancel').disabled=false;$('reset-dialog').showModal();$('reset-reason').focus();
}
$('reset-cancel').addEventListener('click',()=>{if(!resetting)$('reset-dialog').close();});
$('reset-dialog').addEventListener('cancel',e=>{if(resetting)e.preventDefault();});
$('reset-dialog').addEventListener('close',()=>{if(!resetting)resetTarget=null;});
$('reset-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!resetTarget||!token||resetting)return;
 const record=resetTarget,reason=$('reset-reason').value.trim();if(!reason){alertBox('reset-error','請填寫重置原因。');return;}
 resetting=true;$('reset-submit').disabled=true;$('reset-cancel').disabled=true;$('reset-error').hidden=true;display();
 try{
  const result=await api('adminReset',{token,staff:record.staff,resetKey:record.resetKey,reason,confirm:true});
  if(!result?.archived)throw Error('未確認重置結果，請重新整理清單。');
  records=records.filter(r=>r.staff!==record.staff);resetTarget=null;$('reset-dialog').close();
  const feedback=$('admin-alert');feedback.textContent='已重置 '+record.staff+'；原紀錄已備份，可以重新報到。';feedback.className='alert';feedback.hidden=false;
  try{await load();}catch(_){display();}
 }catch(err){alertBox('reset-error',err.message+' 如連線逾時，請關閉視窗並重新整理確認。');}
 finally{resetting=false;$('reset-submit').disabled=false;$('reset-cancel').disabled=false;display();}
});
$('logout').addEventListener('click',async()=>{const t=token;clearSession();$('account').value='';try{await api('adminLogout',{token:t});}catch(_){}});
$('refresh').addEventListener('click',async()=>{$('refresh').disabled=true;$('admin-alert').hidden=true;try{await load();}catch(e){if(e.message.includes('登入已過期')){clearSession();alertBox('login-error',e.message);}else alertBox('admin-alert',e.message);}finally{$('refresh').disabled=false;}});
['search','month','unit-filter','status-filter'].forEach(id=>$(id).addEventListener('input',display));
$('clear').addEventListener('click',()=>{['search','month','unit-filter','status-filter'].forEach(id=>$(id).value='');display();});
function csvCell(value){let s=String(value??'');if(/^\s*[=+@\-\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
$('export').addEventListener('click',()=>{const headings=['人事號','姓名','任職單位','報到日期','建立時間','影片一版本','影片一觀看秒數','影片一完成時間','影片二版本','影片二觀看秒數','影片二完成時間','簽到時間','狀態','最後更新'];const lines=[headings,...filtered.map(r=>[r.staff,r.name,r.unit,r.date,r.created,r.versions[0],r.progress[0],r.completed[0],r.versions[1],r.progress[1],r.completed[1],r.signed,r.signed?'已簽到':'未簽到',r.updated])];const blob=new Blob(['\ufeff'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='新人教育訓練報到紀錄_'+nowText().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
