// One-time operator tool for a pre-existing roster. Does not change assignments.
import {initializeApp} from 'firebase-admin/app'
import {getFirestore,FieldPath} from 'firebase-admin/firestore'
import {recompute} from './recompute.mjs'
const projectId=process.argv[2]
if(!projectId||projectId!==process.env.FIREBASE_PROJECT_ID)throw Error('Use node --env-file=.env functions/backfill.mjs PROJECT_ID matching your .env')
const db=getFirestore(initializeApp({projectId}))
let cursor,processed=0
while(true){
 let q=db.collection('students').orderBy(FieldPath.documentId()).limit(100)
 if(cursor)q=q.startAfter(cursor)
 const page=await q.get()
 if(page.empty)break
 for(let i=0;i<page.size;i+=5){
  await Promise.all(page.docs.slice(i,i+5).map(row=>recompute(db,row.id)))
 }
 cursor=page.docs.at(-1)
 processed+=page.size
 console.log(processed+' roster records processed')
}
