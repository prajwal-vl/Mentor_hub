import {completion} from './functions/score.mjs'
export {completion}

export function department(students){
 const active=students.filter(s=>s.active!==false)
 const scores=active.map(s=>completion(s).percent)
 return {total:scores.length,scored:scores.length,points:scores.reduce((sum,n)=>sum+n,0),finished:scores.filter(n=>n===100).length}
}
export function meanScore({points,total,scored,finished}){
 if(!total||scored!==total||finished>total)return null
 return finished===total?100:Math.min(99.9,Math.round(points*10/total)/10)
}
