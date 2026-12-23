import {initializeApp} from 'firebase/app'
import {initializeAuth,inMemoryPersistence,GoogleAuthProvider,signInWithCredential,signOut} from 'firebase/auth'
import {getFirestore,getAggregateFromServer,getCountFromServer,count,sum,collection,doc,getDoc,getDocs,query,where,orderBy,limit,startAfter,writeBatch,runTransaction,addDoc,serverTimestamp,onSnapshot,documentId} from 'firebase/firestore'
const cfg=CONFIGURATION
const app=initializeApp({projectId:cfg.FIREBASE_PROJECT_ID,apiKey:cfg.FIREBASE_API_KEY,appId:cfg.FIREBASE_APP_ID})
const auth=initializeAuth(app,{persistence:inMemoryPersistence})
const db=getFirestore(app)
const ref=(type,id)=>doc(db,type,id)
const read=async(type,id)=>(await getDoc(ref(type,id))).data()
export async function connect(token,account){
 const {user}=await signInWithCredential(auth,GoogleAuthProvider.credential(null,token))
 if(!user.emailVerified||user.email!==account){await signOut(auth);throw Error("A verified university account is required.")}
}
export const close=()=>signOut(auth)
export function listen(update,fail){
 return onSnapshot(query(collection(db,"notices"),orderBy("created","desc"),limit(10)),snapshot=>update(snapshot.docs.map(x=>x.data().text)),fail)
}
export async function publish(text){
 if(!text?.trim()||text.length>2000)throw Error("Enter a notice of 1–2,000 characters.")
 await addDoc(collection(db,"notices"),{text:text.trim(),created:serverTimestamp()})
}
export async function load(account,role,cursor=null){
 if(role==="Admin")return []
 let members=[]
 if(role==="Student"){
 const s=await read("students",account)
 if(!s?.active)throw Error("Your account has no active student assignment. Contact ADSE.")
 members=[s]
 }else{
 const teacher=await read('mentors',account)
 if(!teacher?.active)throw Error("Your account is not an active mentor. Contact ADSE.")
 const filters=[where("mentor","==",account),where("active","==",true),orderBy(documentId())]
 if(cursor)filters.push(startAfter(cursor))
 members=(await getDocs(query(collection(db,"students"),...filters,limit(20)))).docs.map(d=>d.data())
 }
 return Promise.all(members.map(async info=>{
 const [p,f]=await Promise.all([read("personal",info.email),read("faculty",info.email)])
 return {info,p:p||{},f:f||{}}
 }))
}
export async function directory(type,field,prefix,cursor){
 const q=[orderBy(field)]
 if(prefix)q.push(where(field,">=",prefix),where(field,"<=",prefix+"\uf8ff"))
 if(cursor)q.push(startAfter(cursor))
 const result=await getDocs(query(collection(db,type),...q,limit(41)))
 return {rows:result.docs.slice(0,40).map(x=>x.data()),next:result.size>40?result.docs[39]:null}
}
export async function saveRecord(type,id,value,revision){
 const target=ref(type,id)
 return runTransaction(db,async tx=>{
 const old=(await tx.get(target)).data()
 if((old?.revision||0)!==(revision||0))throw Error("This record changed. Refresh before saving.")
 const next={...value,revision:(revision||0)+1}
 tx.set(target,next)
 return next
 })
}
export async function manage(type,row,patch){
 const target=ref(type,row.email)
 await runTransaction(db,async tx=>{
 const current=(await tx.get(target)).data()
 if(!current||current.active!==row.active||current.mentor!==row.mentor)throw Error('This assignment changed. Refresh the directory.')
 if(patch.mentor){
 const m=(await tx.get(ref('mentors',patch.mentor))).data()
 if(!m?.active)throw Error("Add or activate that mentor first.")
 }
 tx.update(target,patch)
 })
}
export async function addMentor(address){
 await runTransaction(db,async tx=>{
 const target=ref('mentors',address)
 if((await tx.get(target)).exists())throw Error("Mentor already exists. Use the directory to manage access.")
 tx.set(target,{email:address,active:true})
 })
}
export async function provision(rows,progress){
 const teachers=[...new Set(rows.map(x=>x.mentor))]
 for(let i=0;i<teachers.length;i+=30){
 const emails=teachers.slice(i,i+30)
 const existing=(await getDocs(query(collection(db,'mentors'),where(documentId(),'in',emails)))).docs.map(x=>x.data())
 if(existing.some(m=>!m.active))throw Error("Roster includes a suspended mentor. Check assignments before importing.")
 const b=writeBatch(db)
 for(const email of emails)if(!existing.some(m=>m.email===email))b.set(ref('mentors',email),{email,active:true})
 await b.commit()
 }
 for(let i=0;i<rows.length;i+=120){
 const b=writeBatch(db)
 for(const r of rows.slice(i,i+120)){
 b.set(ref('registrations',r.id.toLowerCase()),{email:r.email},{merge:true})
 b.set(ref('students',r.email),{...r,nameKey:r.name.toLowerCase(),idKey:r.id.toLowerCase(),active:true})
 }
 await b.commit()
 progress(Math.min(rows.length,i+120)+' of '+rows.length+' assignments saved')
 if(i+120<rows.length)await new Promise(r=>setTimeout(r,600))
 }
}

export async function departmentRate(){
 const scores=collection(db,'completionScores')
 const [roster,totals,finished]=await Promise.all([
  getCountFromServer(query(collection(db,'students'),where('active','==',true),limit(10001))),
  getAggregateFromServer(scores,{scored:count(),points:sum('percent')}),
  getCountFromServer(query(scores,where('percent','==',100)))
 ])
 const total=roster.data().count
 if(total>10000)throw Error('More than 10,000 active students. Contact the administrator to extend reporting capacity.')
 return {total,...totals.data(),finished:finished.data().count}
}
