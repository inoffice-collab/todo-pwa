(()=>{'use strict';
const DB='todo-pwa-db',STORE='tasks',$=id=>document.getElementById(id);
const CATS=['ส่วนตัว','งาน','อื่น ๆ','หมอนัด'];
let db,tasks=[],editingId=null,viewDate=new Date(),selectedDate=localDate(new Date()),toastTimer;

/* ---------- helpers ---------- */
function localDate(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function today(){return localDate(new Date())}
function nowTime(){const d=new Date();return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`}
function toDate(key){return new Date(key+'T00:00:00')}
function thShort(key){return toDate(key).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'numeric'})}
function thLong(key){const d=toDate(key),f=o=>new Intl.DateTimeFormat('th-TH',o).format(d);return `${f({weekday:'long'})}ที่ ${d.getDate()} ${f({month:'long'})} พ.ศ. ${d.getFullYear()+543}`}
function thNumeric(key){const [y,m,d]=key.split('-');return `${d}/${m}/${Number(y)+543}`}
function notify(s){$('toast').textContent=s;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2300)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function catOf(t){return CATS.includes(t.category)?t.category:'อื่น ๆ'}
function catClass(c){return c==='งาน'?'work':c==='ส่วนตัว'?'personal':c==='หมอนัด'?'appointment':'other'}
function byTime(a,b){const at=a.time||'99:99',bt=b.time||'99:99';return at.localeCompare(bt)||(a.createdAt||0)-(b.createdAt||0)}
function clock(){const d=new Date();$('liveDate').textContent=new Intl.DateTimeFormat('th-TH',{dateStyle:'full'}).format(d);$('liveTime').textContent=new Intl.DateTimeFormat('th-TH',{hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(d);try{$('timezoneLabel').textContent=`เขตเวลา ${Intl.DateTimeFormat().resolvedOptions().timeZone||'ตามอุปกรณ์'}`}catch{}}

/* ---------- storage ---------- */
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:'id'})};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function tx(mode,fn){return new Promise((res,rej)=>{const t=db.transaction(STORE,mode),s=t.objectStore(STORE);let r;try{r=fn(s)}catch(e){rej(e);return}t.oncomplete=()=>res(r?.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)})}
async function load(){tasks=await tx('readonly',s=>s.getAll());tasks.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.time||'').localeCompare(b.time||'')||b.createdAt-a.createdAt);updateSummary();renderCalendar();renderSearch();updatePrintCount()}
async function save(t){await tx('readwrite',s=>s.put(t));await load()}
async function del(id){await tx('readwrite',s=>s.delete(id));await load()}

/* ---------- daily cleanup ---------- */
// ลบเฉพาะงานที่ติ๊กเสร็จแล้วและวันที่ของงานผ่านไปแล้ว
async function removeExpiredCompleted(){
  const cutoff=today();
  const expired=tasks.filter(t=>t.completed&&t.date&&t.date<cutoff);
  if(!expired.length)return;
  await tx('readwrite',s=>expired.forEach(t=>s.delete(t.id)));
  await load();
}
let cleanupDate=today();
async function checkDayRollover(){
  const current=today();
  if(current===cleanupDate)return;
  cleanupDate=current;
  await removeExpiredCompleted();
}
function showTodayPopup(){
  const todays=tasks.filter(t=>t.date===today()).sort(byTime);
  if(!todays.length)return;
  $('todayPopupDate').textContent=thLong(today());
  $('todayPopupCount').textContent=`วันนี้มีงาน ${todays.length} รายการ`;
  $('todayPopupList').innerHTML=todays.map(t=>`
    <article class="today-popup-item ${catClass(catOf(t))} ${t.completed?'is-completed':''}">
      <span class="today-popup-time">${t.time?esc(t.time)+' น.':'ไม่ระบุเวลา'}</span>
      <span class="today-popup-title">${esc(t.title)}</span>
      ${t.completed?'<span class="today-popup-status">เสร็จแล้ว</span>':''}
    </article>`).join('');
  $('todayPopup').hidden=false;
  document.body.classList.add('popup-open');
}
function closeTodayPopup(){
  $('todayPopup').hidden=true;
  document.body.classList.remove('popup-open');
}
$('todayPopupClose').addEventListener('click',closeTodayPopup);
$('todayPopup').addEventListener('click',e=>{if(e.target===$('todayPopup'))closeTodayPopup()});

/* ---------- task markup ---------- */
function actionsMarkup(t){return `<div class="task-actions"><button class="icon-button" data-action="edit" data-id="${esc(t.id)}" aria-label="แก้ไข">✎</button><button class="icon-button" data-action="delete" data-id="${esc(t.id)}" aria-label="ลบ">×</button></div>`}
function checkMarkup(t){return `<input class="task-check" type="checkbox" data-action="toggle" data-id="${esc(t.id)}" ${t.completed?'checked':''} aria-label="เสร็จแล้ว">`}
// รายละเอียดในหน้า "กำหนดการ"
function detailMarkup(t){
  const category=catOf(t),colorClass=catClass(category);
  const image=t.image?`<a class="task-image-link agenda-image-preview" href="${t.image}" target="_blank" rel="noopener"><img class="task-reference-image" src="${t.image}" alt="รูปภาพอ้างอิงของ ${esc(t.title)}" loading="lazy"></a>`:'';
  return `<article class="task-item agenda-task ${colorClass} ${t.completed?'completed':''}" data-id="${esc(t.id)}">${checkMarkup(t)}<div class="task-main"><button type="button" class="agenda-task-toggle" data-action="expand-detail" data-id="${esc(t.id)}" aria-expanded="false"><span class="agenda-task-heading"><span class="agenda-category-indicator ${colorClass}" title="${esc(category)}" aria-label="หมวดหมู่ ${esc(category)}"></span><span class="agenda-task-name">${esc(t.title)}</span></span><span class="agenda-task-time">${t.time?esc(t.time)+' น.':'ไม่ระบุเวลา'} <span class="expand-mark">＋</span></span></button>${image}<div class="agenda-task-extra" hidden>${t.description?`<p class="task-desc-full">${esc(t.description)}</p>`:'<p class="task-desc-full no-description">ไม่มีรายละเอียดเพิ่มเติม</p>'}</div></div>${actionsMarkup(t)}</article>`;
}

/* ---------- summary ---------- */
function updateSummary(){
  const done=tasks.filter(t=>t.completed).length;
  $('totalCount').textContent=tasks.length;$('pendingCount').textContent=tasks.length-done;$('doneCount').textContent=done;
}

/* ---------- search (schedule page) ---------- */
function renderSearch(){
  const q=$('searchInput').value.trim().toLowerCase(),on=!!q;
  $('calendarView').classList.toggle('searching',on);
  $('searchPanel').classList.toggle('hidden',!on);
  if(!on){$('searchResults').innerHTML='';return}
  const found=tasks.filter(t=>`${t.title} ${t.description||''} ${catOf(t)}`.toLowerCase().includes(q))
    .sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||byTime(a,b));
  $('searchSubtitle').textContent=found.length?`พบ ${found.length} รายการ`:'ไม่พบรายการที่ตรงกับคำค้นหา';
  const groups=[...new Set(found.map(t=>t.date||''))];
  $('searchResults').innerHTML=groups.map(d=>{
    const items=found.filter(t=>(t.date||'')===d);
    const head=d?`<button type="button" class="search-date-head" data-goto="${d}"><span>${thLong(d)}</span><span class="go">ดูในปฏิทิน ›</span></button>`:`<div class="search-date-head static"><span>ไม่ระบุวันที่</span></div>`;
    return `<div class="search-group">${head}<section class="detail-group agenda-detail-list">${items.map(detailMarkup).join('')}</section></div>`;
  }).join('');
}
function clearSearch(){$('searchInput').value='';renderSearch()}
$('searchInput').addEventListener('input',renderSearch);
$('searchInput').addEventListener('keydown',e=>{if(e.key==='Escape')clearSearch()});
$('searchResults').addEventListener('click',e=>{
  const b=e.target.closest('[data-goto]');if(!b)return;
  const d=b.dataset.goto;viewDate=toDate(d);selectedDate=d;clearSearch();renderCalendar();
  $('dayPanel').scrollIntoView({behavior:'smooth',block:'start'});
});

/* ---------- calendar view ---------- */
function renderCalendar(){
  const y=viewDate.getFullYear(),m=viewDate.getMonth();
  $('monthTitle').textContent=new Intl.DateTimeFormat('th-TH',{month:'long',year:'numeric'}).format(new Date(y,m,1));
  const monthTasks=tasks.filter(t=>{if(!t.date)return false;const d=toDate(t.date);return d.getFullYear()===y&&d.getMonth()===m});
  const dates=[...new Set(monthTasks.map(t=>t.date))].sort((a,b)=>toDate(a).getDate()-toDate(b).getDate());
  let html='';
  dates.forEach(key=>{
    const d=toDate(key),dayTasks=monthTasks.filter(t=>t.date===key).sort(byTime);
    const wd=new Intl.DateTimeFormat('th-TH',{weekday:'short'}).format(d);
    const blocks=dayTasks.map(t=>
      `<div class="cat-block agenda-strip ${catClass(catOf(t))} ${t.completed?'is-done':''}" title="${esc(t.title)}"><span class="agenda-strip-time">${t.time?esc(t.time):'ไม่ระบุเวลา'}</span><span class="agenda-strip-title">${esc(t.title)}</span></div>`
    ).join('');
    html+=`<button type="button" class="calendar-day has-events ${key===today()?'today':''} ${key===selectedDate?'selected':''}" data-date="${key}"><div class="cd-head"><span class="calendar-date-number">${d.getDate()}</span><span class="cd-sub">${wd} · ${thShort(key).replace(/^\d+\s/,'')}</span></div>${blocks}</button>`;
  });
  $('calendarGrid').innerHTML=html||'<div class="calendar-no-events">เดือนนี้ยังไม่มีงาน</div>';
  renderDay();
}
function renderDay(){
  const list=selectedDate?tasks.filter(t=>t.date===selectedDate).sort(byTime):[];
  if(!list.length){
    $('selectedDateTitle').textContent='รายละเอียดงาน';
    $('daySubtitle').textContent='แตะกรอบวันที่ด้านบนเพื่อดูรายละเอียด';
    $('dayTasks').innerHTML=selectedDate?`<div class="empty-state"><strong>${thLong(selectedDate)}</strong><p>ไม่มีงานในวันนี้</p></div>`:'';
    return;
  }
  $('selectedDateTitle').textContent=thLong(selectedDate);
  $('daySubtitle').textContent=`${list.length} รายการ`;
  $('dayTasks').innerHTML=`<section class="detail-group agenda-detail-list">${list.map(detailMarkup).join('')}</section>`;
}

let currentView='calendar',viewStack=['calendar'];
function paintView(v){
  const map={tasks:'tasksView',calendar:'calendarView',backup:'backupView'};
  if(!map[v])v='calendar';
  currentView=v;
  document.querySelectorAll('.view').forEach(x=>x.classList.toggle('active',x.id===map[v]));
  document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x.dataset.view===v));
  if(v==='calendar')renderCalendar();
  if(v==='backup'){updatePrintCount();refreshStatus()}
  closeMobileMenu();
  window.scrollTo({top:0,behavior:'smooth'});
}
function switchView(v){
  if(v===currentView){closeMobileMenu();return}
  viewStack.push(v);
  try{history.pushState({todoView:v},'',`#${v}`)}catch{}
  paintView(v);
}
function closeMobileMenu(){
  document.body.classList.remove('menu-open');
  $('menuToggle')?.setAttribute('aria-expanded','false');
}
document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>switchView(b.dataset.view)));
$('menuToggle').addEventListener('click',()=>{
  const open=!document.body.classList.contains('menu-open');
  document.body.classList.toggle('menu-open',open);
  $('menuToggle').setAttribute('aria-expanded',String(open));
});
$('sidebarBackdrop').addEventListener('click',closeMobileMenu);
window.addEventListener('popstate',()=>{
  if(viewStack.length>1)viewStack.pop();
  const previous=viewStack[viewStack.length-1]||'calendar';
  paintView(previous);
});
try{history.replaceState({todoView:'calendar'},'',location.pathname+location.search+'#calendar')}catch{}

/* ---------- image attachments ---------- */
async function imageToDataURL(file){
  if(!file)return '';
  if(!file.type.startsWith('image/'))throw new Error('กรุณาเลือกไฟล์รูปภาพ');
  if(file.size>15*1024*1024)throw new Error('รูปภาพต้องมีขนาดไม่เกิน 15 MB');
  const url=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(file)});
  const img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(new Error('อ่านรูปภาพไม่สำเร็จ'));i.src=url});
  const scale=Math.min(1,1600/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.82);
}

/* ---------- add / edit ---------- */
$('taskDate').value=today();$('taskTime').value=nowTime();
/* ---------- quick date chips ---------- */
function addDays(n){const d=new Date();d.setDate(d.getDate()+n);return localDate(d)}
function syncQuickDates(){document.querySelectorAll('[data-qd]').forEach(b=>b.classList.toggle('active',$('taskDate').value===addDays(Number(b.dataset.qd))))}
document.querySelectorAll('[data-qd]').forEach(b=>b.addEventListener('click',()=>{$('taskDate').value=addDays(Number(b.dataset.qd));syncQuickDates()}));
$('taskDate').addEventListener('input',syncQuickDates);$('taskDate').addEventListener('change',syncQuickDates);
syncQuickDates();
$('taskForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const title=$('taskTitle').value.trim();if(!title)return;
  const stamp=Date.now();
  let image='';try{image=await imageToDataURL($('taskImage').files[0])}catch(err){return notify(err.message)}
  await save({id:crypto.randomUUID?crypto.randomUUID():`${stamp}-${Math.random()}`,title,description:$('taskDesc').value.trim(),category:(document.querySelector('input[name="taskCategory"]:checked')||{}).value||'ส่วนตัว',date:$('taskDate').value||'',time:$('taskTime').value||'',image,completed:false,createdAt:stamp,updatedAt:stamp});
  $('taskForm').reset();$('taskDate').value=today();$('taskTime').value=nowTime();syncQuickDates();$('taskTitle').focus();notify('เพิ่มงานแล้ว');
});
async function actionHandler(e){
  const c=e.target.closest('[data-action]');if(!c)return;
  const t=tasks.find(x=>x.id===c.dataset.id);if(!t)return;
  if(c.dataset.action==='expand-detail'){
    const item=c.closest('.agenda-task'),extra=item?.querySelector('.agenda-task-extra');
    if(extra){const expanded=!extra.hidden;extra.hidden=expanded;c.setAttribute('aria-expanded',String(!expanded));const mark=c.querySelector('.expand-mark');if(mark)mark.textContent=expanded?'＋':'−';}
  }
  else if(c.dataset.action==='toggle'){t.completed=c.checked;t.updatedAt=Date.now();await save(t);notify(t.completed?'ทำรายการเสร็จแล้ว':'ย้ายกลับไปงานค้างแล้ว')}
  else if(c.dataset.action==='delete'){if(confirm(`ต้องการลบ “${t.title}” หรือไม่?`)){await del(t.id);notify('ลบรายการแล้ว')}}
  else if(c.dataset.action==='edit'){editingId=t.id;$('editTitle').value=t.title;$('editDesc').value=t.description||'';$('editCategory').value=catOf(t);$('editDate').value=t.date||'';$('editTime').value=t.time||'';$('editImage').value='';$('editImage').dataset.remove='0';$('editImageStatus').textContent=t.image?'มีรูปภาพแนบอยู่แล้ว (เลือกไฟล์ใหม่เพื่อแทนที่)':'ยังไม่มีรูปภาพแนบ';$('editDialog').showModal()}
}
['searchResults','dayTasks'].forEach(id=>{$(id).addEventListener('click',actionHandler);$(id).addEventListener('change',e=>{if(e.target.matches('[data-action="toggle"]'))actionHandler(e)})});
$('editForm').addEventListener('submit',async e=>{
  if(e.submitter?.value==='cancel')return;
  e.preventDefault();
  const t=tasks.find(x=>x.id===editingId),title=$('editTitle').value.trim();if(!t||!title)return;
  t.title=title;t.description=$('editDesc').value.trim();t.category=$('editCategory').value;t.date=$('editDate').value||'';t.time=$('editTime').value||'';
  try{if($('editImage').dataset.remove==='1')delete t.image;else if($('editImage').files[0])t.image=await imageToDataURL($('editImage').files[0])}catch(err){return notify(err.message)}
  t.updatedAt=Date.now();
  delete t.priority;
  await save(t);$('editDialog').close();notify('แก้ไขรายการแล้ว');
});
$('removeEditImage').addEventListener('click',()=>{$('editImage').dataset.remove='1';$('editImage').value='';$('editImageStatus').textContent='รูปภาพจะถูกลบเมื่อกดบันทึก'});
$('editImage').addEventListener('change',()=>{$('editImage').dataset.remove='0';$('editImageStatus').textContent=$('editImage').files[0]?.name||'ยังไม่มีรูปภาพใหม่ที่เลือก'});
$('clearDoneBtn').addEventListener('click',async()=>{const done=tasks.filter(t=>t.completed);if(!done.length)return notify('ไม่มีงานที่เสร็จแล้ว');if(!confirm(`ลบรายการที่เสร็จแล้วทั้งหมด ${done.length} รายการหรือไม่?`))return;await tx('readwrite',s=>done.forEach(t=>s.delete(t.id)));await load();notify('ลบงานที่เสร็จแล้วเรียบร้อย')});

/* ---------- calendar nav ---------- */
$('calendarGrid').addEventListener('click',e=>{
  const b=e.target.closest('[data-date]');if(!b)return;
  selectedDate=b.dataset.date;renderCalendar();
  $('dayPanel').scrollIntoView({behavior:'smooth',block:'start'});
});
$('prevMonth').addEventListener('click',()=>{viewDate=new Date(viewDate.getFullYear(),viewDate.getMonth()-1,1);selectedDate='';renderCalendar()});
$('nextMonth').addEventListener('click',()=>{viewDate=new Date(viewDate.getFullYear(),viewDate.getMonth()+1,1);selectedDate='';renderCalendar()});
$('todayBtn').addEventListener('click',()=>{viewDate=new Date();selectedDate=today();renderCalendar()});

/* ---------- print / CSV ---------- */
function printTasks(){
  const from=$('printFrom').value,to=$('printTo').value,st=$('printStatus').value,cat=$('printCategory').value;
  return tasks.filter(t=>{
    if(from||to){if(!t.date)return false;if(from&&t.date<from)return false;if(to&&t.date>to)return false}
    if(st==='pending'&&t.completed)return false;
    if(st==='done'&&!t.completed)return false;
    if(cat!=='all'&&catOf(t)!==cat)return false;
    return true;
  }).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||byTime(a,b));
}
function updatePrintCount(){if($('printCount'))$('printCount').textContent=`จะพิมพ์ ${printTasks().length} รายการ`}
['printFrom','printTo','printStatus','printCategory'].forEach(id=>$(id).addEventListener('input',updatePrintCount));
$('printBtn').addEventListener('click',()=>{
  const list=printTasks();if(!list.length)return notify('ไม่มีรายการให้พิมพ์');
  const from=$('printFrom').value,to=$('printTo').value;
  const range=from||to?`ช่วงวันที่ ${from?thShort(from):'เริ่มต้น'} – ${to?thShort(to):'ล่าสุด'}`:'ทุกวัน';
  const rows=list.map((t,i)=>`<tr class="${catClass(catOf(t))}"><td class="c">${i+1}</td><td>${t.date?thNumeric(t.date):'-'}</td><td class="c">${esc(t.time||'-')}</td><td>${esc(catOf(t))}</td><td>${esc(t.title)}</td><td class="pre">${esc(t.description||'')}</td><td class="c"><span class="box ${t.completed?'done':''}"></span></td></tr>`).join('');
  $('printArea').innerHTML=`<h1>รายการงาน / กำหนดการ</h1><p class="psub">${esc(range)} · ทั้งหมด ${list.length} รายการ · พิมพ์เมื่อ ${thShort(today())} ${nowTime()} น.</p><table><thead><tr><th style="width:7%">ที่</th><th style="width:15%">วันที่</th><th style="width:9%">เวลา</th><th style="width:12%">หมวดหมู่</th><th style="width:22%">งาน</th><th>รายละเอียด</th><th style="width:8%">เสร็จ</th></tr></thead><tbody>${rows}</tbody></table>`;
  setTimeout(()=>window.print(),50);
});
$('csvBtn').addEventListener('click',()=>{
  const list=printTasks();if(!list.length)return notify('ไม่มีรายการให้ส่งออก');
  const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
  const lines=[['ที่','วันที่','เวลา','หมวดหมู่','งาน','รายละเอียด','สถานะ'].map(q).join(',')];
  list.forEach((t,i)=>lines.push([i+1,t.date?thNumeric(t.date):'',t.time||'',catOf(t),t.title,t.description||'',t.completed?'เสร็จแล้ว':'ค้างอยู่'].map(q).join(',')));
  const blob=new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`todo-table-${today()}.csv`;a.click();URL.revokeObjectURL(url);notify('ส่งออกตารางแล้ว');
});

/* ---------- JSON backup ---------- */
$('exportBtn').addEventListener('click',()=>{
  const blob=new Blob([JSON.stringify({app:'todo-pwa',version:3,exportedAt:new Date().toISOString(),tasks},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=`todo-backup-${today()}.json`;a.click();URL.revokeObjectURL(url);notify('ส่งออกข้อมูลแล้ว');
});
$('importBtn').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  try{
    const p=JSON.parse(await f.text()),incoming=Array.isArray(p)?p:p.tasks;
    if(!Array.isArray(incoming))throw Error('รูปแบบไฟล์ไม่ถูกต้อง');
    const valid=incoming.filter(t=>t&&typeof t.title==='string'&&t.title.trim()).map(t=>{
      const {priority,...rest}=t;
      return {...rest,id:typeof t.id==='string'?t.id:`${Date.now()}-${Math.random()}`,title:t.title.trim().slice(0,120),description:typeof t.description==='string'?t.description.slice(0,1000):'',category:CATS.includes(t.category)?t.category:'อื่น ๆ',date:typeof t.date==='string'?t.date:'',time:typeof t.time==='string'?t.time:'',completed:!!t.completed,createdAt:Number(t.createdAt)||Date.now(),updatedAt:Number(t.updatedAt)||Date.now()};
    });
    if(!confirm(`นำเข้า ${valid.length} รายการ? รายการที่มี ID ซ้ำจะถูกเขียนทับ`))return;
    await tx('readwrite',s=>valid.forEach(t=>s.put(t)));await load();notify(`นำเข้า ${valid.length} รายการแล้ว`);
  }catch(err){alert('นำเข้าไม่สำเร็จ: '+err.message)}finally{e.target.value=''}
});


/* ---------- local reminder notifications ---------- */
const NOTIFY_KEY='todo-pwa-notified-v1';
function notifiedSet(){try{return new Set(JSON.parse(localStorage.getItem(NOTIFY_KEY)||'[]'))}catch{return new Set()}}
function saveNotified(s){try{localStorage.setItem(NOTIFY_KEY,JSON.stringify([...s].slice(-300)))}catch{}}
async function updateNotifyButton(){
  const b=$('notifyBtn');if(!b)return;
  if(!('Notification'in window)){b.textContent='🔔 อุปกรณ์ไม่รองรับ';b.disabled=true;return}
  b.textContent=Notification.permission==='granted'?'🔔 เปิดแจ้งเตือนแล้ว':Notification.permission==='denied'?'🔕 ถูกปิดในเบราว์เซอร์':'🔔 เปิดการแจ้งเตือน';
}
async function enableNotifications(){
  if(!('Notification'in window)){notify('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือน');return}
  const permission=await Notification.requestPermission();
  await updateNotifyButton();
  if(permission==='granted')notify('เปิดแจ้งเตือนแล้ว · ต้องเปิดแอปค้างไว้เพื่อเช็กเวลานัดหมาย');
  else notify('ยังไม่ได้รับอนุญาตให้แจ้งเตือน');
}
$('notifyBtn').addEventListener('click',enableNotifications);
async function checkReminders(){
  if(!('Notification'in window)||Notification.permission!=='granted')return;
  const now=Date.now(),seen=notifiedSet();
  for(const t of tasks){
    if(!t.date||!t.time||t.completed)continue;
    const due=new Date(`${t.date}T${t.time}:00`).getTime(),key=`${t.id}:${t.date}:${t.time}`;
    if(!Number.isFinite(due)||due<now-60000||due-now>5*60000||seen.has(key))continue;
    const options={body:`ถึงเวลานัดหมาย ${t.time} น.`,icon:'./icons/icon-192.png',badge:'./icons/icon-192.png',tag:key,data:{url:`${location.pathname}#calendar`,date:t.date}};
    try{
      const reg=await navigator.serviceWorker?.ready;
      if(reg?.showNotification)await reg.showNotification(t.title,options);
      else new Notification(t.title,options);
      seen.add(key);
    }catch(e){console.warn('Notification failed',e)}
  }
  saveNotified(seen);
}
updateNotifyButton();
setInterval(checkReminders,30000);

/* ---------- install status / persistent storage ---------- */
const isStandalone=()=>matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true;
async function refreshStatus(){
  $('stMode').textContent=isStandalone()?'ติดตั้งเป็นแอปแล้ว (สแตนด์อโลน)':'เปิดผ่านเบราว์เซอร์';
  $('stOffline').textContent=('serviceWorker'in navigator&&navigator.serviceWorker.controller)?'พร้อมใช้งาน':(location.protocol==='https:'||location.hostname==='localhost'?'กำลังเตรียม (รีโหลดอีกครั้ง)':'ไม่พร้อม (ต้องเปิดผ่าน https)');
  let persisted=null;
  try{if(navigator.storage?.persisted)persisted=await navigator.storage.persisted()}catch{}
  $('stPersist').textContent=persisted===null?'ไม่รองรับ':persisted?'เปิดอยู่ ✓':'ยังไม่เปิด';
  $('persistBtn').classList.toggle('hidden',persisted!==false);
  try{if(navigator.storage?.estimate){const e=await navigator.storage.estimate();$('stUsage').textContent=`${(e.usage/1024).toFixed(1)} KB`}else $('stUsage').textContent='—'}catch{$('stUsage').textContent='—'}
  $('installBtn2').classList.toggle('hidden',!deferred||isStandalone());
}
async function requestPersist(){try{if(navigator.storage?.persist){const ok=await navigator.storage.persist();notify(ok?'เปิดการเก็บข้อมูลถาวรแล้ว':'เบราว์เซอร์ยังไม่อนุญาต — ลองหลังติดตั้งแอปและใช้งานสักพัก')}}catch{}refreshStatus()}
$('persistBtn').addEventListener('click',requestPersist);
$('installBtn2').addEventListener('click',()=>install().then(refreshStatus));

/* ---------- install / start ---------- */
let deferred=null;
function showInstall(){refreshStatus();if(deferred){$('installBtn').classList.remove('hidden');$('mobileInstall').classList.remove('hidden')}}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;showInstall()});
async function install(){if(!deferred)return;deferred.prompt();await deferred.userChoice;deferred=null;$('installBtn').classList.add('hidden');$('mobileInstall').classList.add('hidden')}
$('installBtn').addEventListener('click',install);$('mobileInstall').addEventListener('click',install);
window.addEventListener('appinstalled',()=>{notify('ติดตั้งแอปเรียบร้อยแล้ว');requestPersist()});
async function start(){
  clock();setInterval(clock,1000);setInterval(()=>checkDayRollover().catch(e=>console.error(e)),30000);
  try{db=await openDB();await load();await removeExpiredCompleted();showTodayPopup();checkReminders()}catch(e){console.error(e);notify('ไม่สามารถเปิดฐานข้อมูลในเครื่องได้')}
  if('serviceWorker'in navigator&&location.protocol.startsWith('http'))try{await navigator.serviceWorker.register('./sw.js');navigator.serviceWorker.addEventListener('controllerchange',refreshStatus)}catch(e){console.error(e)}
  try{if(navigator.storage?.persist)await navigator.storage.persist()}catch{}
  refreshStatus();
}
start();
})();
