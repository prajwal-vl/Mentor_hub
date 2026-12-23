import React,{useEffect,useState} from 'react'
import {ChevronRight,RefreshCw} from 'lucide-react'
import {completion,department,meanScore} from './completion.mjs'

export function Mentee({student,open,visit}){
 const {tasks,percent}=completion(student)
 const pending=tasks.filter(t=>!t.done)
 const reviews=[...student.grades,...student.entries].filter(e=>e.status==='Pending').length
 return <div className="item menteeRate">
  <div className="row">
   <div><h3>{student.name}</h3><p>{student.id} · {student.programme}</p></div>
   <div className="rateMeter"><b>{percent}% complete</b>
    <progress aria-label={student.name+' record completion'} max="100" value={percent}/>
   </div>
   <button onClick={open}>View student<ChevronRight size={16}/></button>
  </div>
  {pending.length?<details><summary>{pending.length} pending {pending.length===1?'task':'tasks'}</summary>
   {pending.map((t,i)=><button className="task" key={i} onClick={()=>visit(t)}>{t.label}<ChevronRight size={16}/></button>)}
  </details>:<strong className="caughtUp">Up to date</strong>}
  {reviews>0&&<small>{reviews} awaiting mentor review</small>}
 </div>
}

export function DepartmentRate({previewStudents,revision,load}){
 const [value,set]=useState(null),[error,fail]=useState(''),[tick,refresh]=useState(0)
 useEffect(()=>{
  if(previewStudents)return
  let current=true
  set(null);fail('')
  load().then(v=>{if(current)set(v)}).catch(e=>{if(current)fail(e.message)})
  return()=>{current=false}
 },[revision,tick,!!previewStudents])
 const stats=previewStudents?department(previewStudents):value
 const percent=stats?meanScore(stats):null
 return <section className="progressCard" aria-label="Department completion">
  <div className="progressSummary">
   {percent!=null&&<div className="progressRing" role="progressbar" aria-label="Average completion" aria-valuenow={percent} style={{'--fill':percent+'%'}}><strong>{percent}%</strong></div>}
   <div aria-live="polite"><h3>Department completion</h3>
    {error?<span>Unable to load scores. {error}</span>:!stats?<span>Loading active students…</span>:!stats.total?<span>No active students yet.</span>:percent===null?<span>Syncing scores · {stats.scored} of {stats.total} active students counted. Refresh after processing.</span>:<>
     <span>Average across {stats.total} active {stats.total===1?'student':'students'}</span>
     <div className="rateCounts"><strong>{stats.finished} up to date</strong><span>{stats.total-stats.finished} with pending tasks</span></div>
    </>}
   </div>
   {!previewStudents&&<button disabled={!value&&!error} onClick={()=>refresh(n=>n+1)}><RefreshCw size={16}/>Refresh scores</button>}
  </div>
 </section>
}
