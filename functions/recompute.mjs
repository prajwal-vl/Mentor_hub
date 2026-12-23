import {project,completion} from './score.mjs'
export async function recompute(db,id){
 // Always recompute from the latest documents, even on duplicate or out-of-order events.
 const ref=path=>db.collection(path).doc(id)
 await db.runTransaction(async tx=>{
  const student=await tx.get(ref('students'))
  const target=ref('completionScores')
  if(!student.data()?.active){tx.delete(target);return}
  const [personal,faculty]=await tx.getAll(ref('personal'),ref('faculty'))
  const {percent}=completion(project({info:student.data(),p:personal.data()||{},f:faculty.data()||{}}))
  tx.set(target,{percent})
 })
}
