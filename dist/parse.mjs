export function parse(raw,fallback=1){
 const text=raw.replace(/[|,;\t]+/g," ").replace(/[^\S\n]+/g," ")
 const num=text.match(/\bsem(?:ester)?\s*[:.#-]?\s*(VIII|VII|VI|IV|V|III|II|I|[1-8])\b/i)?.[1]?.toUpperCase()
 const sem=Number(num)||["","I","II","III","IV","V","VI","VII","VIII"].indexOf(num)
 const get=k=>text.match(new RegExp("\\b"+k+"\\s*[:=-]?\\s*(\\d(?:\\.\\d{1,3})?|10(?:\\.0+)?)\\b","i"))?.[1]||""
 const rows=[]
 const christ=/STATEMENT OF MARKS/i.test(text)&&/Grade Points? Average/i.test(text)
 if(christ){
 const lines=text.split('\n').map(x=>x.trim())
 const nameLine=x=>x&&/^[A-Z][A-Z0-9 &.,()/:+-]+$/.test(x)&&!/\b(?:MARKS|CREDITS|GRADE|CIA|ESE|TOTAL)\b/.test(x)
 for(let i=0;i<lines.length;i++){
 let m=lines[i].match(/^(\d{1,2})\s+(.*?)\s*(\d+|-)\s+(\d+|-)\s+(\d+|-|AB)\s+(\d+(?:\.\d+)?)\s+([A-Z]+\+*)$/)
 if(!m)continue
 let name=[nameLine(lines[i-1])?lines[i-1]:'',m[2].split(/\b(?:Theory|Practical|Project|Lab|Tutorial)\b|\s+(?=-\s+-)/)[0].trim(),nameLine(lines[i+1])?lines[i+1]:''].filter(Boolean).join(' ')
 if(!name)name='Subject '+m[1]
 rows.push({name,code:'',credits:m[6],marks:m[5]==='-'?'':m[5],max:m[3]==='-'?'':m[3],grade:m[7],status:['F','AB','RA','U'].includes(m[7])?'Backlog':'Passed'})
 }
 const sgpa=text.match(/Grade Points? Average\s*:\s*([\d.]+)/i)?.[1]||''
 return {sem:sem>0?sem:fallback,rows,sgpa,cgpa:sem===1?sgpa:get('CGPA'),printedCredits:text.match(/Total Credits Awarded\s*:\s*(\d+)/i)?.[1],printedMarks:text.match(/Total Marks[^\n]*\s(\d+)\s*$/im)?.[1]}
 }
 for(const l of text.split("\n")){
 const m=l.trim().match(/^(?:\d{1,2}[.)]?\s+)?([a-z]{2,10}[- ]?\d{2,6}[a-z0-9-]*)\s+(.+?)\s+((?:\d+(?:\.\d+)?\s+)*(?:A\+\+?|B\+|C\+|[OSABCDEFPUI]|AB|RA|FAIL|PASS)(?:\s+(?:\d+(?:\.\d+)?|PASS|FAIL|P|F))*)$/i)
 if(!m)continue
 let parts=m[3].toUpperCase().split(" "),grade=parts.find(p=>isNaN(+p)),nums=parts.slice(0,parts.indexOf(grade))
 rows.push({code:m[1].toUpperCase(),name:m[2],credits:+nums[0]<=12?nums[0]:"",marks:nums.length>1||+nums[0]>12?nums.at(-1):"",grade,status:parts.some(p=>["FAIL","F","RA","AB","U"].includes(p))?"Backlog":"Passed"})
 }
 return {sem:sem>0?sem:fallback,sgpa:get("SGPA"),cgpa:get("CGPA"),rows}
}
export async function readCard(file,progress){
 if(/\.(csv|txt)$/i.test(file.name))return file.text()
 let worker
 async function ocr(img){
 progress("Reading scan on this device…")
 const T=await import('/ocr.min.js').then(()=>window.Tesseract)
 worker??=await T.createWorker("eng",1,{workerPath:location.origin+"/ocr.worker.js",corePath:location.origin+"/core.wasm.js",langPath:location.origin,workerBlobURL:false})
 return (await worker.recognize(img)).data.text
 }
 try{
 if(!/\.pdf$/i.test(file.name))return await ocr(file)
 const pdf=await import('/pdf.mjs')
 pdf.GlobalWorkerOptions.workerSrc="/pdf.worker.mjs"
 const doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise
 let lines=[]
 for(let i=1;i<=doc.numPages;i++){
 progress("Reading page "+i+" of "+doc.numPages)
 const page=await doc.getPage(i), items=(await page.getTextContent()).items.filter(it=>it.str?.trim())
 if(items.length<6){
 const canvas=document.createElement("canvas"), viewport=page.getViewport({scale:2})
 canvas.width=viewport.width;canvas.height=viewport.height
 await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise
 lines.push(await ocr(canvas))
 }else{
 const groups=[]
 for(const it of items){
 let row=groups.find(r=>Math.abs(r.y-it.transform[5])<3)
 if(!row){row={y:it.transform[5],cells:[]};groups.push(row)}
 row.cells.push(it)
 }
 for(const row of groups.sort((a,b)=>b.y-a.y))lines.push(row.cells.sort((a,b)=>a.transform[4]-b.transform[4]).map(it=>it.str).join(" "))
 }
 }
 await doc.destroy()
 return lines.join("\n")
 }finally{await worker?.terminate()}
}
