import {test} from 'node:test'
import assert from 'node:assert/strict'
import {completion} from './completion.mjs'
const empty={current:1,grades:[],entries:[],meetings:[]}
const full={...empty,phone:'1',dob:'2005-01-01',guardian:'G',contact:'2',interests:'AI',address:'A',meetings:[{sem:1,status:'Requested'}]}
test('starts empty and updates for saved fields',()=>{
 assert.equal(completion(empty).percent,0)
 assert.equal(completion({...empty,phone:'1',address:' '}).percent,14)
 assert.equal(completion(full).percent,100)
})
test('academic requirements increase while earlier meetings still count',()=>{
 const s={...full,current:8}
 assert.equal(completion(s).tasks.length,14)
 assert.equal(completion(s).next.sem,1)
 assert.equal(completion(s).count,7)
})
test('counts pending results regardless of marks and flags revisions',()=>{
 const s={...full,current:2,grades:[{sem:1,status:'Pending',rows:[{status:'Backlog'}]}],meetings:[{sem:2,status:'Present'}]}
 assert.equal(completion(s).percent,100)
 s.grades[0].status='Revise'
 assert.equal(completion(s).next.page,'Academics')
 s.grades[0].status='Verified'
 s.entries.push({sem:1,cat:'Projects',status:'Revise',title:'Test'})
 assert.equal(completion(s).next.page,'Projects')
 s.entries[0].status='Pending'
 assert.equal(completion(s).percent,100)
})
test('cancelled and missed sessions do not count',()=>{
 for(const status of ['Cancelled','Absent'])assert.equal(completion({...full,meetings:[{sem:1,status}]}).next.page,'Mentoring')
})

test('general revisions and new meetings do not need a semester',()=>{
 const s={...full,meetings:[{status:'Scheduled'}],entries:[{cat:'Internships',title:'Placement',status:'Revise'}]}
 assert.equal(completion(s).next.label,'Revise Internships · Placement')
 s.entries[0].status='Pending'
 assert.equal(completion(s).percent,100)
})

import {department,meanScore} from './completion.mjs'
import {project,fingerprint} from './functions/score.mjs'
test('department includes every page and zero scores, excluding suspended students',()=>{
 const students=[...Array(41).fill(empty),full,{...full,active:false}]
 const stats=department(students)
 assert.deepEqual(stats,{total:42,scored:42,points:100,finished:1})
 assert.equal(meanScore(stats),2.4)
 assert.equal(meanScore(department([])),null)
 assert.equal(meanScore({...stats,scored:40}),null)
 assert.equal(meanScore(department(Array(10000).fill(full))),100)
})
test('the mentor decision changes the same pending task for all roles',()=>{
 const entry={title:'Research',cat:'Projects',status:'Pending'}
 const {meetings,...p}=full
 const g={info:{current:1},p:{...p,entries:[entry]},f:{meetings,reviews:[{key:fingerprint(entry),status:'Revise'}]}}
 const record=project(g)
 assert.equal(completion(record).next.label,'Revise Projects · Research')
 assert.equal(department([record]).points,88)
 g.f.reviews[0].status='Verified'
 assert.equal(completion(project(g)).percent,100)
})
