export function completion(s){
 const term=Number(s.current)
 const tasks=[]
 function add(label,done,page='My profile',sem){
  tasks.push({label,done:!!done,page,sem})
 }
 for(const [key,label] of Object.entries({phone:'Phone number',dob:'Date of birth',address:'Address',guardian:'Parent or guardian',contact:'Guardian phone',interests:'Career interests'})){
  add(label,String(s[key]??'').trim())
 }
 for(let i=1;i<=term;i++){
  const result=s.grades.find(g=>g.sem===i)
  if(i===term&&!result)continue
  const revise=result?.status==='Revise'
  add((revise?'Revise results':'Results')+' · Semester '+i,!revise&&result?.rows?.length,'Academics',i)
 }
 add('Mentoring meeting',s.meetings.some(m=>['Requested','Scheduled','Present'].includes(m.status)),'Mentoring')
 for(const e of s.entries){
  if(e.status==='Revise')add('Revise '+e.cat+' · '+e.title,false,e.cat)
 }
 const count=tasks.filter(t=>t.done).length
 return {tasks,count,percent:count===tasks.length?100:Math.min(99,Math.round(100*count/tasks.length)),next:tasks.find(t=>!t.done)}
}

function ordered(v){return Array.isArray(v)?v.map(ordered):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v}
export const fingerprint=v=>JSON.stringify(ordered({...v,status:undefined}))
export function project(g){
 const {info,p,f}=g
 const records=items=>(items||[]).map(x=>({...x,status:f.reviews?.find(v=>v.key===fingerprint(x))?.status||'Pending'}))
 return {...p,...info,grades:records(p.grades),entries:records(p.entries),meetings:[...(f.meetings||[]),...(p.requests||[]).filter(m=>!(f.meetings||[]).some(x=>x.requestId===m.requestId)).map(x=>({...x,status:'Requested'}))],messages:[...(p.messages||[]).map(x=>({...x,by:info.name})),...(f.messages||[]).map(x=>({...x,by:info.mentor}))].sort((a,b)=>a.ts-b.ts)}
}
