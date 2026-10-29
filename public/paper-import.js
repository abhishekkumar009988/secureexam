'use strict';
// Local paper extraction. Only reviewed MCQs are sent to the exam API.
window.PaperImport = (() => {
 const MAX_FILE=10*1024*1024, MAX_TOTAL=20*1024*1024, MAX_TEXT=8*1024*1024;
 const sample='1. What is 20% of 250?\nA) 25\nB) 40\nC) 50\nD) 75\nAnswer: C\n\n2. Which number comes next: 2, 4, 6, 8?\nA) 9\nB) 10\nC) 11\nD) 12\nAnswer: B';
 function answerIndex(value){const m=String(value).trim().match(/^(?:option\s*)?\(?([A-D1-4])\)?[.)]?$/i);return m?(/[1-4]/.test(m[1])?Number(m[1])-1:'ABCD'.indexOf(m[1].toUpperCase())):null}
 function analyzeText(input,{source='',strict=false}={}){
  let text=String(input).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/[\u00a0\u2007\u202f]/g,' ').replace(/[\u200b\u00ad]/g,'').trim();
  if(!text||text.length>MAX_TEXT)throw new Error('Paste a paper between 1 and 8,388,608 characters.');
  if(/^[\[{]/.test(text)){const questions=window.QuestionTools.parseQuestions(text,'json');return{questions,skipped:[],warnings:[],keys:new Map(),detected:questions.length}}
  if(/^(question|text)\s*,/i.test(text)){const questions=window.QuestionTools.parseQuestions(text,'csv');return{questions,skipped:[],warnings:[],keys:new Map(),detected:questions.length}}
  const keys=new Map(),keyConflicts=new Set(),questions=[],skipped=[],warnings=[];let q=null,option=-1,explanation=false,keyMode=false,detected=0,category='General';
  const issue=(number,reason,question='')=>{if(strict)throw new Error('Question '+number+': '+reason);skipped.push({number,reason,text:question,source})};
  const putKey=(number,value)=>{if(keys.has(number)&&keys.get(number)!==value){keyConflicts.add(number);if(strict)throw new Error('Conflicting answer key for question '+number+'.')}keys.set(number,value)};
  function keyPairs(line){
   const normalized=line.replace(/\b(?:Q(?:uestion)?\.?\s*(?:No\.?)?\s*)/gi,'').trim(),matches=[...normalized.matchAll(/(?:^|[\s,;|])([0-9]+)\s*(?:[.):=\-]\s*|\s+|(?=\())\(?([A-D1-4])\)?[.)]?(?=$|[\s,;|])/gi)];
   if(!matches.length||normalized.replace(/(?:^|[\s,;|])([0-9]+)\s*(?:[.):=\-]\s*|\s+|(?=\())\(?([A-D1-4])\)?[.)]?(?=$|[\s,;|])/gi,'').replace(/[\s,;|]/g,''))return false;
   for(const m of matches)putKey(Number(m[1]),answerIndex(m[2]));return true;
  }
  const finish=()=>{if(!q)return;detected++;const problem=q.errors[0]||(!q.text.trim()?'question text was not found.':q.options.length!==4||q.options.some(v=>!v?.trim())?'four complete options A–D (or 1–4) were not found.':new Set(q.options.map(x=>x.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase())).size!==4?'options must be different.':q.text.length>3000||q.options.some(x=>x.length>1000)?'text is too long; check PDF line breaks.':null);
   if(problem)issue(q.number,problem,q.text);else questions.push({number:q.number,text:q.text.trim(),options:q.options.map(x=>x.trim()),correct:q.correct,explanation:q.explanation,category:q.category,difficulty:'Medium',source});q=null;option=-1;explanation=false;
  };
  // Split labelled options even when PDF extraction puts all four on one line.
  text=text.replace(/([^\n])\s+(\(?[A-Da-d][.)]\s+)/g,'$1\n$2').replace(/([^\n])\s+(\([1-4]\)\s+)/g,'$1\n$2');
  const lines=text.split('\n').map(line=>line.trim()).filter(Boolean);
  for(let i=0;i<lines.length;i++){
   const line=lines[i].trim();if(!line||/^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line))continue;
   const heading=line.match(/^(?:answer\s*key|answers(?:\s+key)?|उत्तर\s*कुंजी|सही\s*उत्तर)\s*[:\-]?\s*(.*)$/i);
   if(heading){finish();keyMode=true;if(heading[1]&&!keyPairs(heading[1]))warnings.push('Answer-key heading contains unread text: '+heading[1].slice(0,120));continue}
   // Two-row answer tables: Q 1 2 3 / Ans B C A (also plain numeric rows).
   if(keyMode){
    // PDF table cells may be extracted column-by-column: Q1, newline, C.
    const single=line.match(/^(?:Q(?:uestion)?\.?\s*)?(\d+)[.)]?$/i),nextLine=lines[i+1]||'';
    if(single&&answerIndex(nextLine)!==null){putKey(Number(single[1]),answerIndex(nextLine));i++;continue}
    const nums=line.replace(/\bq(?:uestion)?\.?\s*(?:no\.?)?\s*[:|]?\s*(?=\d)/gi,'').trim().split(/[\s,;|]+/),next=nextLine.replace(/^(?:answers?|ans\.?)\s*[:|]?\s*/i,'').split(/[\s,;|]+/);
    if(nums.length>1&&nums.every(x=>/^\d+$/.test(x))&&next.length===nums.length&&next.every(x=>answerIndex(x)!==null)){nums.forEach((n,j)=>putKey(Number(n),answerIndex(next[j])));i++;continue}
   }
   if(/^(?:quantitative aptitude|logical reasoning|verbal ability|numerical ability|general (?:knowledge|english|awareness)|section\s+[A-Z0-9]+\s*[:.-]\s*[^?]+)$/i.test(line)){finish();category=line;continue}
   if((keyMode||q?.options.length===4)&&keyPairs(line)){finish();keyMode=true;continue}
   const answer=line.match(/^(?:correct\s*(?:answer|option)|answer|ans\.?|उत्तर)\s*[:=\-]\s*(.+)$/i);
   if(answer&&q){const raw=answer[1].trim(),label=raw.match(/^(?:option\s*)?(\(?[A-D1-4]\)?)(?:[.)]|\s|$)/i),value=label?answerIndex(label[1]):q.options.findIndex(o=>o.trim().toLowerCase()===raw.toLowerCase());if(value===null||value<0){warnings.push('Question '+q.number+': answer could not be matched; select it in review.')}else if(q.correct!==null&&q.correct!==value)q.errors.push('conflicting inline answer keys.');else q.correct=value;option=-1;continue}
   const exp=line.match(/^(?:explanation|solution)\s*:\s*(.*)$/i);if(exp&&q){explanation=true;q.explanation=exp[1];option=-1;continue}
   const opt=line.match(/^\(?([A-D])\s*[.):]\s*(.+)$/i)||line.match(/^\(([1-4])\)\s*(.+)$/);
   if(opt&&q){const index=answerIndex(opt[1]);if(index!==q.options.length)q.errors.push('options are missing, repeated or out of order.');q.options[index]=opt[2];option=index;explanation=false;continue}
   const start=line.match(/^(?:(?:Q(?:uestion)?\.?|प्रश्न)\s*)?(\d+)\s*[.):\-]\s*(.+)$/i)||line.match(/^(?:Q(?:uestion)?\.?|प्रश्न)\s*(\d+)\s+(.+)$/i);
   if(start){finish();keyMode=false;q={number:Number(start[1]),text:start[2],options:[],correct:null,explanation:'',errors:[],category};continue}
   if(q){if(explanation)q.explanation+=' '+line;else if(option>=0)q.options[option]+=' '+line;else q.text+=' '+line}
  }
  finish();
  const counts=new Map();questions.forEach(q=>counts.set(q.number,(counts.get(q.number)||0)+1));
  const valid=[],texts=new Set();for(const item of questions){const fingerprint=item.text.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();if(texts.has(fingerprint)){issue(item.number,'duplicate question text; keep one verified copy.',item.text);continue}texts.add(fingerprint);if(counts.get(item.number)>1){issue(item.number,'duplicate question number in this file; separate or renumber sections.',item.text);continue}if(keyConflicts.has(item.number)){issue(item.number,'conflicting answer key entries.',item.text);continue}if(keys.has(item.number)){if(item.correct!==null&&item.correct!==keys.get(item.number)){issue(item.number,'inline answer and answer key disagree.',item.text);continue}item.correct=keys.get(item.number)}valid.push({...item,id:valid.length})}
  const known=new Set([...questions,...skipped].map(q=>q.number));for(const number of keys.keys())if(!known.has(number)&&detected){if(strict)throw new Error('Answer key refers to missing question '+number+'.');warnings.push('Answer key '+number+' has no matching question in '+(source||'this paper')+'.')}
  if(detected>1000)throw new Error('Maximum 1000 questions per test. Split this paper into separate tests.');
  if(!detected&&!keys.size)throw new Error('No numbered MCQs found. Upload a readable paper with question numbers and four options, or paste its text.');
  return{questions:valid,skipped,warnings,keys,keyConflicts,detected,source};
 }
 function parseText(input){const r=analyzeText(input,{strict:true});if(!r.questions.length)throw new Error('No numbered MCQs found.');return r.questions}
 let pdfLibrary;
 async function pdfText(bytes,onWarning=()=>{}){
  const lib=pdfLibrary||(pdfLibrary=await import('/vendor/pdf.min.mjs'));
  lib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs';
  const task=lib.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true});
  let doc;try{doc=await task.promise;if(doc.numPages>300)throw new Error('Use a PDF with at most 300 pages.');const pages=[];let chars=0;for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i),content=await page.getTextContent();let text='',lastY=null;for(const item of content.items){if(typeof item.str!=='string')continue;const y=item.transform?.[5];if(lastY!==null&&Math.abs(y-lastY)>3)text+='\n';text+=item.str+(item.hasEOL?'\n':' ');lastY=y}if(!text.trim()){onWarning('PDF page '+i+' has no readable text; check it for scanned questions or an image answer key.');page.cleanup();continue}pages.push(text);chars+=text.length+1;if(chars>MAX_TEXT)throw new Error('PDF text is too large. Split the paper.');page.cleanup()}if(!pages.length)throw new Error('PDF has no readable text. Scanned/photo PDFs need OCR first; paste their question text or upload a text-based PDF.');return pages.join('\n')}catch(e){if(e.name==='PasswordException')throw new Error('Unlock the password-protected PDF before uploading.');throw e}finally{await task.destroy()}
 }
 function boundedEntry(entry,remaining){return new Promise((resolve,reject)=>{let size=0,chunks=[],done=false;const stream=entry.internalStream('uint8array');stream.on('data',chunk=>{if(done)return;size+=chunk.length;if(size>remaining){done=true;stream.pause();reject(new Error('ZIP expands beyond the 20 MB limit.'));return}chunks.push(chunk)}).on('error',e=>{if(!done){done=true;reject(e)}}).on('end',()=>{if(done)return;done=true;const result=new Uint8Array(size);let at=0;for(const c of chunks){result.set(c,at);at+=c.length}resolve(result)}).resume()})}
 async function readFiles(files,onProgress=()=>{}){
  const entries=[];let total=0;
  for(const file of Array.from(files)){
   if(file.size>MAX_FILE)throw new Error(file.name+': maximum file size is 10 MB.');
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(/\.zip$/i.test(file.name)){
    let zip;try{zip=await window.JSZip.loadAsync(bytes)}catch{throw new Error('This ZIP could not be read. Use an unencrypted ZIP containing PDF, TXT, CSV or JSON.');}
    const list=Object.values(zip.files).filter(e=>!e.dir&&!e.name.startsWith('__MACOSX/')&&!/(^|\/)\.[^/]+$/.test(e.name));
    if(list.length>50)throw new Error('Put at most 50 files in the ZIP.');
    for(const entry of list){if(!/\.(pdf|txt|csv|json)$/i.test(entry.name))throw new Error(entry.name+': ZIP supports PDF, TXT, CSV and JSON only.');if((entry._data?.uncompressedSize||0)>MAX_TOTAL-total)throw new Error('ZIP expands beyond the 20 MB limit.');const data=await boundedEntry(entry,MAX_TOTAL-total);total+=data.length;entries.push({name:entry.name,bytes:data})}
   }else{if(!/\.(pdf|txt|csv|json)$/i.test(file.name))throw new Error('Upload PDF, ZIP, TXT, CSV or JSON.');total+=bytes.length;entries.push({name:file.name,bytes})}
   if(total>MAX_TOTAL||entries.length>50)throw new Error('Use at most 50 files, 20 MB total.');
  }
  const documents=[],warnings=[],skipped=[];let textTotal=0;
  for(let i=0;i<entries.length;i++){const e=entries[i];onProgress('Reading '+e.name+' ('+(i+1)+'/'+entries.length+')');try{const text=/\.pdf$/i.test(e.name)?await pdfText(e.bytes,w=>warnings.push(e.name+': '+w)):new TextDecoder().decode(e.bytes);textTotal+=text.length;if(textTotal>MAX_TEXT)throw new Error('Combined text is too large. Split this paper.');const r=analyzeText(text,{source:e.name});documents.push(r);warnings.push(...r.warnings);skipped.push(...r.skipped)}catch(error){warnings.push(e.name+': '+error.message);skipped.push({source:e.name,number:null,reason:error.message,text:''})}}
  let questions=documents.flatMap(d=>d.questions),detected=documents.reduce((n,d)=>n+d.detected,0);
  // Parse papers independently. A key at the end of file one must not swallow file two.
  const externalKeys=documents.filter(d=>!d.detected&&d.keys.size),byNumber=new Map();questions.forEach(q=>{const a=byNumber.get(q.number)||[];a.push(q);byNumber.set(q.number,a)});
  for(const d of externalKeys)for(const [number,value] of d.keys){const matches=byNumber.get(number)||[];if(matches.length!==1){warnings.push(d.source+': answer '+number+' matches '+matches.length+' questions; select the answer in review.');continue}const q=matches[0];if(d.keyConflicts.has(number)||q.correct!==null&&q.correct!==value){q.correct=null;q.keyConflict=true;warnings.push(d.source+': conflicting answer for '+number+'; select the verified answer.')}else if(!q.keyConflict)q.correct=value}
  if(detected>1000||questions.length>1000)throw new Error('Maximum 1000 questions per test. Split the paper.');
  if(!questions.length)throw new Error('No usable questions were found. '+(skipped[0]?.reason||warnings[0]||'Use the example format.'));
  questions=questions.map((q,i)=>({...q,id:i}));return{questions,names:entries.map(e=>e.name),skipped,warnings,detected};
 }

 function numberWarnings(qs){const nums=qs.map(q=>q.number).filter(Number.isInteger);if(!nums.length)return[];const seen=new Set(nums),min=Math.min(...nums),max=Math.max(...nums),missing=[];for(let n=1;n<=Math.min(max,10000)&&missing.length<20;n++)if(!seen.has(n))missing.push(n);return missing.length?['Numbering gap: source question '+missing.join(', ')+(max>10000?' (additional numbers may be missing)':'')+' was not found. Confirm this is an intentional subset before continuing.']:min!==1?['Source numbering starts at '+min+'. Confirm the first questions are not missing.']:[]}
 return{sample,parseText,analyzeText,readFiles,pdfText,numberWarnings};
})();
