export function completion(s){
 const term=Number(s.current)
 const tasks=[]
 function add(label,done,page='My profile',sem=term){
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
 add('Mentoring meeting · Semester '+term,s.meetings.some(m=>m.sem===term&&['Requested','Scheduled','Present'].includes(m.status)),'Mentoring')
 for(const e of s.entries){
  if(e.sem<=term&&e.status==='Revise')add('Revise '+e.cat+' · Sem '+e.sem+' · '+e.title,false,e.cat,e.sem)
 }
 const count=tasks.filter(t=>t.done).length
 return {tasks,count,percent:count===tasks.length?100:Math.min(99,Math.round(100*count/tasks.length)),next:tasks.find(t=>!t.done)}
}
