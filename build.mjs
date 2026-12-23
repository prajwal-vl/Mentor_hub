import {build} from 'esbuild'
import fs from 'node:fs'
import {parseEnv} from 'node:util'
const keys=['ADMIN_EMAIL','STUDENT_DOMAINS','MENTOR_DOMAINS','GOOGLE_CLIENT_ID','FIREBASE_API_KEY','FIREBASE_PROJECT_ID','FIREBASE_APP_ID']
const config=parseEnv(fs.readFileSync(process.argv.includes('--production')&&fs.existsSync('.env')?'.env':'.env.example','utf8'))
const values=Object.fromEntries(keys.map(k=>[k,config[k]?.trim()||'']))
const prod=process.argv.includes('--production')
if(prod&&Object.values(values).some(v=>!v))throw Error("Complete all seven settings in .env before deployment")
const domains=k=>values[k].toLowerCase().split(',').map(d=>d.trim())
const students=domains("STUDENT_DOMAINS"),mentors=domains("MENTOR_DOMAINS")
if([...students,...mentors].some(d=>!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d))||students.some(d=>mentors.includes(d)))throw Error('Check student and faculty domains. Use distinct domains.')
const admin=values.ADMIN_EMAIL.toLowerCase()
if(admin&&(!/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(admin)||!mentors.includes(admin.split('@')[1])))throw Error('Use a dedicated university staff email for ADMIN_EMAIL')
if(prod&&!values.GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com'))throw Error("Invalid OAuth client ID")
if(prod)fs.writeFileSync('firestore.rules',fs.readFileSync('rules.template','utf8').replaceAll('__ADMIN__',admin).replaceAll('__STUDENT__',JSON.stringify(students)).replaceAll('__MENTOR__',JSON.stringify(mentors)))
const outdir=prod?'release':'dist'
if(prod)fs.cpSync('dist',outdir,{recursive:true})
await build({entryPoints:['app.jsx','cloud.js'],bundle:true,format:'esm',minify:true,external:['/parse.mjs','/*.webp','/*.woff2','/cloud.js'],define:{CONFIGURATION:JSON.stringify(values)},outdir})
