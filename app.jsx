import React,{useState,useEffect} from 'react'
const cfg=CONFIGURATION,admin=cfg.ADMIN_EMAIL.toLowerCase().trim(),root='https://www.googleapis.com/drive/v3/files'
const ok=(e,k)=>/^[^@\s]+@[^@\s]+$/.test(e)&&cfg[k].toLowerCase().split(',').map(x=>x.trim()).includes(e.split('@')[1])
const student=e=>ok(e,'STUDENT_DOMAINS'),mentor=e=>ok(e,'MENTOR_DOMAINS')
const ready=!!(cfg.GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com')&&cfg.GOOGLE_API_KEY&&cfg.GOOGLE_PROJECT_NUMBER&&admin.includes('@'))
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
async function read(id){
 if(!/^[\w-]+$/.test(id))throw Error('Invalid record reference.')
 const info=await get('/'+id+'?fields=version,owners(emailAddress),trashed')
 if(info.trashed||info.owners?.[0]?.emailAddress?.toLowerCase()!==admin)throw Error('The record is not owned by the configured administrator.')
 const r=await api(root+'/'+id+'?alt=media');version[id]={n:info.version,etag:r.headers.get('etag')};return r.json()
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
async function share(id,address,role){
 await api(root+'/'+id+'/permissions?sendNotificationEmail=false',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'user',emailAddress:address,role})})
}
async function grant(g){
 for(const [id,stud,staff] of [[g.file,'reader','reader'],[g.info.personal,'writer','reader'],[g.info.faculty,'reader','writer']]){
 const p=(await get('/'+id+'/permissions?fields=permissions(emailAddress,role,id)')).permissions
 for(const [address,role] of [[g.info.email,stud],[g.info.mentor,staff]])if(!p.some(x=>x.emailAddress?.toLowerCase()===address&&x.role===role))await share(id,address,role)
 }
}
const fingerprint=v=>JSON.stringify({...v,status:undefined})
function project(g){
 const {info,p,f}=g
 const records=items=>(items||[]).map(x=>({...x,status:f.reviews?.find(v=>v.key===fingerprint(x))?.status||'Pending'}))
 return {...p,...info,grades:records(p.grades),entries:records(p.entries),meetings:[...(f.meetings||[]),...(p.requests||[]).filter(m=>!(f.meetings||[]).some(x=>x.requestId===m.requestId)).map(x=>({...x,status:'Requested'}))],messages:[...(p.messages||[]).map(x=>({...x,by:info.name})),...(f.messages||[]).map(x=>({...x,by:info.mentor}))].sort((a,b)=>a.ts-b.ts)}
}
function model(){return {students:groups.map(project),news:[...new Set(groups.flatMap(g=>g.info.news||[]))]}}
async function loadDrive(){
 owned=await list()
 const indexes=owned.filter(f=>f.name.startsWith('ADSE-Access-')&&f.owners?.[0]?.emailAddress?.toLowerCase()===admin)
 let next=[]
 for(const x of indexes){
 const info=await read(x.id)
 if(info.schema!==1||![admin,info.email,info.mentor].includes(email))continue
 const [p,f]=await Promise.all([read(info.personal),read(info.faculty)])
 next.push({info,p,f,file:x.id})
 }
 groups=next.sort((a,b)=>a.info.id.localeCompare(b.info.id))
 return model()
}
async function commit(i,patch,role){
 if(locked)throw Error('A save is in progress.')
 locked=true
 try{
 const g=groups[i]
 if(patch.news&&email===admin){for(const h of groups){const info={...h.info,news:patch.news};await write(h.file,info);h.info=info}}
 else if(role==='Student'&&g.info.email===email){
 let value={...g.p}
 if(patch.meetings)value.requests=[...(value.requests||[]),{...patch.meetings.at(-1),requestId:crypto.randomUUID()}]
 else if(patch.messages)value.messages=[...(value.messages||[]),{...patch.messages.at(-1),ts:Date.now()}]
 else for(const k of ['phone','dob','address','guardian','contact','interests','grades','entries'])if(k in patch)value[k]=patch[k]
 await write(g.info.personal,value);g.p=value
 const name='ADSE-MyPortfolio-'+g.info.id+'.json',copy=owned.find(f=>f.name===name&&f.owners?.[0]?.emailAddress?.toLowerCase()===email)
 if(copy)await write(copy.id,value);else{const id=await make(name,value);owned.push({id,name,owners:[{emailAddress:email}]})}
 }else if(email===admin||email===g.info.mentor){
 let value={...g.f}
 if(patch.meetings)value.meetings=patch.meetings.filter(x=>x.status!=='Requested')
 else if(patch.messages)value.messages=[...(value.messages||[]),{...patch.messages.at(-1),ts:Date.now()}]
 else{const items=patch.grades||patch.entries||[];let map=new Map((value.reviews||[]).map(x=>[x.key,x.status]));items.filter(x=>['Verified','Revise'].includes(x.status)).forEach(x=>map.set(fingerprint(x),x.status));value.reviews=[...map].map(([key,status])=>({key,status}))}
 await write(g.info.faculty,value);g.f=value
 }else throw Error('Access denied.')
 return model()
 }finally{locked=false}
}
async function picker(refresh){
 await new Promise(resolve=>window.gapi.load('picker',resolve))
 const P=window.google.picker
 new P.PickerBuilder().setAppId(cfg.GOOGLE_PROJECT_NUMBER).setDeveloperKey(cfg.GOOGLE_API_KEY).setOAuthToken(token).setOrigin(location.origin).enableFeature(P.Feature.MULTISELECT_ENABLED).addView(new P.DocsView(P.ViewId.DOCS).setOwnedByMe(false).setQuery('ADSE-')).setCallback(d=>{if(d.action===P.Action.PICKED)refresh()}).build().setVisible(true)
}
const columns=['Registration','Name','StudentEmail','MentorEmail','Semester','Section','Programme']
export function validate(rows){
 const ids=new Set(),emails=new Set()
 return rows.map((r,i)=>{
 const [id,name,email,mentorEmail,n,section,programme]=r.map(x=>String(x??'').trim())
 const a=email?.toLowerCase(),b=mentorEmail?.toLowerCase()
 if(!/^[a-z0-9_-]+$/i.test(id)||!name||!student(a)||!mentor(b)||a===b||[a,b].includes(admin)||!section||!programme||!(/^[1-8]$/).test(n)||ids.has(id.toLowerCase())||emails.has(a))throw Error('Check row '+(i+2)+' for missing fields, invalid domains or duplicates.')
 ids.add(id.toLowerCase());emails.add(a)
 return {id,name,email:a,mentor:b,current:+n,section,programme}
 })
}
async function provision(rows,progress){
 if(email!==admin)throw Error('Administrator required.')
 await loadDrive()
 for(const r of rows){
 const g=groups.find(g=>g.info.email===r.email||g.info.id.toLowerCase()===r.id.toLowerCase())
 if(g&&(g.info.id!==r.id||g.info.email!==r.email||g.info.mentor!==r.mentor))throw Error('Identity or mentor conflict for '+r.id+'. No permission changes made. Resolve the existing assignment in Drive first.')
 }
 for(const [i,r] of rows.entries()){
 progress('Syncing '+(i+1)+' of '+rows.length)
 let g=groups.find(g=>g.info.email===r.email)
 if(!g){
 const personal=await make('ADSE-Student-'+r.id+'.json',{}),faculty=await make('ADSE-Mentor-'+r.id+'.json',{})
 const info={...r,schema:1,personal,faculty,news:groups[0]?.info.news||[]}
 g={info,file:await make('ADSE-Access-'+r.id+'.json',info),p:{},f:{}};groups.push(g)
 }else{const info={...g.info,...r};await write(g.file,info);g.info=info}
 await grant(g)
 }
}

function Roster({refresh,preview}){
 const [rows,set]=useState([]),[msg,note]=useState(''),[working,busy]=useState(false)
 async function upload(f){
 set([]);note('');if(!f)return
 try{
 if(!/\.xlsx$/i.test(f.name)||f.size>3000000)throw Error('Select an .xlsx workbook under 3 MB.')
 if(!window.ExcelJS)await script('/excel.min.js')
 const book=new window.ExcelJS.Workbook();await book.xlsx.load(await f.arrayBuffer())
 const ws=book.worksheets[0]
 if(!ws||ws.rowCount>2001)throw Error('Use 1–2,000 rows per workbook.')
 const vals=row=>columns.map((_,i)=>{const c=row.getCell(i+1);if(c.formula)throw Error('Use values instead of formulas.');return c.text.trim()})
 if(vals(ws.getRow(1)).join()!==columns.join())throw Error('Use the headers shown above in order.')
 let values=[];ws.eachRow((row,n)=>{if(n>1)values.push(vals(row))})
 if(!values.length)throw Error('The roster is empty.')
 set(validate(values))
 }catch(e){note(e.message)}
 }
 return <section className="card"><h2>Sync Excel roster</h2><p>Use these columns in the first worksheet. Store registration numbers as text.</p><p>{columns.join(' · ')}</p><input aria-label="Excel roster" type="file" accept=".xlsx" disabled={working} onChange={e=>upload(e.target.files[0])}/>{rows.length>0&&<><div className="roster">{rows.map(x=><p key={x.id}>{x.id} · {x.email} · {x.mentor} · Sem {x.current}</p>)}</div>{preview?<p>Preview only. Drive sharing is disabled.</p>:<><p>Records will be shared with each student and assigned mentor. Omitted students keep existing access.</p><button className="primary" disabled={working} onClick={async()=>{if(!confirm('Sync and share '+rows.length+' records in Google Drive?'))return;busy(true);try{await provision(rows,note);set([]);note('Roster synced.');await refresh()}catch(e){note(e.message+' Refresh before retrying.')}finally{busy(false)}}}>Sync {rows.length} records</button></>}</>}<p role="status">{msg}</p></section>
}
function logout(){token='';email='';groups=[];location.reload()}
function Identity({compact=""}){return <div className={"identity "+compact}><img src="/logo.png" alt="CHRIST (Deemed to be University)"/><span/><img src="/adse.png" alt="Department of ADSE, Christ University Kengeri"/></div>}
function Preview(){
 const [role,setRole]=useState("Student")
 const [records,update]=useState(()=>({students:[{id:"—",name:"Student",mentor:"Mentor",current:1,section:"—",programme:"ADSE",grades:[],entries:[],meetings:[],messages:[]}],news:[]}))
 return <App key={role} role={role} initial={records} preview={{update,switchTo:next=>{window.scrollTo(0,0);setRole(next)}}}/>
}
function Gate(){
 const [who,user]=useState(''),[d,update]=useState(null),[msg,note]=useState(''),[loaded,L]=useState(false),[rev,V]=useState(0)
 useEffect(()=>{try{localStorage.removeItem('adse-preview-4')}catch{};if(ready)Promise.all([script('https://accounts.google.com/gsi/client'),script('https://apis.google.com/js/api.js')]).then(()=>L(true)).catch(e=>note(e.message))},[])
 async function refresh(){
 note('Reading Google Drive…')
 try{const v=await loadDrive();update(v);V(x=>x+1);note('')}catch(e){note(e.message+' Select all three shared ADSE files for each student.')}
 }
 function login(){
 if(!ready)return note('The department must configure Google sign-in before you can continue.')
 if(!loaded)return
 window.google.accounts.oauth2.initTokenClient({client_id:cfg.GOOGLE_CLIENT_ID,scope:'openid email https://www.googleapis.com/auth/drive.file',include_granted_scopes:false,error_callback:()=>note('Sign-in was closed or blocked.'),callback:async r=>{
 try{
 if(!r.access_token)throw Error('Google did not grant access.')
 token=r.access_token
 const p=await (await api('https://openidconnect.googleapis.com/v1/userinfo')).json()
 const a=p.email?.toLowerCase()
 if(!a||!p.email_verified||!p.hd||!(student(a)||mentor(a)||a===admin))throw Error('Use an approved university Google Workspace account.')
 email=a;user(a);sessionEnd=setTimeout(logout,Math.max(10,r.expires_in-45)*1000);await refresh()
 }catch(e){token='';note(e.message)}
 }}).requestAccessToken({prompt:'select_account'})
 }
 const role=email===admin?'Admin':groups.some(x=>x.info.email===email)?'Student':'Mentor'
 if(who&&d?.students.length)return <><App key={rev} role={role} initial={d} refresh={refresh}/>{msg&&<div role="alert" className="toast">{msg}</div>}</>
 return <div className="gate"><div className="welcome"><Identity/><div className="loginBody"><h1>{who?'Connect your records':'ADSE Mentoring'}</h1>
 {!who?<><p>{ready?"Sign in with your university Google account to access your academic records and mentoring sessions.":"Explore the student, mentor and admin panels without signing in."}</p><div className="accessActions">{ready&&<button className="google" disabled={!loaded} onClick={login}>Sign in with Google</button>}<a className={ready?"previewLink secondary":"previewLink"} href="?preview=1">Explore preview</a></div>{!ready&&<p className="notice">University sign-in is awaiting setup.</p>}</>:<><p>{who}</p>{role==='Admin'&&d?<Roster refresh={refresh}/>:<><p>Select your ADSE Access, Student and Mentor files shared by the department.</p><button className="primary" onClick={()=>picker(refresh).catch(e=>note(e.message))}>Choose Drive files</button></>}<button onClick={logout}>Sign out</button></>}
 {msg&&<p role="alert">{msg}</p>}</div><small>Department of AI and Data Science Engineering · Kengeri Campus</small></div><div className="campus" role="img" aria-label="CHRIST University Kengeri campus"/></div>
}
createRoot(document.getElementById('root')).render(new URLSearchParams(location.search).get("preview")==="1"?<Preview/>:<Gate/>)

import {createRoot} from 'react-dom/client'
import {LayoutDashboard,UserRound,GraduationCap,BookOpen,Users,BriefcaseBusiness,FolderKanban,Trophy,Shapes,CalendarDays,FileUp,Bell,ChevronDown,ChevronRight,CalendarCheck,Menu,X,Check,Plus,MapPin,Clock3,MessageCircle,School,ChartNoAxesCombined,ClipboardCheck,Settings2,FileText,Download,UserRoundCheck,BookOpenCheck,PanelLeft,Info} from 'lucide-react'
import './ui.css'
const terms=[1,2,3,4,5,6,7,8],cats=['Projects','Internships','Co-curricular','Extra-curricular']
const day=(n=0)=>{let d=new Date();d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}






const date=d=>new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})
const blank=()=>({name:'',code:'',marks:'',credits:'',grade:'',status:'Passed'})

function App({role,initial,refresh,preview}){
const teacher=preview?"Mentor":email,[data,setData]=useState(initial),[saving,savingNow]=useState(false),[index,I]=useState(0),[sem,S]=useState(initial.students[0].current),[page,P]=useState(role==='Student'?'Dashboard':role==='Admin'?'Department':'My mentees'),[modal,M]=useState(''),[drawer,D]=useState(false),[toast,T]=useState(''),[draft,F]=useState({}),[busy,B]=useState(''),[raw,W]=useState(''),[cards,C]=useState([])
 const st=role==='Student',admin=role==='Admin',s=data.students[index],g=s.grades.find(x=>x.sem===sem),last=s.grades.filter(x=>x.sem<=sem).sort((a,b)=>b.sem-a.sem)[0],back=s.grades.flatMap(g=>g.rows.map(r=>({...r,sem:g.sem}))).filter(r=>r.status!=='Passed'),active=back.filter(x=>x.status==='Backlog')
 const meetings=s.meetings.filter(x=>x.sem===sem).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)),next=meetings.find(x=>x.status==='Scheduled'&&x.date>=day()),done=meetings.filter(x=>['Present','Absent'].includes(x.status)),att=done.filter(x=>x.status==='Present').length, pct=done.length?Math.round(att/done.length*100)+'%':'—'
 const people=data.students.map((p,i)=>({...p,i})).filter(p=>st||admin||p.mentor===teacher)

 useEffect(()=>{if(toast){let t=setTimeout(()=>T(''),3000);return()=>clearTimeout(t)}},[toast])
 async function save(patch,msg='Saved to Drive'){
 if(preview){
  const next=patch.news?{...data,news:patch.news}:{...data,students:data.students.map((student,i)=>i===index?{...student,...patch}:student)}
  setData(next);preview.update(next);M('');T("Updated in preview only");return true
 }
 savingNow(true);try{setData(await commit(index,patch,role));M('');T(msg);return true}catch(e){T(e.message);return false}finally{savingNow(false)}}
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
 const dashboard=<><div className="hero"><h1>{preview?'Student dashboard':st?'Welcome back, '+s.name.split(' ')[0]+'!':s.name}</h1><p>{s.programme} &nbsp; · &nbsp; Semester {sem} {!preview&&<> · Section {s.section}</>}</p>{st?btn('Import marks card',imp,FileUp):btn('Schedule meeting',()=>newMeeting(),CalendarDays)}</div>
 {tabs}<div className="metrics">{metrics.map(([t,v,Icon,c,p])=><button key={t} onClick={()=>go(p)}><span className={'tile '+c}><Icon/></span><span>{t}<strong>{v}</strong></span></button>)}</div>
 <div className="split">{block('Academic progress',chart(),<span className="legend">SGPA</span>)}{block('Next mentoring session',session,<button onClick={()=>go('Mentoring')}>View all</button>)}</div>
 <div className="split">{block('Semester checklist',<>{[['Review your profile',s.phone,'My profile'],['Add semester marks',g,'Academics'],['Log a project',s.entries.some(x=>x.cat==='Projects'&&x.sem===sem),'Projects']].map(([label,ok,p])=><button key={label} className="task" onClick={()=>go(p)}><span className={'tick '+(ok?'green':'')}>{ok&&<Check/>}</span>{label}<ChevronRight/></button>)}</>)}{block('Announcements',<p>{data.news[0]||"No notices yet."}</p>,<button onClick={()=>go('Announcements')}>View all</button>)}</div></>
 function newMeeting(){edit('Meeting',{date:day(1),time:'14:00',sem,place:'',title:'Mentoring session',status:st?'Requested':'Scheduled'})}
 function line(title,sub,right){return <div className="row item"><div><h3>{title}</h3><p>{sub}</p></div><div className="inline">{right}</div></div>}
 const profileFields=[['Full name','name'],['Registration number','id'],['Programme','programme'],['Section','section'],['Current semester','current',terms],['University email','email','email'],['Phone','phone','tel'],['Date of birth','dob','date'],['Address','address'],['Parent / guardian','guardian'],['Guardian phone','contact','tel'],['Career interests','interests']]
 function content(){
 if(page==='Dashboard')return dashboard
 if(page==='My profile')return block('Student details',<div className="grid">{profileFields.map(([k,v])=><div key={v}><small>{k}</small><h3>{s[v]||'—'}</h3></div>)}<div><small>Assigned mentor</small><h3>{s.mentor}</h3></div></div>,st&&btn('Edit profile',()=>edit('Edit profile',s),Settings2))
 if(page==='Department'||page==='My mentees')return <>{admin&&<Roster refresh={refresh} preview={preview}/>}{block(admin?'ADSE students':teacher+' · Assigned students',people.map(p=><div key={p.id}>{line(p.name,p.id+' · Sem '+p.current+' · '+p.mentor,<><button onClick={()=>selectStudent(p.i)}>View student</button></>)}</div>),<button onClick={()=>go('Review queue')}>{queue.length} pending reviews</button>)}</>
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
 }else if(modal==='Edit profile'){let patch=Object.fromEntries(profileFields.map(([,k])=>[k,draft[k]]));patch.current=+patch.current;await save(patch)}
 else if(modal==='Announcement')save({news:[draft.text,...data.news]},'Announcement posted',true)
 else {let {idx,...item}=draft,k=modal==='Meeting'?'meetings':'entries',arr=s[k].slice();if(k==='entries')item.status='Pending';if(k==='meetings'&&item.date>day()&&['Present','Absent'].includes(item.status))return T('Attendance can only be marked on or after the meeting date.');arr[idx??arr.length]=item;save({[k]:arr})}
 }
 function changeRow(i,k,v){F({...draft,rows:draft.rows.map((x,j)=>j===i?{...x,[k]:v}:x)})}
 const dialog=modal&&<div className="shade"><form className={'dialog '+(academic?'wide':'')} onSubmit={submit}><div className="row"><h2>{modal}</h2><button type="button" aria-label="Close" onClick={()=>M('')} disabled={!!busy}><X/></button></div>
 {importing&&<><p>Choose one file per semester. {preview?"Preview is local. Use a non-sensitive file. Results disappear when you leave.":"Files are read on this device. Reviewed results are shared with your mentor and department via Drive."} Check every result before saving.</p><label className="upload"><FileUp/> Choose PDF, photo or CSV<input type="file" multiple disabled={!!busy} accept=".pdf,.png,.jpg,.jpeg,.csv,.txt" onChange={e=>files([...e.target.files])}/></label><div className="row"><small>{busy||draft.file}{cards.length?' · '+cards.length+' more':''}</small></div><details><summary>Paste or check extracted text</summary><textarea value={raw} onChange={e=>W(e.target.value)} placeholder="Paste marks-card text"/><button type="button" onClick={()=>parseText(raw)}>Read text</button></details>{raw&&!draft.rows.length&&<p>No course rows recognized. Check the text or add rows manually.</p>}</>}
 {academic?<><div className="grid three">{field('Semester','sem',terms,true,{disabled:!importing})}{field('SGPA','sgpa','number',false,{min:0,max:10,step:'.001'})}{field('CGPA','cgpa','number',false,{min:0,max:10,step:'.001'})}</div>
 {draft.rows.length>0&&<p>{draft.rows.length} subjects · {draft.rows.reduce((n,r)=>n+(Number(r.credits)||0),0)} credits · {draft.rows.reduce((n,r)=>n+(Number(r.marks)||0),0)} marks {draft.printedMarks&&<strong>{draft.rows.reduce((n,r)=>n+Number(r.marks),0)==draft.printedMarks&&draft.rows.reduce((n,r)=>n+Number(r.credits),0)==draft.printedCredits?" · Totals match the card":" · Check totals against your card"}</strong>}</p>}{draft.rows.map((r,i)=><div className="subjects" key={i}>{['code','name','credits','marks','max','grade','status'].map((k,j)=><label key={k}>{['Code','Subject','Credits','Marks','Max','Grade','Result'][j]}{k==='status'?<select value={r[k]??""} onChange={e=>changeRow(i,k,e.target.value)}>{['Passed','Backlog','Cleared'].map(o=><option key={o}>{o}</option>)}</select>:<input required={j===1} value={r[k]??""} onChange={e=>changeRow(i,k,e.target.value)}/>}</label>)}<button type="button" aria-label="Remove subject" onClick={()=>F({...draft,rows:draft.rows.filter((_,j)=>j!==i)})}><X size={16}/></button></div>)}
 <button type="button" onClick={()=>F({...draft,rows:[...draft.rows,blank()]})}>+ Add subject</button>{importing&&<label className="inline"><input type="checkbox" required key={JSON.stringify(draft)}/>I checked the semester, marks and backlog status.</label>}</>:modal==='Edit profile'?<div className="grid">{profileFields.map(([k,v,t],i)=><div key={v}>{field(k,v,t,i<5)}</div>)}</div>:modal==='Announcement'?field('Notice','text','area',true):<>{field('Title','title','text',true)}{field('Date','date','date',true)}{modal==='Meeting'?<>{field('Time','time','time',true)}{field('Location','place','text',true)}{!st&&field('Attendance / decision','status',['Requested','Scheduled','Present','Absent','Cancelled'])}</>:field('Organisation, role and details','detail','area',true)}</>}
 <button className="primary" disabled={!!busy}>{academic?'Save for review':'Save changes'}</button></form></div>
 return <div className="shell"><aside className={drawer?'show':''}><div className="brand"><Identity/></div>
 <div className="dept">ADSE Mentoring<small>Kengeri Campus</small></div>
 <nav>{nav.map(([n,Icon])=><button key={n} className={page===n?'active':''} onClick={()=>go(n)}><Icon/>{n==='My profile'&&!st?'Student profile':n}</button>)}</nav>
{!preview&&<div className="footer"><button onClick={refresh}>Refresh</button>{!admin&&<button onClick={()=>picker(refresh)}>Drive files</button>}<button onClick={logout}>Sign out</button></div>}</aside>
 <main><header><button aria-label="Open navigation" className="hamb" onClick={()=>D(true)}><Menu/></button><Identity compact="compactLogo"/><b>{!st&&page==='My profile'?'Student profile':page}</b><div className="inline">{!preview&&<><button onClick={refresh}>Refresh</button>{!admin&&<button onClick={()=>picker(refresh)}>Drive files</button>}</>}<button aria-label="Announcements" onClick={()=>go('Announcements')}><Bell size={20}/></button><button className="avatar" onClick={()=>go(st?'My profile':admin?'Department':'My mentees')}>{st?s.name.split(' ').slice(0,2).map(n=>n[0]).join(''):admin?'AD':'M'}</button></div></header>
 {preview&&<div className="previewBar"><strong>Preview</strong><select aria-label="Preview role" value={role} onChange={e=>preview.switchTo(e.target.value)}>{["Student","Mentor","Admin"].map(r=><option key={r}>{r}</option>)}</select><span>Changes clear on exit or reload. No Drive access.</span><a href="./">Exit preview</a></div>}
 <article>{!st&&<div className="row context">{people.length?<><span>{admin?'Admin':'Mentor'} view</span><select aria-label="Selected student" value={index} onChange={e=>selectStudent(+e.target.value)}>{people.map(p=><option key={p.i} value={p.i}>{p.name}</option>)}</select></>:<span>No assigned students</span>}</div>}{!st&&!people.some(p=>p.i===index)&&!['My mentees','Announcements','Review queue'].includes(page)?empty('Choose an assigned student.'):content()}</article></main>{dialog}{saving&&<div className="shade"><div className="card">Saving to Drive…</div></div>}{toast&&<div className="toast" role="status">{toast}</div>}</div>
}

