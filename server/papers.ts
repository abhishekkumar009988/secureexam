import {requireThat,type Question,type Config} from './exam-core';

// Content-addressed, immutable papers. Attempts store only their shuffled order/key.
export async function paperWrites(db:D1Database,questions:Question[],now:number){
 const encoded=JSON.stringify(questions),digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(encoded));
 const id=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
 const statements:D1PreparedStatement[]=[db.prepare('INSERT INTO paper_versions(id,created_at,count) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING').bind(id,now,questions.length)];
 // Keep every bound value well below D1's 2 MB row/string ceiling.
 let chunk:any[]=[],size=0;
 const flush=()=>{if(!chunk.length)return;statements.push(db.prepare("INSERT INTO paper_questions(paper_id,question,content) SELECT ?,json_extract(value,'$.i'),json_extract(value,'$.content') FROM json_each(?) WHERE true ON CONFLICT(paper_id,question) DO NOTHING").bind(id,JSON.stringify(chunk)));chunk=[];size=0;};
 questions.forEach((q,i)=>{const content=JSON.stringify(q);if(size+content.length>100000)flush();chunk.push({i,content});size+=content.length;});flush();
 return{id,reference:JSON.stringify({paperId:id}),statements};
}
export async function readPaper(db:D1Database,stored:string):Promise<Question[]>{
 const value=JSON.parse(stored);if(Array.isArray(value))return value;
 requireThat(value&&typeof value.paperId==='string','Paper reference is invalid.',503);
 return (await db.prepare('SELECT content FROM paper_questions WHERE paper_id=? ORDER BY question').bind(value.paperId).all<{content:string}>()).results.map(r=>JSON.parse(r.content));
}
const OPTION_ORDERS=['0123','0132','0213','0231','0312','0321','1023','1032','1203','1230','1302','1320','2013','2031','2103','2130','2301','2310','3012','3021','3102','3120','3201','3210'];
function shuffled<T>(input:T[]){const a=[...input];for(let i=a.length-1;i>0;i--){const b=new Uint32Array(1);crypto.getRandomValues(b);const j=b[0]%(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
export function paperOrder(qs:Question[],cfg:Config){
 const sources=Array.from({length:cfg.count},(_,i)=>i),order=cfg.shuffleQuestions!==false?shuffled(sources):sources;
 return order.map(source=>{const q=qs[source],dependent=/\b(above|below|both\s+[a-d]|option[s]?\s+[a-d]|[a-d]\s*(?:and|or|&)\s*[a-d]|(?:only|either|neither)\s+[a-d])\b/i.test(q.text+' '+q.options.join(' '));const options=cfg.shuffleOptions!==false&&!dependent?shuffled([0,1,2,3]):[0,1,2,3];return[source,OPTION_ORDERS.indexOf(options.join('')),options.indexOf(q.correct)];});
}
export async function attemptQuestions(db:D1Database,a:{questions:string;paper_id?:string|null}):Promise<Question[]>{
 if(!a.paper_id)return JSON.parse(a.questions);
 const source=await readPaper(db,JSON.stringify({paperId:a.paper_id}));
 return JSON.parse(a.questions).map((entry:any,id:number)=>{const compact=Array.isArray(entry),q=source[compact?entry[0]:entry.source];requireThat(q,'The saved paper is unavailable. Contact the invigilator.',503);return{...q,id,options:(compact?OPTION_ORDERS[entry[1]].split('').map(Number):entry.order).map((n:number)=>q.options[n]),correct:compact?entry[2]:entry.correct};});
}
