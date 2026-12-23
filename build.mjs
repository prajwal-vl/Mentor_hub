import {build} from 'esbuild'
import fs from 'node:fs'
import {parseEnv} from 'node:util'
const config=parseEnv(fs.readFileSync('.env','utf8'))
const allow=['ADMIN_EMAIL','STUDENT_DOMAINS','MENTOR_DOMAINS','GOOGLE_CLIENT_ID','GOOGLE_PROJECT_NUMBER','GOOGLE_API_KEY']
const values=Object.fromEntries(allow.map(k=>[k,config[k]?.trim()||'']))
if(process.argv.includes('--production')&&Object.values(values).some(v=>!v))throw Error("Complete .env before deployment")
await build({entryPoints:['app.jsx'],bundle:true,minify:true,external:['/parse.mjs','/*.webp','/*.woff2'],define:{CONFIGURATION:JSON.stringify(values)},outfile:'dist/app.js'})

