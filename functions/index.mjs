import {initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {onDocumentWritten} from 'firebase-functions/v2/firestore'
import {recompute} from './recompute.mjs'

initializeApp()
const db=getFirestore()
const syncScore=event=>recompute(db,event.params.id)
const watch=collection=>onDocumentWritten({
 document:collection+'/{id}',region:'asia-south1',retry:true,maxInstances:10
},syncScore)
export const rosterCompletion=watch('students')
export const personalCompletion=watch('personal')
export const mentorCompletion=watch('faculty')
