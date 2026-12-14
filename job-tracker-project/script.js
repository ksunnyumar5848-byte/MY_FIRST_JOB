const STATUS={Wishlist:'#7a869a',Applied:'#1f5fbf',Interview:'#b7791f',Offer:'#18794e',Rejected:'#b42318'};
const $=id=>document.getElementById(id);
const mem={};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??mem[k]??d}catch(e){return mem[k]??d}};
const save=(k,v)=>{mem[k]=v;try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const today=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
let isLogin=false,user=null,jobs=[],editId=null;

async function hash(text){
  if(!window.crypto||!crypto.subtle)return btoa(unescape(encodeURIComponent(text)));
  const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
function mode(login){
  isLogin=login;
  $('authTitle').textContent=login?'Log in':'Create your account';
  $('authBtn').textContent=login?'Log in':'Register';
  $('swap').textContent=login?'New here? Create an account':'Already registered? Log in';
  $('nameRow').hidden=login;$('authMsg').textContent='';
}
$('swap').onclick=()=>mode(!isLogin);
$('authForm').onsubmit=async e=>{
  e.preventDefault();
  const users=load('jt_users',{}),email=$('email').value.trim().toLowerCase();
  const h=await hash(email+':'+$('pass').value);
  if(isLogin){
    if(!users[email]||users[email].h!==h){$('authMsg').textContent='Email or password is incorrect.';return}
  }else{
    const name=$('uname').value.trim();
    if(!name){$('authMsg').textContent='Enter your full name.';return}
    if(users[email]){$('authMsg').textContent='This email is already registered. Log in instead.';return}
    users[email]={name,h};save('jt_users',users);
  }
  e.target.reset();start(email);
};
function start(email){
  const u=load('jt_users',{})[email];
  if(!u)return;
  user=email;save('jt_session',email);
  jobs=load('jt_jobs_'+email,[]);
  $('who').textContent=u.name;
  $('auth').hidden=true;$('app').hidden=false;render();
}
$('logout').onclick=()=>{save('jt_session',null);user=null;go('dash');$('backup').value='';$('note').textContent='';$('app').hidden=true;$('auth').hidden=false;mode(true)};
$('theme').onclick=()=>{
  const r=document.documentElement;
  const dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
  r.dataset.theme=dark?'light':'dark';
};

const options=Object.keys(STATUS).map(s=>`<option>${s}</option>`).join('');
$('filter').innerHTML='<option value="">All statuses</option>'+options;
$('jobForm').elements.status.innerHTML=options;

function commit(msg){
  if(msg){const k='jt_log_'+user;save(k,[{t:new Date().toLocaleString(),msg},...load(k,[])].slice(0,6))}
  save('jt_jobs_'+user,jobs);render();
}
function render(){
  const f=$('filter').value,q=$('search').value.toLowerCase(),sort=$('sort').value;
  const count=s=>jobs.filter(j=>j.status===s).length;
  $('pipe').innerHTML=Object.entries(STATUS).map(([s,c])=>`<button style="--c:${c}" data-s="${s}" aria-pressed="${f===s}"><b>${count(s)}</b>${s}</button>`).join('');
  const sent=jobs.filter(j=>j.status!=='Wishlist');
  const replied=sent.filter(j=>j.status!=='Applied'||j.interview);
  $('stats').innerHTML=[['Total applications',jobs.length],['Response rate',(sent.length?Math.round(replied.length/sent.length*100):0)+'%'],['Interviews scheduled',jobs.filter(j=>j.interview&&j.interview.slice(0,10)>=today()).length],['High priority',jobs.filter(j=>j.priority==='High').length]].map(([l,v])=>`<div class="box"><span>${l}</span><b>${v}</b></div>`).join('');
  const rows=jobs.filter(j=>(!f||j.status===f)&&(j.company+' '+j.role+' '+j.location).toLowerCase().includes(q))
    .sort((a,b)=>sort==='co'?a.company.localeCompare(b.company):(sort==='new'?-1:1)*a.applied.localeCompare(b.applied));
  $('list').innerHTML=rows.length?`<table><tr><th>Company and role</th><th>Location</th><th>Applied on</th><th>Status</th><th>Actions</th></tr>${rows.map(j=>`<tr>
    <td><b>${esc(j.company)}</b><small>${esc(j.role)}</small><small>${esc(j.priority||'Medium')} priority, ${esc(j.source||'Other')}</small>${/^https?:\/\//i.test(j.url)?`<a class="link" href="${esc(j.url)}" target="_blank" rel="noopener">View job</a>`:''}<small>${esc(j.notes)}</small></td>
    <td>${esc(j.location)}<small>${esc(j.salary)}</small></td><td>${esc(j.applied)}</td>
    <td><select data-id="${j.id}" style="--c:${STATUS[j.status]}" aria-label="Status">${options.replace(`>${j.status}<`,` selected>${j.status}<`)}</select></td>
    <td><button class="link" data-edit="${j.id}">Edit</button><button class="link danger" data-del="${j.id}">Delete</button></td></tr>`).join('')}</table>`
    :`<p class="empty">${jobs.length?'No applications match your search or filter.':'No applications yet. Select “Add application” to record your first one.'}</p>`;
  const events=[];
  jobs.filter(j=>j.status!=='Rejected').forEach(j=>{
    if(j.interview&&j.interview.slice(0,10)>=today())events.push([j.interview,`${j.round||''} interview`,j]);
    if(j.follow)events.push([j.follow,j.follow<today()?'Follow-up overdue':'Follow up',j]);
  });
  $('upcoming').innerHTML=events.sort((a,b)=>a[0].localeCompare(b[0])).map(([d,t,j])=>`<li><b>${esc(d.replace('T',' at '))}</b>: ${esc(t)} with ${esc(j.company)} (${esc(j.role)})</li>`).join('')||'<li>Nothing scheduled. Add an interview or follow-up date to an application.</li>';
  extra();
}

const bars=(el,pairs)=>{const max=Math.max(1,...pairs.map(p=>p[1]));$(el).innerHTML=pairs.map(([l,n])=>`<div class="bar"><span>${esc(l)}</span><span><i style="display:block;width:${n/max*100}%"></i></span><b>${n}</b></div>`).join('')||'<p>No data yet.</p>'};
const CHECKS=['Research the company','Read the job description again','Update your resume','Practise your introduction','Prepare two project explanations','Revise HTML, CSS and JavaScript','Write questions for the interviewer'];
function extra(){
  const now=new Date();
  bars('monthly',[...Array(6)].map((_,i)=>{const d=new Date(now.getFullYear(),now.getMonth()-5+i,1),key=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');return [d.toLocaleString('en',{month:'short'}),jobs.filter(j=>j.status!=='Wishlist'&&j.applied.startsWith(key)).length]}));
  const src={};jobs.forEach(j=>{const s=j.source||'Other';src[s]=(src[s]||0)+1});
  bars('sources',Object.entries(src));
  const p=load('jt_profile_'+user,{}),goal=+p.goal||5,week=new Date(Date.parse(today())-6*864e5).toISOString().slice(0,10);
  const done=jobs.filter(j=>j.status!=='Wishlist'&&j.applied>=week&&j.applied<=today()).length;
  $('goalText').textContent=`${done} of ${goal} applications in the last 7 days`;
  $('goalBar').max=goal;$('goalBar').value=Math.min(done,goal);
  $('activity').innerHTML=load('jt_log_'+user,[]).map(a=>`<li>${esc(a.msg)}<br><small>${esc(a.t)}</small></li>`).join('')||'<li>No activity yet.</li>';
  $('board').innerHTML=Object.entries(STATUS).map(([s,c])=>`<div class="col" style="--c:${c}" data-s="${s}"><b>${s}</b>${jobs.filter(j=>j.status===s).map(j=>`<div class="card" draggable="true" data-id="${j.id}"><b>${esc(j.company)}</b><br>${esc(j.role)}</div>`).join('')}</div>`).join('');
  const ticked=load('jt_checks_'+user,[]);
  $('checks').innerHTML=CHECKS.map((t,i)=>`<label class="check"><input type="checkbox" value="${i}" ${ticked.includes(i)?'checked':''}>${t}</label>`).join('');
  const form=$('profile').elements;
  for(const k of ['target','goal','skills'])form[k].value=p[k]||(k==='goal'?5:'');
}
function go(v){
  document.querySelectorAll('.view[id]').forEach(s=>s.hidden=s.id!=='v-'+v);
  document.querySelectorAll('aside [data-v]').forEach(b=>{if(b.dataset.v===v){b.setAttribute('aria-current','page');$('page').textContent=b.textContent}else b.removeAttribute('aria-current')});
}
document.querySelectorAll('aside [data-v]').forEach(b=>b.onclick=()=>go(b.dataset.v));
$('board').ondragstart=e=>e.dataTransfer.setData('text',e.target.dataset.id);
$('board').ondragover=e=>e.preventDefault();
$('board').ondrop=e=>{
  e.preventDefault();
  const col=e.target.closest('.col'),j=jobs.find(x=>x.id===e.dataTransfer.getData('text'));
  if(col&&j&&j.status!==col.dataset.s){j.status=col.dataset.s;commit(`${j.company} moved to ${j.status}`)}
};
$('checks').onchange=()=>save('jt_checks_'+user,[...$('checks').querySelectorAll(':checked')].map(c=>+c.value));
$('profile').onsubmit=e=>{e.preventDefault();save('jt_profile_'+user,Object.fromEntries(new FormData(e.target)));render()};
$('export').onclick=()=>{$('backup').value=JSON.stringify(jobs);$('backup').select();$('note').textContent='Backup shown. Copy the selected text.'};
$('import').onclick=()=>{
  try{
    const data=JSON.parse($('backup').value);
    if(!Array.isArray(data)||!data.every(j=>j&&/^[a-z0-9]+$/.test(j.id)&&typeof j.company==='string'&&typeof j.role==='string'&&typeof j.applied==='string'&&STATUS[j.status]))throw 0;
    jobs=data;commit('Backup restored');$('note').textContent='Backup restored.';
  }catch(e){$('note').textContent='This is not a valid backup. Paste the full text and try again.'}
};

function openForm(job){
  const form=$('jobForm');form.reset();editId=job?job.id:null;
  $('dlgTitle').textContent=job?'Edit application':'Add application';
  form.elements.applied.value=today();form.elements.status.value='Applied';
  if(job)for(const el of form.elements)if(el.name)el.value=job[el.name]||'';
  $('dlg').showModal();
}
$('add').onclick=()=>openForm();
$('cancel').onclick=()=>$('dlg').close();
$('jobForm').onsubmit=e=>{
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.target));
  if(editId)Object.assign(jobs.find(j=>j.id===editId),data);
  else jobs.push({id:Date.now().toString(36),...data});
  $('dlg').close();commit(`${data.company} ${editId?'updated':'added'}`);
};
$('pipe').onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  $('filter').value=b.dataset.s;render();go('apps');
};
$('list').onclick=e=>{
  const b=e.target,{edit,del}=b.dataset;
  if(edit)openForm(jobs.find(j=>j.id===edit));
  if(del){
    if(!b.dataset.sure){b.dataset.sure=1;b.textContent='Confirm delete';return}
    jobs=jobs.filter(j=>j.id!==del);commit('Application deleted');
  }
};
$('list').onchange=e=>{
  const j=jobs.find(x=>x.id===e.target.dataset.id);
  if(j){j.status=e.target.value;commit(`${j.company} moved to ${j.status}`)}
};
['search','filter','sort'].forEach(id=>$(id).oninput=render);

const session=load('jt_session',null);
if(session)start(session);
