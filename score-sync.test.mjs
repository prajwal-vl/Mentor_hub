import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recompute} from './functions/recompute.mjs'

test('score transaction only publishes a percentage and removes suspended records',async()=>{
 const source={students:{active:true,current:1},personal:{phone:'123'},faculty:{}}
 const doc=path=>({data:()=>source[path]})
 const tx={
  get:doc,getAll:(...paths)=>paths.map(doc),
  set:(path,value)=>source[path]=value,
  delete:path=>delete source[path]
 }
 const db={collection:path=>({doc:()=>path}),runTransaction:fn=>fn(tx)}
 const sync=()=>recompute(db,'student')
 await sync()
 assert.deepEqual(source.completionScores,{percent:14})
 source.faculty.meetings=[{status:'Scheduled'}]
 await sync()
 await sync()
 assert.deepEqual(source.completionScores,{percent:29})
 source.students.active=false
 await sync()
 assert.equal(source.completionScores,undefined)
 source.students.active=true
 source.students.current=2
 await sync()
 assert.deepEqual(source.completionScores,{percent:25})
 delete source.students
 await sync()
 assert.equal(source.completionScores,undefined)
})
