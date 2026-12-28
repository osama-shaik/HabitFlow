import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

(() => {
"use strict";
const $ = id => document.getElementById(id);
const todayISO = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
const parseDate = s => { const [y,m,d]=s.split("-").map(Number); return new Date(y,m-1,d,12); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const addDays = (s,n) => { const d=parseDate(s); d.setDate(d.getDate()+n); return iso(d); };
const fmt = s => parseDate(s).toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short",year:"numeric"});
const monthFmt = d => d.toLocaleDateString(undefined,{month:"long",year:"numeric"});
const daysBetween = (a,b) => Math.max(0,Math.floor((parseDate(b)-parseDate(a))/86400000)+1);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : "id-"+Date.now()+"-"+Math.random().toString(16).slice(2));
const STORAGE_KEY="habitflow-v1";
let state = loadState(), selectedDate=todayISO(), activeView="tracking", editing=null, activeChallenge=null, challengeDate=todayISO(), deferredInstall=null, reminderTimers={};
function fresh(){return {version:1,theme:"light",globalNotifications:true,habits:[],challenges:[],archivedHabits:[],archivedChallengeHabits:[],checks:{},challengeChecks:{},createdAt:new Date().toISOString()};}
function loadState(){try{const v=JSON.parse(localStorage.getItem(STORAGE_KEY));return v&&v.version===1?{...fresh(),...v}:fresh()}catch{return fresh()}}
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); if(Capacitor.isNativePlatform()) syncNativeReminders().catch(err=>console.warn("Reminder sync failed",err));}
function toast(msg){const el=$("toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove("show"),2400)}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function dateKey(hid,date){return `${hid}|${date}`}
function isDone(id,date,challenge=false){return !!(challenge?state.challengeChecks:state.checks)[dateKey(id,date)]}
function setDone(id,date,value,challenge=false){const obj=challenge?state.challengeChecks:state.checks;const key=dateKey(id,date);if(value)obj[key]=true;else delete obj[key];save();render();}
function activeOn(item,date){return date>=item.startDate && (!item.endDate||date<=item.endDate);}
function eligibleDates(item,until=todayISO()){const end=item.endDate&&item.endDate<until?item.endDate:until;if(end<item.startDate)return [];const out=[];for(let d=item.startDate;d<=end;d=addDays(d,1))out.push(d);return out;}
function habitStats(item,challenge=false,periodStart=null,periodEnd=todayISO()){
 const effectiveEnd=item.archivedAt&&item.archivedAt<periodEnd?item.archivedAt:periodEnd;const dates=eligibleDates(item,effectiveEnd).filter(d=>!periodStart||d>=periodStart);
 const completed=dates.filter(d=>isDone(item.id,d,challenge)).length, missed=dates.length-completed;
 let streak=0, cursor=effectiveEnd;
 while(cursor>=item.startDate&&(!item.endDate||cursor<=item.endDate)&&isDone(item.id,cursor,challenge)){streak++;cursor=addDays(cursor,-1);}
 let best=0,run=0;for(const d of dates){if(isDone(item.id,d,challenge)){run++;best=Math.max(best,run)}else run=0;}
 return {tracked:dates.length,completed,missed,pct:dates.length?Math.round(completed/dates.length*100):0,streak,best};
}
function productivity(items,date,challenge=false){const eligible=items.filter(h=>activeOn(h,date));const done=eligible.filter(h=>isDone(h.id,date,challenge)).length;return {done,total:eligible.length,pct:eligible.length?Math.round(done/eligible.length*100):0};}
function overall(items,challenge=false,start=null,end=todayISO()){
 let total=0,done=0;items.forEach(h=>{eligibleDates(h,h.archivedAt&&h.archivedAt<end?h.archivedAt:end).filter(d=>!start||d>=start).forEach(d=>{total++;if(isDone(h.id,d,challenge))done++;});});
 return {done,total,missed:total-done,pct:total?Math.round(done/total*100):0};
}
function applyTheme(){document.documentElement.dataset.theme=state.theme;$("themeToggle").textContent=state.theme==="dark"?"☀":"☾";document.querySelector('meta[name="theme-color"]').content=state.theme==="dark"?"#101827":"#f5f7fb";}
function switchView(view){activeView=view;document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.view===view));document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${view}`));render();}
function render(){applyTheme();$("dateLabel").textContent=fmt(todayISO());$("todayLabel").textContent=new Date().toLocaleDateString(undefined,{weekday:"long"}).toUpperCase();$("greeting").textContent=new Date().getHours()<12?"Make today count.":new Date().getHours()<18?"Keep your momentum.":"A little progress matters.";
const p=productivity(state.habits,todayISO());$("todayPct").textContent=p.pct+"%";$("todayRing").style.setProperty("--progress",p.pct+"%");
renderTracking();renderChallenges();}
function renderTracking(){
 const p=productivity(state.habits,selectedDate);$("trackingSummary").innerHTML=statCard(p.done,"Completed","✓")+statCard(p.total-p.done,"Remaining","○")+statCard(p.pct+"%","Completion","↗");
 $("selectedDateTitle").textContent=selectedDate===todayISO()?"Today":fmt(selectedDate);$("selectedDateSub").textContent=selectedDate===todayISO()?"Your daily check-in":"Previous day • tap to update";
 $("dateScroller").innerHTML=Array.from({length:31},(_,i)=>{const d=addDays(todayISO(),-i),dt=parseDate(d);return `<button class="date-chip ${d===selectedDate?"selected":""}" data-date="${d}"><span>${i===0?"Today":dt.toLocaleDateString(undefined,{weekday:"short"})}</span><strong>${dt.getDate()}</strong></button>`}).join("");
 $("habitCount").textContent=`${state.habits.length} habit${state.habits.length===1?"":"s"}`;
 $("habitList").innerHTML=state.habits.map(h=>`<div class="habit-row"><button class="check-btn ${isDone(h.id,selectedDate)?"done":""}" data-check="${h.id}" aria-label="Toggle ${esc(h.name)}">${isDone(h.id,selectedDate)?"✓":""}</button><div class="habit-main"><div class="habit-name">${esc(h.name)}</div><div class="habit-meta">${habitStats(h).completed} completed · ${habitStats(h).missed} missed · ${habitStats(h).pct}% · ${habitStats(h).streak}-day streak</div><div class="habit-meta">${h.reminderEnabled?`◷ ${esc(h.reminderTime||"Reminder on")}`:"No reminder"}</div></div><div class="row-actions"><button class="mini-btn" data-edit-habit="${h.id}" title="Edit">✎</button><button class="mini-btn" data-delete-habit="${h.id}" title="Delete">⋯</button></div></div>`).join("");
 $("emptyHabits").classList.toggle("show",state.habits.length===0);$("todayGraphValue").textContent=`${p.done} / ${p.total}`;renderBars($("trackingGraph"),state.habits,todayISO(),false);
 const archived=state.archivedHabits||[];$("archivedHabitSection").hidden=!archived.length;$("archivedHabitList").innerHTML=archived.map(h=>{const a=habitStats(h);return `<div class="habit-stat-card"><div class="habit-main"><div class="habit-name">${esc(h.name)}</div><div class="stat-mini"><span>${a.completed} completed</span><span>${a.missed} missed</span><span>${a.streak}-day streak</span></div></div><div class="stat-pct">${a.pct}%</div></div>`}).join("");
}
function statCard(value,label,icon){return `<div class="stat-card"><span class="stat-icon">${icon}</span><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div>`}
function renderBars(container,items,end,challenge){const vals=[];for(let i=6;i>=0;i--){const d=addDays(end,-i);vals.push({d,...productivity(items,d,challenge)});}container.innerHTML=vals.map(v=>`<div class="bar-item"><span class="bar-value">${v.done}/${v.total}</span><div class="bar-track" title="${v.done} of ${v.total} activities completed"><div class="bar-fill" style="height:${v.pct}%"></div></div><span class="bar-label">${parseDate(v.d).toLocaleDateString(undefined,{weekday:"short"}).slice(0,2)}</span></div>`).join("");}
function challengeProgress(c){const stats=overall(c.habits,true,c.startDate, c.endDate<todayISO()?c.endDate:todayISO());const totalPossible=c.habits.reduce((n,h)=>n+eligibleDates(h,c.endDate<todayISO()?c.endDate:todayISO()).length,0);return { ...stats, daysLeft:Math.max(0,daysBetween(todayISO(),c.endDate)-1),duration:daysBetween(c.startDate,c.endDate),totalPossible};}
function renderChallenges(){
 $("challengeList").innerHTML=state.challenges.map(c=>{const s=challengeProgress(c),done=c.endDate<todayISO();return `<article class="challenge-card" data-open-challenge="${c.id}"><div class="challenge-card-top"><div><h3>${esc(c.name)}</h3><p>${fmt(c.startDate)} – ${fmt(c.endDate)}</p></div><span class="challenge-badge">${done?"COMPLETED": "IN PROGRESS"}</span></div><div class="progress-track"><div class="progress-fill" style="width:${s.pct}%"></div></div><div class="challenge-foot"><span>${s.done} check-ins · ${c.habits.length} habits</span><strong>${s.pct}% · ${done?"Finished":s.daysLeft+" days left"}</strong></div></article>`}).join("");
 $("emptyChallenges").classList.toggle("show",state.challenges.length===0);
 const archived=state.archivedChallengeHabits||[];$("archivedChallengeSection").hidden=!archived.length;$("archivedChallengeList").innerHTML=archived.map(h=>{const a=habitStats(h,true);return `<div class="habit-stat-card"><div class="habit-main"><div class="habit-name">${esc(h.name)}</div><div class="stat-mini"><span>${esc(h.challengeName||"Completed challenge")}</span><span>${a.completed} completed</span><span>${a.missed} missed</span><span>${a.streak}-day streak</span></div></div><div class="stat-pct">${a.pct}%</div></div>`}).join("");
}
function openModal(id){$(id).hidden=false;document.body.style.overflow="hidden";}
function closeModal(id){$(id).hidden=true;document.body.style.overflow="";}
function openEditor(type,item=null,challenge=null){
 editing={type,id:item?.id||null,challengeId:challenge?.id||null};
 $("editorEyebrow").textContent=item?"EDIT":"CREATE";$("editorTitle").textContent=type==="habit"?(item?"Edit habit":"Add habit"):(item?"Edit challenge":"New challenge");
 $("nameLabel").firstChild.textContent=type==="habit"?"Habit name":"Challenge name";
 $("itemName").value=item?.name||"";$("challengeFields").hidden=type!=="challenge";$("habitFields").hidden=type!=="habit";
 $("challengeDescription").value=item?.description||"";
 $("challengeStart").value=item?.startDate||todayISO();$("challengeEnd").value=item?.endDate||addDays(todayISO(),29);
 $("challengeHabits").value=item?.habits?.map(h=>h.reminderEnabled?`${h.name} @ ${h.reminderTime}`:h.name).join("\n")||"";
 $("reminderTime").value=item?.reminderTime||"20:00";$("snoozeInterval").value=String(item?.snooze||10);$("reminderEnabled").checked=item?.reminderEnabled??false;$("vibrationEnabled").checked=item?.vibrationEnabled??true;
 openModal("editorModal");
}
$("editorForm").addEventListener("submit",e=>{e.preventDefault();const name=$("itemName").value.trim();if(!name)return;
 if(editing.type==="habit"){
  if(editing.id){const h=state.habits.find(x=>x.id===editing.id);Object.assign(h,{name,reminderTime:$("reminderTime").value,snooze:Number($("snoozeInterval").value),reminderEnabled:$("reminderEnabled").checked,vibrationEnabled:$("vibrationEnabled").checked});}
  else state.habits.push({id:uid(),name,startDate:todayISO(),reminderTime:$("reminderTime").value,snooze:Number($("snoozeInterval").value),reminderEnabled:$("reminderEnabled").checked,vibrationEnabled:$("vibrationEnabled").checked});
 }else{
  const start=$("challengeStart").value,end=$("challengeEnd").value;if(!start||!end||end<start){toast("Please choose a valid challenge period.");return;}
  const names=$("challengeHabits").value.split("\n").map(x=>x.trim()).filter(Boolean).map(line=>{const m=line.match(/^(.*?)\s*@\s*((?:[01]\d|2[0-3]):[0-5]\d)$/);return m?{name:m[1].trim(),reminderTime:m[2].padStart(5,"0"),reminderEnabled:true}:{name:line,reminderEnabled:false};});
  if(editing.id){const c=state.challenges.find(x=>x.id===editing.id);c.name=name;c.description=$("challengeDescription").value;c.startDate=start;c.endDate=end;const old=c.habits;c.habits=names.map(n=>{const prior=old.find(h=>h.name===n.name);return prior?{...prior,reminderEnabled:n.reminderEnabled||prior.reminderEnabled,reminderTime:n.reminderEnabled?n.reminderTime:prior.reminderTime}:{id:uid(),name:n.name,startDate:start,reminderEnabled:n.reminderEnabled,reminderTime:n.reminderTime||"20:00",snooze:10,vibrationEnabled:true};});}
  else state.challenges.push({id:uid(),name,description:$("challengeDescription").value,startDate:start,endDate:end,habits:names.map(n=>({id:uid(),name:n.name,startDate:start,reminderEnabled:n.reminderEnabled,reminderTime:n.reminderTime||"20:00",snooze:10,vibrationEnabled:true}))});
 }
 save();closeModal("editorModal");render();toast(editing.type==="habit"?"Habit saved":"Challenge saved");
});
function confirmToggle(id,date,challenge=false){if(date<todayISO()&&!confirm("Do you want to change this previous day's status?"))return;setDone(id,date,!isDone(id,date,challenge),challenge);}
$("habitList").addEventListener("click",e=>{const check=e.target.closest("[data-check]"),edit=e.target.closest("[data-edit-habit]"),del=e.target.closest("[data-delete-habit]");if(check){confirmToggle(check.dataset.check,selectedDate);return;}if(edit){openEditor("habit",state.habits.find(h=>h.id===edit.dataset.editHabit));return;}if(del){const h=state.habits.find(x=>x.id===del.dataset.deleteHabit);if(!h||!confirm(`Delete "${h.name}"? Its history will be kept in statistics.`))return;const idx=state.habits.indexOf(h);state.habits.splice(idx,1);h.archivedAt=todayISO();state.archivedHabits=state.archivedHabits||[];state.archivedHabits.push(h);save();render();toast("Habit archived. Its history remains in statistics.");const token=uid();window._undo={token,run:()=>{state.archivedHabits=state.archivedHabits.filter(x=>x.id!==h.id);delete h.archivedAt;state.habits.splice(Math.min(idx,state.habits.length),0,h);save();render();toast("Habit restored.");}};const msg=document.createElement("div");msg.className="reminder-toast";msg.innerHTML=`<strong>Habit deleted</strong><p>${esc(h.name)} was removed.</p><div class="reminder-actions"><button class="snooze" id="undoDelete">Undo</button></div>`;document.body.append(msg);$("undoDelete").onclick=()=>{if(window._undo?.token===token){window._undo.run();msg.remove();}};setTimeout(()=>{if(msg.isConnected)msg.remove();if(window._undo?.token===token)window._undo=null;},20000);}});
$("challengeList").addEventListener("click",e=>{const card=e.target.closest("[data-open-challenge]");if(card)openChallenge(card.dataset.openChallenge);});
function openChallenge(id){activeChallenge=state.challenges.find(c=>c.id===id);if(!activeChallenge)return;challengeDate=todayISO();renderChallengeDetail();openModal("challengeModal");}
function renderChallengeDetail(){
 const c=activeChallenge;if(!c)return;const s=challengeProgress(c);$("challengeModalTitle").textContent=c.name;
 const p=productivity(c.habits,challengeDate,true);
 $("challengeDetail").innerHTML=`<div class="challenge-detail-head">${statCard(s.pct+"%","Progress","↗")}${statCard(s.daysLeft,"Days left","◷")}${statCard(s.done,"Completed","✓")}</div><p class="muted small">${esc(c.description||"Keep showing up. Every completed habit moves you forward.")}</p><div class="progress-track"><div class="progress-fill" style="width:${s.pct}%"></div></div><div class="challenge-date-controls"><button id="challengePrev">‹</button><strong>${fmt(challengeDate)}</strong><button id="challengeNext">›</button></div><div class="card"><div class="card-head"><h3>Challenge habits</h3><span class="count-pill">${p.done}/${p.total} today</span></div>${c.habits.map(h=>`<div class="challenge-habit-row"><button class="check-btn ${isDone(h.id,challengeDate,true)?"done":""}" data-challenge-check="${h.id}">${isDone(h.id,challengeDate,true)?"✓":""}</button><div class="habit-main"><div class="habit-name">${esc(h.name)}</div><div class="habit-meta">${habitStats(h,true).completed} completed · ${habitStats(h,true).missed} missed · ${habitStats(h,true).pct}% · ${habitStats(h,true).streak}-day streak</div></div><button class="mini-btn" data-edit-challenge-habit="${h.id}" title="Edit habit">✎</button></div>`).join("")||'<p class="muted small">No habits yet. Edit this challenge to add routines.</p>'}</div><div class="stats-block" style="margin-top:17px"><h3>Challenge productivity · last 7 days</h3><div class="card"><div id="challengeGraph" class="bar-chart"></div></div></div><div class="detail-actions"><button class="secondary-btn" id="editChallenge">Edit challenge</button><button class="danger-btn" id="deleteChallenge">Delete challenge</button></div>`;
 renderBars($("challengeGraph"),c.habits,todayISO(),true);
 $("challengePrev").onclick=()=>{challengeDate=addDays(challengeDate,-1);renderChallengeDetail();};
 $("challengeNext").onclick=()=>{const next=addDays(challengeDate,1);if(next<=todayISO()){challengeDate=next;renderChallengeDetail();}};
 $("challengeDetail").querySelectorAll("[data-challenge-check]").forEach(b=>b.onclick=()=>{confirmToggle(b.dataset.challengeCheck,challengeDate,true);renderChallengeDetail();});
 $("challengeDetail").querySelectorAll("[data-edit-challenge-habit]").forEach(b=>b.onclick=()=>{const h=c.habits.find(x=>x.id===b.dataset.editChallengeHabit);const newName=prompt("Routine name",h.name);if(newName===null)return;const time=prompt("Daily reminder time (HH:MM), or leave blank to disable",h.reminderEnabled?h.reminderTime:"");if(time===null)return;if(time.trim()&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time.trim())){alert("Enter time in 24-hour format, e.g. 07:30.");return;}const snooze=prompt("Snooze minutes (5, 10, 15, 30, 60)",String(h.snooze||10));if(snooze===null)return;if(![5,10,15,30,60].includes(Number(snooze))){alert("Choose 5, 10, 15, 30, or 60 minutes.");return;}const vib=prompt("Vibration? Enter yes or no",h.vibrationEnabled===false?"no":"yes");if(vib===null)return;h.name=newName.trim()||h.name;h.reminderEnabled=!!time.trim();if(time.trim())h.reminderTime=time.trim();h.snooze=Number(snooze);h.vibrationEnabled=vib.trim().toLowerCase()!=="no";save();renderChallengeDetail();render();});
 $("editChallenge").onclick=()=>{closeModal("challengeModal");openEditor("challenge",c);};
 $("deleteChallenge").onclick=()=>{if(confirm(`Archive the challenge "${c.name}"? Its check-in history will remain in the Challenges section.`)){state.archivedChallengeHabits=state.archivedChallengeHabits||[];c.habits.forEach(h=>state.archivedChallengeHabits.push({...h,challengeName:c.name,archivedAt:todayISO()}));state.challenges=state.challenges.filter(x=>x.id!==c.id);save();closeModal("challengeModal");render();toast("Challenge deleted.");}};
}
function exportData(){const blob=new Blob([JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=`habitflow-backup-${todayISO()}.json`;a.click();URL.revokeObjectURL(url);toast("Backup exported.");}
function importData(file){const r=new FileReader();r.onload=()=>{try{const data=JSON.parse(r.result);if(data.version!==1||!Array.isArray(data.habits)||!Array.isArray(data.challenges))throw new Error();if(!confirm("Importing will replace all current HabitFlow data on this device. Continue?"))return;state={...fresh(),...data};save();render();toast("Backup imported successfully.");}catch{toast("That file is not a valid HabitFlow backup.");}};r.readAsText(file);}
// Native Android reminders are scheduled on-device; no server or internet is required.
let nativeSyncBusy=false;
function hashId(value){let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0)%1900000000+1000;}
async function syncNativeReminders(){
 if(!Capacitor.isNativePlatform()||nativeSyncBusy)return;nativeSyncBusy=true;
 try{
  const permission=await LocalNotifications.checkPermissions();if(permission.display!=="granted")return;
  await LocalNotifications.createChannel({id:"habit-reminders-vibrate",name:"Habit reminders",description:"Scheduled habit reminders",importance:4,vibration:true});
  await LocalNotifications.createChannel({id:"habit-reminders-quiet",name:"Quiet habit reminders",description:"Habit reminders without vibration",importance:4,vibration:false});
  await LocalNotifications.cancelAll();if(!state.globalNotifications)return;
  const items=[...state.habits.map(h=>({...h,_challenge:false})),...state.challenges.flatMap(c=>c.habits.map(h=>({...h,_challenge:true,_challengeEnd:c.endDate})))].filter(h=>h.reminderEnabled&&h.reminderTime&&(!h._challengeEnd||h._challengeEnd>=todayISO()));
  const notifications=[];const now=new Date();
  for(const h of items){const [hour,minute]=h.reminderTime.split(":").map(Number);if(!Number.isInteger(hour)||!Number.isInteger(minute))continue;
   for(let day=0;day<21;day++){const at=new Date(now.getFullYear(),now.getMonth(),now.getDate()+day,hour,minute,0,0);if(at<=now)continue;if(h._challengeEnd&&iso(at)>h._challengeEnd)continue;
    if(iso(at)<(h.startDate||"0000-00-00")||isDone(h.id,iso(at),!!h._challenge))continue;const key=`${h.id}|${iso(at)}|${h.reminderTime}`;notifications.push({id:hashId(key),title:"HabitFlow reminder",body:`Time to complete: ${h.name}`,schedule:{at,allowWhileIdle:true},channelId:h.vibrationEnabled===false?"habit-reminders-quiet":"habit-reminders-vibrate",actionTypeId:"HABIT_ACTIONS",extra:{habitId:h.id,challenge:!!h._challenge,snooze:Number(h.snooze)||10}});localStorage.setItem("hf-notif-"+hashId(key),JSON.stringify({habitId:h.id,challenge:!!h._challenge,snooze:Number(h.snooze)||10}));
   }
  }
  // Android supports a large queue; send batches to avoid oversized bridge payloads.
  for(let i=0;i<notifications.length;i+=100)await LocalNotifications.schedule({notifications:notifications.slice(i,i+100)});
 }catch(err){console.warn("Could not refresh local reminders",err);}finally{nativeSyncBusy=false;}
}
async function scheduleSnooze(h){const at=new Date(Date.now()+(Number(h.snooze)||10)*60000);await LocalNotifications.schedule({notifications:[{id:hashId(`snooze|${h.id}|${Date.now()}`),title:"HabitFlow · Snoozed reminder",body:`Time to complete: ${h.name}`,schedule:{at,allowWhileIdle:true},channelId:h.vibrationEnabled===false?"habit-reminders-quiet":"habit-reminders-vibrate",actionTypeId:"HABIT_ACTIONS",extra:{habitId:h.id,challenge:!!h._challenge,snooze:Number(h.snooze)||10}}]});}
if(Capacitor.isNativePlatform()){LocalNotifications.addListener("localNotificationActionPerformed",async event=>{const n=event.notification||{},x=n.extra||n.data||JSON.parse(localStorage.getItem("hf-notif-"+n.id)||"{}"),h=[...state.habits,...state.challenges.flatMap(c=>c.habits)].find(v=>v.id===x.habitId);if(!h)return;if(event.actionId==="done"){const date=todayISO(),obj=x.challenge?state.challengeChecks:state.checks;obj[dateKey(h.id,date)]=true;save();render();toast(`${h.name} marked complete.`);}else if(event.actionId==="snooze"){try{await scheduleSnooze({...h,_challenge:!!x.challenge,snooze:x.snooze});toast(`Reminder snoozed for ${x.snooze||10} minutes.`);}catch{toast("Could not snooze this reminder.");}}else{switchView(x.challenge?"challenges":"tracking");}});window.addEventListener("focus",()=>syncNativeReminders());document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncNativeReminders();});}
function checkReminders(){
 if(Capacitor.isNativePlatform())return;
 if(!state.globalNotifications||!("Notification"in window)||Notification.permission!=="granted")return;
 const now=new Date(),time=`${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`,date=todayISO();
 [...state.habits,...state.challenges.flatMap(c=>c.habits)].forEach(h=>{if(!h.reminderEnabled||h.reminderTime!==time||isDone(h.id,date,state.challenges.some(c=>c.habits.some(x=>x.id===h.id))))return;const key=h.id+"|"+date+"|"+time;if(localStorage.getItem("hf-fired-"+key))return;localStorage.setItem("hf-fired-"+key,"1");showReminder(h);});
}
function showReminder(h){if(h.vibrationEnabled&&navigator.vibrate)navigator.vibrate([150,80,150]);if("Notification"in window&&Notification.permission==="granted"){const n=new Notification("HabitFlow reminder",{body:`Time to complete: ${h.name}`,icon:"assets/icon-192.png",tag:"habit-"+h.id});n.onclick=()=>{window.focus();n.close();switchView(state.challenges.some(c=>c.habits.some(x=>x.id===h.id))?"challenges":"tracking");};}
 const el=document.createElement("div");el.className="reminder-toast";el.innerHTML=`<strong>Time for ${esc(h.name)}</strong><p>Have you completed this habit?</p><div class="reminder-actions"><button class="snooze" data-snooze>Remind in ${h.snooze||10} min</button><button data-dismiss>Dismiss</button></div>`;document.body.append(el);
 el.querySelector("[data-dismiss]").onclick=()=>el.remove();el.querySelector("[data-snooze]").onclick=()=>{el.remove();clearTimeout(reminderTimers[h.id]);reminderTimers[h.id]=setTimeout(()=>showReminder(h),(h.snooze||10)*60000);toast(`Reminder snoozed for ${h.snooze||10} minutes.`);};
}
$("dateScroller").addEventListener("click",e=>{const b=e.target.closest("[data-date]");if(!b)return;selectedDate=b.dataset.date;renderTracking();});
$("addHabitBtn").onclick=$("emptyAddHabit").onclick=()=>openEditor("habit");$("addChallengeBtn").onclick=$("emptyAddChallenge").onclick=()=>openEditor("challenge");
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>switchView(b.dataset.view));
document.querySelectorAll("[data-close]").forEach(b=>b.onclick=()=>closeModal(b.dataset.close));
document.querySelectorAll(".modal-backdrop").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)closeModal(m.id)}));
$("themeToggle").onclick=()=>{state.theme=state.theme==="dark"?"light":"dark";save();applyTheme();};$("settingsBtn").onclick=()=>openModal("settingsModal");
$("lightMode").onclick=()=>{state.theme="light";save();applyTheme()};$("darkMode").onclick=()=>{state.theme="dark";save();applyTheme()};
$("globalNotifications").checked=state.globalNotifications;$("globalNotifications").onchange=e=>{state.globalNotifications=e.target.checked;save();};
$("enableNotifications").onclick=async()=>{try{if(Capacitor.isNativePlatform()){const p=await LocalNotifications.requestPermissions();if(p.display!=="granted"){toast("Allow notifications in Android settings to receive reminders.");return;}await LocalNotifications.createChannel({id:"habit-reminders-vibrate",name:"Habit reminders",description:"Scheduled habit reminders",importance:4,vibration:true});await LocalNotifications.createChannel({id:"habit-reminders-quiet",name:"Quiet habit reminders",description:"Habit reminders without vibration",importance:4,vibration:false});await LocalNotifications.registerActionTypes({types:[{id:"HABIT_ACTIONS",actions:[{id:"done",title:"Done",foreground:true},{id:"snooze",title:"Snooze",foreground:true}]}]});state.globalNotifications=true;save();await syncNativeReminders();toast("Device reminders enabled and scheduled.");}else{if(!("Notification"in window)){toast("This browser does not support notifications.");return;}const p=await Notification.requestPermission();toast(p==="granted"?"Browser notifications enabled while supported.":"Notification permission was not granted.");}}catch(err){console.error(err);toast("Could not enable reminders. Check Android notification and alarm permissions.");}};
$("exportData").onclick=exportData;$("importData").onclick=()=>$("importFile").click();$("importFile").onchange=e=>{if(e.target.files[0])importData(e.target.files[0]);e.target.value="";};
$("resetData").onclick=()=>{if(confirm("Permanently delete all HabitFlow data on this device? Export a backup first if needed.")){localStorage.removeItem(STORAGE_KEY);state=fresh();save();render();closeModal("settingsModal");toast("All app data was reset.");}};
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("installBanner").hidden=false;});
$("installBtn").onclick=async()=>{if(!deferredInstall){toast("Use your browser menu and choose 'Add to Home Screen' or 'Install app'.");return;}deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("installBanner").hidden=true;};
$("closeInstall").onclick=()=>$("installBanner").hidden=true;
window.addEventListener("appinstalled",()=>{$("installBanner").hidden=true;toast("HabitFlow installed.");});
if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
setInterval(checkReminders,30000);checkReminders();$("globalNotifications").checked=state.globalNotifications;
if(!localStorage.getItem("hf-install-dismissed")&&/Android|iPhone|iPad/i.test(navigator.userAgent)&&!window.matchMedia("(display-mode: standalone)").matches){setTimeout(()=>$("installBanner").hidden=false,1800);}
render();if(Capacitor.isNativePlatform())syncNativeReminders();
})();