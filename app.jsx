import React,{useState,useEffect} from 'react'
const cfg=CONFIGURATION,admin=cfg.ADMIN_EMAIL.toLowerCase().trim(),root='https://www.googleapis.com/drive/v3/files'
const ok=(e,k)=>/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(e)&&cfg[k].toLowerCase().split(',').map(x=>x.trim()).includes(e.split('@')[1])
const student=e=>ok(e,'STUDENT_DOMAINS'),mentor=e=>ok(e,'MENTOR_DOMAINS')
const ready=!!(cfg.GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com')&&cfg.FIREBASE_PROJECT_ID&&cfg.FIREBASE_API_KEY&&cfg.FIREBASE_APP_ID&&admin.includes('@'))
let cloud,accountName='',driveWarning=''
let token='',email='',groups=[],version={},sessionEnd,owned=[],locked=false
const script=url=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=url;el.onload=resolve;el.onerror=()=>reject(Error('Could not load Google services.'));document.head.appendChild(el)})
async function api(url,opts={}){
 const r=await fetch(url,{...opts,headers:{Authorization:'Bearer '+token,...opts.headers},cache:'no-store'})
 if(!r.ok)throw Error(r.status===401?'Session expired. Sign in again.':r.status===412?'Record changed. Reload before saving.':'Drive request failed ('+r.status+'). Check file access and refresh.')
 return r
}
const get=async path=>(await api(root+path)).json()
async function list(){
 let files=[],cursor=''
 do{const q=await get('?pageSize=1000&fields=nextPageToken,files(id,name,owners(emailAddress),version)&q='+encodeURIComponent("trashed=false and name contains 'ADSE-'")+'&pageToken='+cursor);files.push(...q.files);cursor=q.nextPageToken}while(cursor)
 return files
}

async function write(id,data){
 if(version[id]&&(await get('/'+id+'?fields=version')).version!==version[id].n)throw Error('New changes detected. Refresh and try again.')
 await api('https://www.googleapis.com/upload/drive/v3/files/'+id+'?uploadType=media',{method:'PATCH',headers:{'Content-Type':'application/json',...(version[id]?.etag?{'If-Match':version[id].etag}:{})},body:JSON.stringify(data)})
 version[id]={n:(await get('/'+id+'?fields=version')).version}
}
async function make(name,data){
 const f=await (await api(root+'?fields=id',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,mimeType:'application/json',writersCanShare:false})})).json()
 await write(f.id,data);return f.id
}

function ordered(v){return Array.isArray(v)?v.map(ordered):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v}
const fingerprint=v=>JSON.stringify(ordered({...v,status:undefined}))
function project(g){
 const {info,p,f}=g
 const records=items=>(items||[]).map(x=>({...x,status:f.reviews?.find(v=>v.key===fingerprint(x))?.status||'Pending'}))
 return {...p,...info,grades:records(p.grades),entries:records(p.entries),meetings:[...(f.meetings||[]),...(p.requests||[]).filter(m=>!(f.meetings||[]).some(x=>x.requestId===m.requestId)).map(x=>({...x,status:'Requested'}))],messages:[...(p.messages||[]).map(x=>({...x,by:info.name})),...(f.messages||[]).map(x=>({...x,by:info.mentor}))].sort((a,b)=>a.ts-b.ts)}
}
function model(){return {students:groups.map(project),news:[]}}
function firstName(s){
 const name=String(s||'').trim().split(/\s+/)[0]
 return name&&name===name.toUpperCase()?name[0]+name.slice(1).toLowerCase():name
}
async function backup(info,value){
 const name='ADSE-MyPortfolio-'+info.id+'.json'
 if(!owned.length)owned=await list()
 const copy=owned.find(f=>f.name===name&&f.owners?.[0]?.emailAddress?.toLowerCase()===email)
 if(copy)await write(copy.id,value)
 else{const id=await make(name,value);owned.push({id,name,owners:[{emailAddress:email}]})}
}
async function commit(i,patch,role){
 if(locked)throw Error('A save is in progress.')
 locked=true
 try{
 const g=groups[i]
 if(role==='Student'&&g.info.email===email){
 let value={...g.p}
 if(patch.meetings)value.requests=[...(value.requests||[]),{...patch.meetings.at(-1),requestId:crypto.randomUUID()}]
 else if(patch.messages)value.messages=[...(value.messages||[]),{...patch.messages.at(-1),ts:Date.now()}]
 else for(const k of ['phone','dob','address','guardian','contact','interests','grades','entries'])if(k in patch)value[k]=patch[k]
 g.p=await cloud.saveRecord("personal",g.info.email,value,g.p.revision)
 try{await backup(g.info,value)}catch{driveWarning="Record saved. Drive backup failed. Sign in again to retry."}
 }else if(role==="Mentor"&&email===g.info.mentor){
 let value={...g.f}
 if(patch.meetings)value.meetings=patch.meetings.filter(x=>x.status!=='Requested')
 else if(patch.messages)value.messages=[...(value.messages||[]),{...patch.messages.at(-1),ts:Date.now()}]
 else{const items=patch.grades||patch.entries||[];let map=new Map((value.reviews||[]).map(x=>[x.key,x.status]));items.filter(x=>['Verified','Revise'].includes(x.status)).forEach(x=>map.set(fingerprint(x),x.status));value.reviews=[...map].map(([key,status])=>({key,status}))}
 g.f=await cloud.saveRecord("faculty",g.info.email,value,g.f.revision)
 }else throw Error('Access denied.')
 return model()
 }finally{locked=false}
}

const columns=['Registration','Name','StudentEmail','MentorEmail','Semester','Section','Programme']
export function validate(rows){
 const ids=new Set(),emails=new Set()
 return rows.map((r,i)=>{
 const [id,name,email,mentorEmail,n,section,programme]=r.map(x=>String(x??'').trim())
 const a=email?.toLowerCase(),b=mentorEmail?.toLowerCase()
 if(!id||!a||!b||!name?.trim()||!/^[-a-z0-9_]+$/i.test(id)||!name||!student(a)||!mentor(b)||a===b||[a,b].includes(admin)||!section||!programme||!(/^[1-8]$/).test(n)||ids.has(id.toLowerCase())||emails.has(a))throw Error('Check row '+(i+2)+' for missing fields, invalid domains or duplicates.')
 ids.add(id.toLowerCase());emails.add(a)
 return {id,name,email:a,mentor:b,current:+n,section,programme}
 })
}

function Roster({refresh,preview,importPreview}){
 const [rows,set]=useState([]),[msg,note]=useState(''),[working,busy]=useState(false)
 async function upload(f){
 set([]);note('');if(!f)return
 try{
 if(!/\.xlsx$/i.test(f.name)||f.size>3000000)throw Error('Select an .xlsx workbook under 3 MB.')
 if(!window.ExcelJS)await script('/excel.min.js')
 const book=new window.ExcelJS.Workbook();await book.xlsx.load(await f.arrayBuffer())
 const ws=book.worksheets[0]
 if(!ws||ws.rowCount>10001)throw Error('Use 1–10,000 rows per workbook.')
 const vals=row=>columns.map((_,i)=>{const c=row.getCell(i+1);if(c.formula)throw Error('Use values instead of formulas.');return c.text.trim()})
 if(vals(ws.getRow(1)).join()!==columns.join())throw Error('Use the headers shown above in order.')
 let values=[];ws.eachRow((row,n)=>{if(n>1)values.push(vals(row))})
 if(!values.length)throw Error('The roster is empty.')
 if(values.length>10000)throw Error("Maximum 10,000 rows.");set(validate(values))
 }catch(e){note(e.message)}
 }
 return <section className="card"><h2>Sync Excel roster</h2><p>Use these columns in the first worksheet. Store registration numbers as text.</p><p>{columns.join(' · ')}</p><input aria-label="Excel roster" type="file" accept=".xlsx" disabled={working} onChange={e=>upload(e.target.files[0])}/>{rows.length>0&&<><div className="roster">{rows.slice(0,20).map(x=><p key={x.id}>{x.id} · {x.email} · {x.mentor} · Sem {x.current}</p>)}</div><p>{rows.length} rows validated. Showing up to 20. {preview?'Preview changes stay here until you exit.':'Listed students will be activated and assigned to these mentors. Omitted accounts keep their current status.'}</p>
<button className="primary" disabled={working} onClick={async()=>{if(!preview&&!confirm("Apply "+rows.length+" assignments? This can change access and reactivate listed students."))return;busy(true);try{if(preview)importPreview(rows);else await cloud.provision(rows,note);set([]);note("Allotments updated. Open Allotments to review.");refresh()}catch(e){note(e.message+" Earlier batches may have completed. Check the directory before retrying.")}finally{busy(false)}}}>{preview?'Apply to preview':'Sync roster'}</button></>}
<p role="status">{msg}</p></section>
}
function logout(){token='';email='';groups=[];cloud?.close();location.reload()}
function Identity({compact=""}){return <div className={"identity "+compact}><img src="/logo.png" alt="CHRIST (Deemed to be University)"/><span/><img src="/adse.png" alt="Department of ADSE, Christ University Kengeri"/></div>}
function Preview(){
 const [role,switchTo]=useState('Student')
 const [records,update]=useState(()=>({students:[{id:'—',name:'Student',mentor:'Mentor',current:1,section:'—',programme:'ADSE',grades:[],entries:[],meetings:[],messages:[]}],news:[],mentors:[]}))
 const preview={update,switchTo:r=>{window.scrollTo(0,0);switchTo(r)}}
 if(role==='Admin')return <Office initial={records} preview={preview}/>
 const suspended=new Set(records.mentors.filter(m=>!m.active).map(m=>m.email));const students=records.students.filter(s=>s.active!==false&&(role!=="Mentor"||!suspended.has(s.mentor))).slice(0,role==="Student"?1:20)
 return students.length?<App key={role} role={role} initial={{...records,students}} preview={{...preview,update:d=>update({...d,students:records.students.map(s=>d.students.find(x=>x.email===s.email)||s)})}}/>:<><RoleBar role={role} preview={preview}/><p className="empty">No active assignments in this preview.</p></>
}

function Gate(){
 const [who,user]=useState(''),[d,update]=useState(null),[msg,note]=useState(''),[loaded,L]=useState(false),[rev,V]=useState(0),[steps,move]=useState([])
 useEffect(()=>{if(ready)Promise.all([script('https://accounts.google.com/gsi/client'),import('/cloud.js')]).then(([,sdk])=>{cloud=sdk;L(true)}).catch(()=>note('Unable to load Google services.'))},[])
 const role=who===admin?'Admin':student(who)?'Student':'Mentor'
 async function refresh(history=steps){
 note('Loading records…')
 try{const r=email===admin?'Admin':student(email)?'Student':'Mentor'
 groups=await cloud.load(email,r,history.at(-1))
 move(history);update(model());V(n=>n+1);note('')
 }catch(e){note(e.message)}
 }
 function login(){
 if(!ready)return note('The department must configure Google sign-in before you can continue.')
 if(!loaded)return
 window.google.accounts.oauth2.initTokenClient({client_id:cfg.GOOGLE_CLIENT_ID,scope:'openid email profile https://www.googleapis.com/auth/drive.file',include_granted_scopes:false,error_callback:()=>note('Sign-in was closed or blocked.'),callback:async r=>{
 try{
 if(!r.access_token)throw Error('Google did not grant access.')
 token=r.access_token
 const p=await (await api('https://openidconnect.googleapis.com/v1/userinfo')).json()
 const a=p.email?.toLowerCase()
 if(!a||!p.email_verified||!p.hd||!(student(a)||mentor(a)||a===admin))throw Error('Use an approved university Google Workspace account.')
 await cloud.connect(token,a);accountName=p.given_name||p.name||"";email=a;user(a);sessionEnd=setTimeout(logout,Math.max(10,r.expires_in-45)*1000);await refresh()
 }catch(e){token='';note(e.message)}
 }}).requestAccessToken({prompt:'select_account'})
 }
 if(who&&d){
 const refreshNow=()=>refresh(steps)
 return <>{role==="Admin"?<Office key={rev} initial={d} refresh={refreshNow}/>:d.students.length?<App key={rev} role={role} initial={d} refresh={refreshNow} pagination={{prev:steps.length?()=>refresh(steps.slice(0,-1)):null,next:d.students.length===20?()=>refresh([...steps,d.students.at(-1).email]):null}}/>:<NoAssignments back={steps.length?()=>refresh(steps.slice(0,-1)):null}/>}
 {msg&&<div role="alert" className="toast">{msg}</div>}</>
 }
 return <div className="gate"><div className="welcome"><Identity/><div className="loginBody"><h1>{who?'University account':'ADSE Mentoring'}</h1>
 {!who?<><p>{ready?"Sign in with your university Google account to access your academic records and mentoring sessions.":"Explore the student, mentor and admin panels without signing in."}</p><div className="accessActions">{ready&&<button className="google" disabled={!loaded} onClick={login}>Sign in with Google</button>}<a className={ready?"previewLink secondary":"previewLink"} href="?preview=1">Explore preview</a></div>{!ready&&<p className="notice">University sign-in is awaiting setup.</p>}</>:<><p>{who}</p><button onClick={()=>refresh([])}>Retry</button>
<button onClick={logout}>Sign out</button></>}
 {msg&&<p role="alert">{msg}</p>}</div><small>Department of AI and Data Science Engineering · Kengeri Campus</small></div><div className="campus" role="img" aria-label="CHRIST University Kengeri campus"/></div>
}
createRoot(document.getElementById('root')).render(new URLSearchParams(location.search).get("preview")==="1"?<Preview/>:<Gate/>)

import {createRoot} from 'react-dom/client'
import {LayoutDashboard,UserRound,GraduationCap,BookOpen,Users,BriefcaseBusiness,FolderKanban,Trophy,Shapes,CalendarDays,FileUp,Bell,ChevronDown,ChevronRight,CalendarCheck,Menu,X,Check,Plus,MapPin,Clock3,MessageCircle,School,ChartNoAxesCombined,ClipboardCheck,Settings2,FileText,Download,UserRoundCheck,BookOpenCheck,PanelLeft,Info} from 'lucide-react'
import './ui.css'
import {completion} from './completion.mjs'
function Progress({student,visit}){
 const {tasks,count,percent,next}=completion(student)
 return <section className="progressCard">
  <div className="progressSummary">
   <div className="progressRing" role="progressbar" aria-label="Student record completion" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} style={{'--fill':percent+'%'}}><strong>{percent}%</strong></div>
   <div aria-live="polite"><h3>{next?'Record completion':"You're up to date"}</h3><span>{count} of {tasks.length} complete · Through semester {student.current}</span></div>
   {next&&<button type="button" onClick={()=>visit(next)}>Next · {next.label}<ChevronRight/></button>}
  </div>
  <details><summary>View checklist</summary>
   <p>Include past results and request or attend a meeting this semester. Current results count once added. Pending reviews count as submitted. Grades and optional activities do not affect the score unless a mentor requests changes.</p>
   {tasks.map((t,i)=><button type="button" key={i} className="task" onClick={()=>visit(t)}><span aria-label={t.done?'Complete':'Incomplete'} className={'tick '+(t.done?'green':'')}>{t.done&&<Check/>}</span>{t.label}<ChevronRight/></button>)}
  </details>
 </section>
}
const terms=[1,2,3,4,5,6,7,8],cats=['Projects','Internships','Co-curricular','Extra-curricular']
const day=(n=0)=>{let d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}

const date=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
const blank=()=>({name:'',code:'',marks:'',credits:'',grade:'',status:'Passed'})

function NoAssignments({back}){
 const [news,set]=useState([])
 useEffect(()=>cloud.listen(set,()=>{}),[])
 return <article><Identity/><h1>Mentor portal</h1><p>No more assigned students.</p>{back&&<button onClick={back}>Previous page</button>}<h2>Announcements</h2>{news.map((x,i)=><p key={i}>{x}</p>)}<button onClick={logout}>Sign out</button></article>
}
function App({role,initial,refresh,preview,pagination}){
const teacher=preview?"Mentor":email,[data,setData]=useState(initial),[saving,savingNow]=useState(false),[index,I]=useState(0),[sem,S]=useState(initial.students[0].current),[page,P]=useState(role==='Student'?'Dashboard':role==='Admin'?'Department':'My mentees'),[modal,M]=useState(''),[drawer,D]=useState(false),[toast,T]=useState(''),[draft,F]=useState({}),[busy,B]=useState(''),[raw,W]=useState(''),[cards,C]=useState([])
 const st=role==='Student',admin=role==='Admin',s=data.students[index],g=s.grades.find(x=>x.sem===sem),last=s.grades.filter(x=>x.sem<=sem).sort((a,b)=>b.sem-a.sem)[0],back=s.grades.flatMap(g=>g.rows.map(r=>({...r,sem:g.sem}))).filter(r=>r.status!=='Passed'),active=back.filter(x=>x.status==='Backlog')
 const meetings=s.meetings.filter(x=>x.sem===sem).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)),next=meetings.find(x=>x.status==='Scheduled'&&x.date>=day()),done=meetings.filter(x=>['Present','Absent'].includes(x.status)),att=done.filter(x=>x.status==='Present').length, pct=done.length?Math.round(att/done.length*100)+'%':'—'
 const people=data.students.map((p,i)=>({...p,i})).filter(p=>preview||st||p.mentor===teacher)
 useEffect(()=>{if(!preview)return cloud.listen(news=>setData(d=>({...d,news})),()=>T("Announcements unavailable. Sign in again."))},[])

 useEffect(()=>{if(toast){let t=setTimeout(()=>T(''),3000);return()=>clearTimeout(t)}},[toast])
 async function save(patch,msg='Changes saved'){
 if(preview){
  const next=patch.news?{...data,news:patch.news}:{...data,students:data.students.map((student,i)=>i===index?{...student,...patch}:student)}
  setData(next);preview.update(next);M('');T("Updated in preview only");return true
 }
 savingNow(true);try{const refreshed=await commit(index,patch,role);setData(d=>({...refreshed,news:d.news}));M('');T(driveWarning||msg);driveWarning='';return true}catch(e){T(e.message);return false}finally{savingNow(false)}}
 function go(p){P(p);M('');D(false);window.scrollTo(0,0)}
 function edit(m,obj={}){F({...obj});W('');C([]);M(m)}
 function field(label,k,type='text',required=false,opts={}){let props={value:draft[k]??'',required,onChange:e=>F({...draft,[k]:e.target.value}),...opts};return <label>{label}{Array.isArray(type)?<select {...props}>{type.map(x=><option key={x}>{x}</option>)}</select>:type==='area'?<textarea {...props}/>:<input type={type} {...props}/>}</label>}
 const btn=(name,fn,Icon=Plus)=><button className="primary" onClick={fn}><Icon size={17}/>{name}</button>
 const tag=t=><span className={'tag '+(t==='Verified'||t==='Passed'||t==='Present'||t==='Cleared'?'green':t==='Backlog'||t==='Absent'||t==='Revise'?'red':'gold')}>{t}</span>
 const nav=[['Dashboard',LayoutDashboard],...(!st?[[admin?'Department':'My mentees',Users],['Review queue',ClipboardCheck]]:[]),['My profile',UserRound],['Academics',GraduationCap],['Mentoring',Users],['Projects',FolderKanban],['Internships',BriefcaseBusiness],['Co-curricular',Shapes],['Extra-curricular',Trophy],['Announcements',Bell]]
 const openGrade=(v=g)=>edit('Academic record',v||{sem,sgpa:'',cgpa:'',rows:[blank()]})
 const imp=()=>edit('Import marks card',{sem,rows:[]})
 const queue=people.flatMap(p=>[...p.grades,...p.entries].filter(v=>v.status==='Pending').map(v=>({p,v})))
 function review(v,status){let k=v.cat?'entries':'grades';save({[k]:s[k].map(x=>x===v?{...x,status}:x)},'Review updated')}
 function actions(v){return !st&&v.status==='Pending'?<div className="inline"><button onClick={()=>review(v,'Verified')}>Verify</button><button onClick={()=>review(v,'Revise')}>Request revision</button></div>:null}
 const block=(title,body,action)=><section className="card"><div className="row"><h2>{title}</h2>{action}</div>{body}</section>
 const empty=t=><p className="empty">{t}</p>
 const selectStudent=i=>{I(i);S(data.students[i].current);go('Dashboard')}

 const tabs=<div className="terms">{terms.map(t=><button key={t} aria-pressed={sem===t} onClick={()=>S(t)}>Sem {t}</button>)}</div>
 const metrics=[['CGPA',last?.cgpa||'—',GraduationCap,'blue','Academics'],['Mentoring attendance',pct,CalendarCheck,'green','Mentoring'],['Projects',s.entries.filter(e=>e.cat==='Projects'&&e.sem===sem).length,FolderKanban,'purple','Projects'],['Active backlogs',active.length,BookOpenCheck,'gold','Academics']]
 const chart=()=>{if(!s.grades.length)return empty("Add your first semester result to see your SGPA trend.");const values=terms.map(t=>Number(s.grades.find(g=>g.sem===t)?.sgpa)||null),max=Math.max(...values)>4?10:4,min=Math.max(0,Math.floor(Math.min(...values.filter(Boolean),max-.5)*2-1)/2),y=v=>150-(v-min)/(max-min)*126
 return <div className="plot"><svg viewBox="0 0 520 190" aria-label="SGPA by semester">{[0,1,2,3].map(n=><g key={n}><text x="0" y={28+n*42}>{(max-n*(max-min)/3).toFixed(1)}</text><path d={'M38 '+(24+n*42)+'H510'} stroke="#e1e7f1" strokeDasharray="4 4"/></g>)}<defs><linearGradient id="fill" x2="0" y2="1"><stop stopColor="#397cf9" stopOpacity=".22"/><stop offset="1" stopColor="#397cf9" stopOpacity=".01"/></linearGradient></defs>{values.map((v,i)=>{let x=50+63*i,prev=values[i-1];return <g key={i}>{v&&prev&&<><path fill="url(#fill)" d={'M'+(x-63)+' 150V'+y(prev)+'L'+x+' '+y(v)+'V150Z'}/><line x1={x-63} y1={y(prev)} x2={x} y2={y(v)} stroke="#2864db" strokeWidth="3"/></>}{v&&<><circle cx={x} cy={y(v)} r="5" fill="white" stroke="#2864db" strokeWidth="3"/><text x={x} y={y(v)-11} textAnchor="middle">{v.toFixed(2)}</text></>}<text x={x} y="178" textAnchor="middle">S{i+1}</text></g>})}</svg></div>}
 const session=next?<div className="session"><div className="pair"><b className="date">{date(next.date).split(' ')[1]}<strong>{next.date.slice(-2)}</strong></b><div><h3>{next.title}</h3><p>{s.mentor}</p></div></div><p><Clock3/>{next.time} IST · {date(next.date)}</p><p><MapPin/>{next.place}</p></div>:empty('No upcoming sessions in this semester.')
 const dashboard=<><div className="hero"><h1>{st?'Welcome, '+firstName(preview?s.name:(accountName||s.name))+'!':s.name}</h1><p>{s.programme} &nbsp; · &nbsp; Semester {sem} {!preview&&<> · Section {s.section}</>}</p>{st?btn('Import marks card',imp,FileUp):btn('Schedule meeting',()=>newMeeting(),CalendarDays)}</div>
 {st&&<Progress student={s} visit={t=>{S(t.sem);go(t.page);if(t.page==='My profile')edit('Edit profile',s)}}/>}
 {tabs}<div className="metrics">{metrics.map(([t,v,Icon,c,p])=><button key={t} onClick={()=>go(p)}><span className={'tile '+c}><Icon/></span><span>{t}<strong>{v}</strong></span></button>)}</div>
 <div className="split">{block('Academic progress',chart(),<span className="legend">SGPA</span>)}{block('Next mentoring session',session,<button onClick={()=>go('Mentoring')}>View all</button>)}</div>
 {block('Announcements',<p>{data.news[0]||"No notices yet."}</p>,<button onClick={()=>go('Announcements')}>View all</button>)}</>
 function newMeeting(){edit('Meeting',{date:day(1),time:'14:00',sem,place:'',title:'Mentoring session',status:st?'Requested':'Scheduled'})}
 function line(title,sub,right){return <div className="row item"><div><h3>{title}</h3><p>{sub}</p></div><div className="inline">{right}</div></div>}
 const profileFields=[['Full name','name'],['Registration number','id'],['Programme','programme'],['Section','section'],['Current semester','current',terms],['University email','email','email'],['Phone','phone','tel'],['Date of birth','dob','date'],['Address','address'],['Parent / guardian','guardian'],['Guardian phone','contact','tel'],['Career interests','interests']]
 function content(){
 if(page==='Dashboard')return dashboard
 if(page==='My profile')return block('Student details',<div className="grid">{profileFields.map(([k,v])=><div key={v}><small>{k}</small><h3>{s[v]||'—'}</h3></div>)}<div><small>Assigned mentor</small><h3>{s.mentor}</h3></div></div>,st&&btn('Edit profile',()=>edit('Edit profile',s),Settings2))
 if(page==='My mentees')return <>{pagination&&<div className='row'><button disabled={!pagination.prev} onClick={pagination.prev}>Previous</button><button disabled={!pagination.next} onClick={pagination.next}>Next</button></div>}{block(admin?'ADSE students':'Assigned students',people.map(p=><div key={p.id}>{line(p.name,p.id+' · Sem '+p.current+' · '+p.mentor,<><button onClick={()=>selectStudent(p.i)}>View student</button></>)}</div>),<button onClick={()=>go('Review queue')}>{queue.length} pending reviews</button>)}</>
 if(page==='Review queue')return block('Awaiting verification',queue.length?queue.map(({p,v},j)=><div key={j}>{line(p.name+' · Semester '+v.sem,v.title||'Academic record',<button onClick={()=>{I(p.i);S(v.sem);go(v.cat||'Academics')}}>Review</button>)}</div>):empty('All caught up.'))
 if(page==='Announcements')return block('Department notices',!data.news.length?empty("No notices yet."):data.news.map((n,i)=><p className="item" key={i}>{n}</p>),admin&&btn('Post announcement',()=>edit('Announcement')))
 if(page==='Academics')return <>{tabs}{block('Semester '+sem+' results',g?<>{line('SGPA '+(g.sgpa||'—')+'   ·   CGPA '+(g.cgpa||'—'),'Semester summary',<>{tag(g.status)}{actions(g)}</>)}{g.rows.map((r,j)=><div key={j}>{line(r.name,[r.code,r.credits&&r.credits+' credits',r.marks&&r.marks+(r.max?'/'+r.max:'')+' marks',r.grade].filter(Boolean).join(' · '),tag(r.status))}</div>)}</>:empty('Import a marks card or enter subjects manually.'),st&&<div className="inline"><button onClick={()=>openGrade()}>{g?'Edit results':'Enter manually'}</button>{btn('Import marks card',imp,FileUp)}</div>)}
 {block('Backlogs across all semesters',back.length?back.map((r,j)=><div key={j}>{line(r.name,'Semester '+r.sem+' · '+r.code,<>{tag(r.status)}{st&&r.status==='Backlog'&&<button onClick={()=>{const a=s.grades.find(x=>x.sem===r.sem);openGrade({...a,rows:a.rows.map(x=>x.code===r.code&&x.name===r.name?{...x,status:'Cleared'}:x)})}}>Update result</button>}</>)}</div>):empty('No backlogs recorded.'))}{block('SGPA trend',chart())}</>
 if(page==='Mentoring')return <>{tabs}{block('Mentoring attendance · '+pct,<><p>{att} of {done.length} sessions attended · {s.mentor}</p>{!meetings.length&&empty('No sessions yet.')}{meetings.slice().reverse().map((v,j)=><div key={j}>{line(v.title,date(v.date)+' · '+v.time+' · '+v.place,<>{tag(v.status)}{!st&&<button onClick={()=>edit('Meeting',{...v,status:v.status==='Requested'?'Scheduled':v.status,idx:s.meetings.indexOf(v)})}>Manage</button>}</>)}</div>)}</>,btn(st?'Request meeting':'Schedule meeting',newMeeting,CalendarDays))}
 {block('Discussion',<>{s.messages.filter(m=>m.sem===sem).map((m,j)=><div key={j}>{line(m.by,m.text)}</div>)}{!admin&&<form className="inline" onSubmit={e=>{e.preventDefault();const f=e.currentTarget;if(f.note.value.trim())save({messages:[...s.messages,{sem,by:st?s.name:admin?'Admin':s.mentor,text:f.note.value}]},'Message added');f.reset()}}><input name="note" required placeholder="Write a message"/><button className="primary">Send</button></form>}</>)}</>
 const list=s.entries.filter(e=>e.sem===sem&&e.cat===page)
 return <>{tabs}{block(page+' · Semester '+sem,list.length?list.map((e,j)=><div key={j}>{line(e.title,date(e.date)+' · '+e.detail,<>{tag(e.status)}{actions(e)}{st&&<button onClick={()=>edit(page,{...e,idx:s.entries.indexOf(e)})}>Edit</button>}</>)}</div>):empty('No records for this semester.'),st&&btn('Add record',()=>edit(page,{cat:page,sem,date:day()})))}</>
 }
 const importing=modal==='Import marks card',academic=importing||modal==='Academic record'
 async function parseText(t){const {parse}=await import('/parse.mjs');W(t);F(parse(t,sem))}
 async function files(fs){
 if(!fs.length)return
 B('Opening marks card…')
 try{const {readCard,parse}=await import('/parse.mjs');let a=[]
 for(const f of fs){try{const txt=await readCard(f,B);a.push({txt,name:f.name})}catch{a.push({txt:'',name:f.name+' · Unable to read. Paste the text below.'})}}
 C(a.slice(1));await parseText(a[0].txt);F(d=>({...d,file:a[0].name}))
 }catch{T('Could not read this file. Paste its text instead.')}finally{B('')}
 }
 async function submit(e){e.preventDefault()
 if(academic){
 if(!draft.rows.length&&!draft.sgpa&&!draft.cgpa)return T('Add a subject or GPA before saving.')
 const n=+draft.sem
 if(s.grades.some(a=>a.sem===n)&&!confirm('Replace Semester '+n+' results with the reviewed values?'))return
if(!await save({grades:[...s.grades.filter(a=>a.sem!==n),{sem:n,rows:draft.rows,sgpa:draft.sgpa,cgpa:draft.cgpa,status:'Pending'}]},'Submitted for mentor review'))return;S(n)
 if(cards.length){await parseText(cards[0].txt);F(d=>({...d,file:cards[0].name}));C(cards.slice(1));M('Import marks card')}
 P("Academics")
 }else if(modal==='Edit profile'){let patch=Object.fromEntries(profileFields.map(([,k])=>[k,draft[k]??'']));patch.current=+patch.current;await save(patch)}
 else if(modal==='Announcement')save({news:[draft.text,...data.news]},'Announcement posted',true)
 else {let {idx,...item}=draft,k=modal==='Meeting'?'meetings':'entries',arr=s[k].slice();if(k==='entries')item.status='Pending';if(k==='meetings'&&item.date>day()&&['Present','Absent'].includes(item.status))return T('Attendance can only be marked on or after the meeting date.');arr[idx??arr.length]=item;save({[k]:arr})}
 }
 function changeRow(i,k,v){F({...draft,rows:draft.rows.map((x,j)=>j===i?{...x,[k]:v}:x)})}
 const dialog=modal&&<div className="shade"><form className={'dialog '+(academic?'wide':'')} onSubmit={submit}><div className="row"><h2>{modal}</h2><button type="button" aria-label="Close" onClick={()=>M('')} disabled={!!busy}><X/></button></div>
 {importing&&<><p>Choose one file per semester. {preview?"Preview is local. Use a non-sensitive file. Results disappear when you leave.":"Files are read on this device. Reviewed results are shared with your mentor and backed up in your Drive."} Check every result before saving.</p><label className="upload"><FileUp/> Choose PDF, photo or CSV<input type="file" multiple disabled={!!busy} accept=".pdf,.png,.jpg,.jpeg,.csv,.txt" onChange={e=>files([...e.target.files])}/></label><div className="row"><small>{busy||draft.file}{cards.length?' · '+cards.length+' more':''}</small></div><details><summary>Paste or check extracted text</summary><textarea value={raw} onChange={e=>W(e.target.value)} placeholder="Paste marks-card text"/><button type="button" onClick={()=>parseText(raw)}>Read text</button></details>{raw&&!draft.rows.length&&<p>No course rows recognized. Check the text or add rows manually.</p>}</>}
 {academic?<><div className="grid three">{field('Semester','sem',terms,true,{disabled:!importing})}{field('SGPA','sgpa','number',false,{min:0,max:10,step:'.001'})}{field('CGPA','cgpa','number',false,{min:0,max:10,step:'.001'})}</div>
 {draft.rows.length>0&&<p>{draft.rows.length} subjects · {draft.rows.reduce((n,r)=>n+(Number(r.credits)||0),0)} credits · {draft.rows.reduce((n,r)=>n+(Number(r.marks)||0),0)} marks {draft.printedMarks&&<strong>{draft.rows.reduce((n,r)=>n+Number(r.marks),0)==draft.printedMarks&&draft.rows.reduce((n,r)=>n+Number(r.credits),0)==draft.printedCredits?" · Totals match the card":" · Check totals against your card"}</strong>}</p>}{draft.rows.map((r,i)=><div className="subjects" key={i}>{['code','name','credits','marks','max','grade','status'].map((k,j)=><label key={k}>{['Code','Subject','Credits','Marks','Max','Grade','Result'][j]}{k==='status'?<select value={r[k]??""} onChange={e=>changeRow(i,k,e.target.value)}>{['Passed','Backlog','Cleared'].map(o=><option key={o}>{o}</option>)}</select>:<input required={j===1} value={r[k]??""} onChange={e=>changeRow(i,k,e.target.value)}/>}</label>)}<button type="button" aria-label="Remove subject" onClick={()=>F({...draft,rows:draft.rows.filter((_,j)=>j!==i)})}><X size={16}/></button></div>)}
 <button type="button" onClick={()=>F({...draft,rows:[...draft.rows,blank()]})}>+ Add subject</button>{importing&&<label className="inline"><input type="checkbox" required key={JSON.stringify(draft)}/>I checked the semester, marks and backlog status.</label>}</>:modal==='Edit profile'?<div className="grid">{profileFields.map(([k,v,t],i)=><div key={v}>{field(k,v,t,i<5,{disabled:!preview&&i<6})}</div>)}</div>:modal==='Announcement'?field('Notice','text','area',true):<>{field('Title','title','text',true)}{field('Date','date','date',true)}{modal==='Meeting'?<>{field('Time','time','time',true)}{field('Location','place','text',true)}{!st&&field('Attendance / decision','status',['Requested','Scheduled','Present','Absent','Cancelled'])}</>:field('Organisation, role and details','detail','area',true)}</>}
 <button className="primary" disabled={!!busy}>{academic?'Save for review':'Save changes'}</button></form></div>
 return <div className="shell"><aside className={drawer?'show':''}><div className="brand"><Identity/></div>
 <div className="dept">ADSE Mentoring<small>Kengeri Campus</small></div>
 <nav>{nav.map(([n,Icon])=><button key={n} className={page===n?'active':''} onClick={()=>go(n)}><Icon/>{n==='My profile'&&!st?'Student profile':n}</button>)}</nav>
{!preview&&<div className="footer"><button onClick={refresh}>Refresh</button><button onClick={logout}>Sign out</button></div>}</aside>
 <main><header><button aria-label="Open navigation" className="hamb" onClick={()=>D(true)}><Menu/></button><Identity compact="compactLogo"/><b>{!st&&page==='My profile'?'Student profile':page}</b><div className="inline">{!preview&&<><button onClick={refresh}>Refresh</button></>}<button aria-label="Announcements" onClick={()=>go('Announcements')}><Bell size={20}/></button><button className="avatar" onClick={()=>go(st?'My profile':admin?'Department':'My mentees')}>{st?s.name.split(' ').slice(0,2).map(n=>n[0]).join(''):admin?'AD':'M'}</button></div></header>
 <RoleBar role={role} preview={preview}/>
 <article>{!!data.news.length&&page!=="Announcements"&&<button className="broadcast" onClick={()=>go("Announcements")}><Bell size={18}/><span>{data.news[0]}</span><strong>View notices</strong></button>}{!st&&<div className="row context">{people.length?<><span>{admin?'Admin':'Mentor'} view</span><select aria-label="Selected student" value={index} onChange={e=>selectStudent(+e.target.value)}>{people.map(p=><option key={p.i} value={p.i}>{p.name}</option>)}</select></>:<span>No assigned students</span>}</div>}{!st&&!people.some(p=>p.i===index)&&!['My mentees','Announcements','Review queue'].includes(page)?empty('Choose an assigned student.'):content()}</article></main>{dialog}{saving&&<div className="shade"><div className="card">Saving to Drive…</div></div>}{toast&&<div className="toast" role="status">{toast}</div>}</div>
}


function RoleBar({role,preview}){
 return preview?<div className="previewBar"><strong>Preview</strong><select aria-label="Preview role" value={role} onChange={e=>preview.switchTo(e.target.value)}>{["Student","Mentor","Admin"].map(r=><option key={r}>{r}</option>)}</select><span>Preview only. Use non-sensitive data. Changes clear on exit.</span><a href="./">Exit preview</a></div>:null
}
function Office({initial,preview}){
 const [tab,page]=useState('Allotments'),[data,set]=useState(initial),[drawer,show]=useState(false),[q,search]=useState(''),[field,by]=useState('nameKey'),[stack,move]=useState([]),[result,put]=useState({rows:[]}),[msg,note]=useState(''),[busy,lock]=useState(false),[rev,reload]=useState(0),[choice,choose]=useState(null),[address,change]=useState(''),[text,body]=useState('')
 const staff=tab==='Mentors',kind=staff?'mentors':'students',reports=tab==='Announcements',listing=staff||tab==='Allotments'
 useEffect(()=>{if(!preview)return cloud.listen(news=>set(d=>({...d,news})),()=>note('Notice feed unavailable. Sign in again.'))},[])
 const refresh=()=>{move([]);reload(i=>i+1)}
 function go(t){put({rows:[]});page(t);show(false);search('');by(t==='Mentors'?'email':'nameKey');choose(null);change('');note('');refresh();window.scrollTo(0,0)}
 function sync(d){set(d);preview.update(d)}
 useEffect(()=>{
 if(!listing)return
 let live=true
 const timer=setTimeout(async()=>{
 try{
 const prefix=q.toLowerCase().trim(),cursor=stack.at(-1)
 if(preview){
 const all=(staff?data.mentors:data.students).filter(x=>x.email).filter(x=>String(x[field]||'').toLowerCase().startsWith(prefix))
 const i=stack.length*40
 put({rows:all.slice(i,i+40),next:all.length>i+40?i+40:null})
 }else{
 const res=await cloud.directory(kind,field,prefix,cursor)
 if(live)put(res)
 }
 }catch(e){if(live)note(e.message)}
 },preview?0:250)
 return()=>{live=false;clearTimeout(timer)}
 },[kind,field,q,stack,rev,data,tab])
 async function run(job,success){
 lock(true);note('')
 try{await job();note(success);choose(null);change('');refresh()}catch(e){note(e.message)}finally{lock(false)}
 }
 function manage(row,patch){
 run(async()=>{
 if(preview){
 if(patch.mentor&&!data.mentors.some(x=>x.email===patch.mentor&&x.active))throw Error('Add or activate the mentor first.')
 sync({...data,[kind]:data[kind].map(x=>x.email===row.email?{...x,...patch}:x)})
 }else await cloud.manage(kind,row,patch)
 },'Directory updated.')
 }
 function importPreview(rows){
 const mentors=new Map(data.mentors.map(m=>[m.email,m]))
 const members=new Map(data.students.filter(x=>x.email).map(x=>[x.email,x]))
 for(const r of rows){
 if(!mentors.has(r.mentor))mentors.set(r.mentor,{email:r.mentor,active:true})
 members.set(r.email,{entries:[],grades:[],meetings:[],messages:[],...members.get(r.email),...r,active:true,nameKey:r.name.toLowerCase(),idKey:r.id.toLowerCase()})
 }
 sync({...data,students:[...members.values()],mentors:[...mentors.values()]})
 }
 const buttons=[['Allotments',Users],['Mentors',UserRoundCheck],['Import Excel',FileUp],['Announcements',Bell]]
 const emailField=<input required type="email" value={address} placeholder="Mentor university email" aria-label="Mentor university email" onChange={e=>change(e.target.value.trim().toLowerCase())}/>
 return <div className="shell"><aside className={drawer?'show':''}><div className="brand"><Identity/></div><div className="dept">ADSE Mentoring<small>Administration</small></div>
 <nav>{buttons.map(([label,Icon])=><button key={label} className={label===tab?'active':''} onClick={()=>go(label)}><Icon/>{label}</button>)}</nav>
 {!preview&&<div className="footer"><button onClick={logout}>Sign out</button></div>}</aside>
 {drawer&&<button className="under" aria-label="Close menu" onClick={()=>show(false)}/>}
 <main><header><button className="hamb" aria-label="Open navigation" onClick={()=>show(true)}><Menu/></button><Identity compact="compactLogo"/><b>Administration</b><button onClick={()=>go('Announcements')}><Bell size={18}/> Announcements</button></header>
 <RoleBar role="Admin" preview={preview}/><article>
 {msg&&<p role="status">{msg}</p>}
 {reports?<><form className="card" onSubmit={e=>{e.preventDefault();if(!text.trim())return;run(async()=>{if(preview)sync({...data,news:[text.trim(),...data.news]});else await cloud.publish(text);body('')},preview?'Visible in both preview panels.':'Published to mentors and students.')}}>
 <h2>Post announcement</h2><p>Visible to all active mentors and students.</p><textarea aria-label="Announcement" placeholder="Write a department notice" required maxLength={2000} value={text} onChange={e=>body(e.target.value)}/><button disabled={busy||!text.trim()} className="primary">Publish announcement</button></form>
 <section className="card"><h2>Recent announcements</h2>{data.news.length?data.news.map((t,i)=><p key={i} className="item">{t}</p>):<p>No announcements yet.</p>}</section></>:!listing?<Roster refresh={refresh} preview={preview} importPreview={importPreview}/>:<>
 <section className="card"><div className="row"><h2>{staff?'Manage mentors':'Mentor–mentee allotments'}</h2><button className="primary" onClick={()=>go('Import Excel')}><FileUp size={17}/>Import Excel</button></div>
 {staff&&<form className="inline item" onSubmit={e=>{e.preventDefault();run(async()=>{
 if(!mentor(address)||address===admin)throw Error('Use a valid faculty account separate from the administrator.')
 if(preview){if(data.mentors.some(m=>m.email===address))throw Error('Mentor already exists.');sync({...data,mentors:[...data.mentors,{email:address,active:true}]})}else await cloud.addMentor(address)
 },'Mentor added.')}}>{emailField}<button disabled={busy}>Add mentor</button></form>}
 <div className="inline">{!staff&&<select aria-label="Search by" value={field} onChange={e=>{by(e.target.value);refresh()}}><option value="nameKey">Name</option><option value="idKey">Registration</option><option value="email">Student email</option><option value="mentor">Mentor email</option></select>}<input aria-label="Search directory" placeholder={staff?'Search faculty email':'Search by prefix'} value={q} onChange={e=>{search(e.target.value);refresh()}}/></div>
 {!result.rows.length&&<p className="empty">{q?'No matches.':'Upload an Excel allotment list to populate this directory.'}</p>}
 {result.rows.map(row=><div key={row.email} className="item"><div className="row"><div><h3>{staff?row.email:row.name+' · '+row.id}</h3>{!staff&&<><p>{row.email} · Semester {row.current}</p><p>Mentor · {row.mentor}</p></>}</div>
 <div className="inline"><span className={'tag '+(row.active?'green':'red')}>{row.active?'Active':'Suspended'}</span>
 {!staff&&<button disabled={busy} onClick={()=>{choose(row.email);change(row.mentor)}}>Reassign</button>}
 <button disabled={busy} onClick={()=>{if(confirm((row.active?'Suspend ':'Restore ')+row.email+'?'))manage(row,{active:!row.active})}}>{row.active?'Suspend':'Restore'}</button></div></div>
 {choice===row.email&&<form className="inline" onSubmit={e=>{e.preventDefault();if(mentor(address)&&address!==admin)manage(row,{mentor:address});else note('Enter a valid mentor email.')}}>{emailField}<button disabled={busy}>Save assignment</button><button type="button" onClick={()=>choose(null)}>Cancel</button></form>}</div>)}
 <div className="row"><button disabled={!stack.length} onClick={()=>move(stack.slice(0,-1))}>Previous</button><small>Page {stack.length+1}</small><button disabled={!result.next} onClick={()=>move([...stack,result.next])}>Next</button></div>
 </section></>}
 </article></main></div>
}
