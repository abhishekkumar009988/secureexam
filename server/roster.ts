import {ApiError,requireThat} from './exam-core';
export type Member={id:string;batch_id:string;name:string;roll:string;email:string;user_id:string|null;status:string;created_at:number;expires_at:number;claimed_at:number|null;attempt_id:string|null;exam_id:string;identity_key:string|null;email_key:string|null;approved_at:number|null};
export type Principal={userId:string;email:string;displayName?:string;authSource?:'student-session'};
export async function digestCode(code:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code.trim().toLowerCase()));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
export const currentExamSQL="COALESCE((SELECT json_extract(config,'$.examId') FROM exam_settings WHERE id='primary'),'primary')";
export async function currentExamId(db:D1Database){return(await db.prepare(`SELECT ${currentExamSQL} AS id`).first<{id:string}>())!.id}
export async function memberFor(db:D1Database,user:Principal,examId?:string){return db.prepare('SELECT * FROM enrollments WHERE user_id=? AND exam_id=?').bind(user.userId,examId||await currentExamId(db)).first<Member>()}
export async function identityKey(student:Record<string,string>){return digestCode(JSON.stringify([(student.university||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '),student.roll_number.normalize('NFKC').trim().toLowerCase()]))}
export const joinedSQL=`COALESCE((SELECT joined FROM exam_counts WHERE exam_id=${currentExamSQL}),0)`;
const limitSQL=`COALESCE((SELECT json_extract(config,'$.maxStudents') FROM exam_settings WHERE id='admission:'||${currentExamSQL}),(SELECT json_extract(config,'$.maxStudents') FROM exam_settings WHERE id='admission'),1000)`;
export const seatAvailableSQL=`${joinedSQL}<${limitSQL}`;
// Correlate seat checks to the enrollment being changed, never to the latest paper.
const memberSeatAvailableSQL=`COALESCE((SELECT joined FROM exam_counts WHERE exam_id=enrollments.exam_id),0)<COALESCE((SELECT json_extract(config,'$.maxStudents') FROM exam_settings WHERE id='admission:'||enrollments.exam_id),1000)`;
export const SHARED_BATCH_ID='shared-primary';
export async function ensureCounts(db:D1Database,id:string){
 await db.prepare("INSERT INTO exam_counts(exam_id,joined,pending,total) SELECT ?, (SELECT COUNT(*) FROM enrollments WHERE exam_id=? AND status='enrolled' AND user_id IS NOT NULL),(SELECT COUNT(*) FROM enrollments WHERE exam_id=? AND status='pending' AND user_id IS NOT NULL),(SELECT COUNT(*) FROM enrollments WHERE exam_id=?) WHERE NOT EXISTS(SELECT 1 FROM exam_counts WHERE exam_id=?)").bind(id,id,id,id,id).run();
}
export async function admissionStatus(db:D1Database,examId?:string){
 const id=examId||await currentExamId(db);
 const read=()=>db.prepare("SELECT (SELECT config FROM exam_settings WHERE id=? OR id='admission' ORDER BY CASE WHEN id=? THEN 0 ELSE 1 END LIMIT 1) AS config,c.joined,c.pending FROM exam_counts c WHERE c.exam_id=?").bind('admission:'+id,'admission:'+id,id).first<{config:string|null;joined:number;pending:number}>();
 let row=await read();if(!row){await ensureCounts(db,id);row=await read();}
 const cfg=row?.config?JSON.parse(row.config):{maxStudents:1000},joined=row?.joined||0,maxStudents=cfg.maxStudents||1000;
 return{examId:id,maxStudents,joined,pending:row?.pending||0,remaining:Math.max(0,maxStudents-joined),full:joined>=maxStudents,closed:cfg.closed===true};
}
export function admissionWriteForPublish(db:D1Database,n:number,user:Principal,now:number,examId:string){
 return db.prepare(`INSERT INTO exam_settings(id,config,questions,updated_at,updated_by) VALUES (?,CASE WHEN ?>=COALESCE((SELECT joined FROM exam_counts WHERE exam_id=?),0) THEN ? ELSE NULL END,'[]',?,?) ON CONFLICT(id) DO UPDATE SET config=excluded.config,updated_at=excluded.updated_at,updated_by=excluded.updated_by`).bind('admission:'+examId,n,examId,JSON.stringify({maxStudents:n}),now,user.userId);
}
export async function saveAdmission(db:D1Database,value:unknown,user:Principal,now:number,closed?:boolean,examId?:string){
 const n=Number(value);requireThat(Number.isInteger(n)&&n>=1&&n<=100000,'Enter a whole student count between 1 and 100000.');const id=examId||await currentExamId(db),prior=await admissionStatus(db,id);
 requireThat(n>=prior.joined,`Already ${prior.joined} students are approved for this test.`,409);
 try{await db.batch([admissionWriteForPublish(db,n,user,now,id),db.prepare("UPDATE exam_settings SET config=json_set(config,'$.closed',json(?)) WHERE id=?").bind(JSON.stringify(closed??prior.closed),'admission:'+id)])}catch(e){requireThat(n>=(await admissionStatus(db,id)).joined,'More students were approved. Refresh the count and retry.',409);throw e}
 return admissionStatus(db,id);
}
export async function joinSharedExam(db:D1Database,user:Principal,now:number,selectedExamId?:string){
 const examId=selectedExamId||await currentExamId(db),prior=await memberFor(db,user,examId);if(prior){requireThat(!['revoked','rejected'].includes(prior.status),'Your access needs invigilator review.',403);return prior}
 const admission=await admissionStatus(db,examId);requireThat(!admission.closed,'Joining is closed. Contact the invigilator.',409);
 requireThat(admission.pending<Math.max(2000,admission.maxStudents*3),'The waiting list is full. Ask the invigilator to review registrations.',429);
 const id=crypto.randomUUID(),hash=await digestCode(crypto.randomUUID());
 await db.batch([
 db.prepare('INSERT INTO invitation_batches(id,created_by,created_at,count) VALUES (?,?,?,0) ON CONFLICT(id) DO NOTHING').bind(SHARED_BATCH_ID,'shared-link',now),
 db.prepare(`INSERT INTO enrollments(id,batch_id,code_hash,name,roll,email,user_id,status,created_at,expires_at,claimed_at,exam_id) SELECT ?,?,?,?,'',?,?,'pending',?,?,?,? WHERE NOT COALESCE((SELECT json_extract(config,'$.closed') FROM exam_settings WHERE id=?),0) AND COALESCE((SELECT pending FROM exam_counts WHERE exam_id=?),0)<MAX(2000,COALESCE((SELECT json_extract(config,'$.maxStudents') FROM exam_settings WHERE id=?),1000)*3) ON CONFLICT(exam_id,user_id) DO NOTHING`).bind(id,SHARED_BATCH_ID,hash,String(user.displayName||'').slice(0,150),user.email.toLowerCase(),user.userId,now,now+30*86400000,now,examId,'admission:'+examId,examId,'admission:'+examId)
 ]);const joined=await memberFor(db,user,examId);requireThat(joined,'Joining changed or the waiting list filled. Refresh and contact your invigilator.',409);return joined;
}
export async function updatePendingDetails(db:D1Database,member:Member,student:Record<string,string>){
 requireThat(student.full_name&&student.roll_number&&student.email,'Name, roll number and email are required.');
 const key=await identityKey(student),email=student.email.toLowerCase();
 if(member.status!=='pending'){requireThat((member.identity_key?member.identity_key===key:member.roll.normalize('NFKC').trim().toLowerCase()===student.roll_number.normalize('NFKC').trim().toLowerCase())&&member.email.toLowerCase()===email,'Approved identity cannot be changed. Contact your invigilator.',409);return}
 await db.prepare("UPDATE enrollments SET name=?,roll=?,email=?,identity_key=?,email_key=? WHERE id=? AND status='pending'").bind(student.full_name,student.roll_number,email,key,email,member.id).run();
}
export async function approveMember(db:D1Database,id:string,admin:Principal,now:number){
 const m=await db.prepare('SELECT * FROM enrollments WHERE id=?').bind(id).first<Member>();requireThat(m,'Student not found.',404);
 requireThat(m.status==='pending'||m.status==='enrolled','Use restore for a revoked student; a rejected claim cannot be approved.',409);if(m.status==='enrolled')return m;
 requireThat(m.user_id&&m.roll&&m.name&&m.identity_key&&m.email_key,'Student must complete their details before approval.',409);
 const admission=await admissionStatus(db,m.exam_id);requireThat(!admission.full,'Student limit reached. Increase this test’s limit first.',409);
 const duplicate=await db.prepare("SELECT id FROM enrollments WHERE exam_id=? AND id!=? AND status IN ('enrolled','revoked') AND (identity_key=? OR email_key=?)").bind(m.exam_id,m.id,m.identity_key,m.email_key).first();requireThat(!duplicate,'This roll or email is already approved or blocked. Recover the original student instead of approving a second identity.',409);
 // Preserve pre-upgrade identities without a destructive backfill or silently releasing blocked rolls.
 const legacy=await db.prepare("SELECT roll,email FROM enrollments WHERE exam_id=? AND id!=? AND status IN ('enrolled','revoked') AND identity_key IS NULL").bind(m.exam_id,m.id).all<{roll:string;email:string}>();
 const normalize=(v:string)=>v.normalize('NFKC').trim().toLowerCase();requireThat(!legacy.results.some(r=>normalize(r.email)===normalize(m.email)||r.roll&&normalize(r.roll)===normalize(m.roll)),'An existing registration holds this roll or email. Recover that student instead.',409);
 try{await db.prepare(`UPDATE enrollments SET status='enrolled',approved_at=?,approved_by=? WHERE id=? AND status='pending' AND ${memberSeatAvailableSQL}`).bind(now,admin.userId,id).run()}catch{throw new ApiError(409,'Another registration already holds this verified roll or email. Recover the original student.')}
 const result=await db.prepare('SELECT * FROM enrollments WHERE id=?').bind(id).first<Member>();requireThat(result?.status==='enrolled','Student limit reached while approving. Refresh and retry.',409);return result;
}
export async function restoreMember(db:D1Database,id:string){
 const m=await db.prepare('SELECT * FROM enrollments WHERE id=?').bind(id).first<Member>();requireThat(m,'Student not found.',404);
 await db.prepare(`UPDATE enrollments SET status=CASE WHEN approved_at IS NULL AND attempt_id IS NULL THEN 'pending' ELSE 'enrolled' END WHERE id=? AND (status!='revoked' OR ${memberSeatAvailableSQL})`).bind(id).run();
 const row=await db.prepare('SELECT status FROM enrollments WHERE id=?').bind(id).first<{status:string}>();requireThat(row?.status!=='revoked','Increase the student limit before restoring this account.',409);
}
export async function createInvites(db:D1Database,data:any,user:Principal,now:number){
 requireThat(typeof data.batchId==='string'&&/^[a-zA-Z0-9-]{16,80}$/.test(data.batchId),'Invalid batch identifier.');requireThat(Array.isArray(data.rows)&&data.rows.length>=1&&data.rows.length<=1000,'Use between 1 and 1000 records.');
 requireThat(!await db.prepare('SELECT id FROM invitation_batches WHERE id=?').bind(data.batchId).first(),'This batch already exists.',409);
 const examId=await currentExamId(db),emails=new Set<string>(),rolls=new Set<string>();
 const entries=await Promise.all(data.rows.map(async(r:any,i:number)=>{const name=String(r.name||'').trim(),roll=String(r.roll||'').trim(),email=String(r.email||'').trim().toLowerCase();requireThat(name.length<=150&&roll.length<=100&&email.length<=150,`Row ${i+2}: details too long.`);if(email){requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)&&!emails.has(email),`Row ${i+2}: invalid or duplicate email.`);emails.add(email)}if(roll){requireThat(!rolls.has(roll.toLowerCase()),`Row ${i+2}: duplicate roll.`);rolls.add(roll.toLowerCase())}const code=crypto.randomUUID().replaceAll('-','');return{id:crypto.randomUUID(),batch_id:data.batchId,name,roll,email,code,code_hash:await digestCode(code),created_at:now,expires_at:now+30*86400000,exam_id:examId}}));
 try{await db.batch([db.prepare('INSERT INTO invitation_batches(id,created_by,created_at,count) VALUES(?,?,?,?)').bind(data.batchId,user.userId,now,entries.length),db.prepare("INSERT INTO enrollments(id,batch_id,code_hash,name,roll,email,status,created_at,expires_at,exam_id) SELECT json_extract(value,'$.id'),json_extract(value,'$.batch_id'),json_extract(value,'$.code_hash'),json_extract(value,'$.name'),json_extract(value,'$.roll'),json_extract(value,'$.email'),'invited',json_extract(value,'$.created_at'),json_extract(value,'$.expires_at'),json_extract(value,'$.exam_id') FROM json_each(?)").bind(JSON.stringify(entries.map(({code,...v})=>v)))]);}catch(e){if(await db.prepare('SELECT id FROM invitation_batches WHERE id=?').bind(data.batchId).first())throw new ApiError(409,'This batch already exists.');throw e}
 return entries.map(({code_hash,...v})=>v);
}
export async function claimInvite(db:D1Database,code:unknown,user:Principal,now:number){
 requireThat(typeof code==='string'&&/^[a-f0-9]{32}$/i.test(code.trim()),'Enter a valid invitation code.');const m=await db.prepare('SELECT * FROM enrollments WHERE code_hash=?').bind(await digestCode(code)).first<Member>();requireThat(m,'Invitation not found.',404);
 requireThat(m.exam_id===await currentExamId(db)&&m.status!=='revoked'&&(m.expires_at>now||m.user_id===user.userId),'Invitation unavailable. Contact the invigilator.',403);requireThat(!m.email||m.email.toLowerCase()===user.email.toLowerCase(),'Use the account email on this invitation.',403);requireThat(!m.user_id||m.user_id===user.userId,'Invitation already claimed.',409);
 const prior=await memberFor(db,user);requireThat(!prior||prior.id===m.id,'Use your existing registration.',409);
 try{await db.prepare("UPDATE enrollments SET user_id=?,status=CASE WHEN status='invited' THEN 'pending' ELSE status END,claimed_at=COALESCE(claimed_at,?) WHERE id=? AND (user_id IS NULL OR user_id=?)").bind(user.userId,now,m.id,user.userId).run()}catch{throw new ApiError(409,'This account already has a registration for this test.')}const claimed=await memberFor(db,user);requireThat(claimed?.id===m.id,'Invitation already claimed.',409);return claimed;
}
export async function listMembers(db:D1Database,url:URL){
 const offset=Math.max(0,Math.floor(Number(url.searchParams.get('offset'))||0)),limit=Math.max(1,Math.min(1000,Math.floor(Number(url.searchParams.get('limit'))||100))),examId=url.searchParams.get('examId')||await currentExamId(db),status=url.searchParams.get('status');
 requireThat(!status||['pending','enrolled','revoked','rejected','invited'].includes(status),'Invalid member status.');
 const admission=await admissionStatus(db,examId),args:any[]=status?[examId,status]:[examId];let condition='exam_id=?'+(status?' AND status=?':'');
 const total=status?(await db.prepare('SELECT COUNT(*) AS total FROM enrollments WHERE '+condition).bind(...args).first<{total:number}>())!:(await db.prepare('SELECT total FROM exam_counts WHERE exam_id=?').bind(examId).first<{total:number}>())!;
 const rank="CASE WHEN status='pending' THEN 0 ELSE 1 END",encoded=url.searchParams.get('cursor');
 let cursor:{rank:number;time:number;id:string}|null=null;
 if(encoded){let c;try{c=JSON.parse(atob(encoded));}catch{throw new ApiError(400,'Invalid roster cursor. Refresh the list.');}requireThat(c&&typeof c==='object'&&!Array.isArray(c)&&[0,1].includes(c.rank)&&Number.isSafeInteger(c.time)&&typeof c.id==='string'&&c.id.length<200&&c.examId===examId&&c.status===(status||''),'Invalid roster cursor. Refresh the list.');cursor=c;}
 let rows:Member[]=[];
 if(!encoded&&offset){rows=(await db.prepare('SELECT * FROM enrollments WHERE '+condition+' ORDER BY '+rank+',created_at DESC,id DESC LIMIT ? OFFSET ?').bind(...args,limit+1,offset).all<Member>()).results;}
 else{
  // Fix the status group, then seek on the indexed (created_at,id) pair. A broad
  // OR across groups forces SQLite to visit/sort the full cohort.
  for(let group=cursor?.rank||0;group<=1&&rows.length<=limit;group++){
   if(status&&(status==='pending'?0:1)!==group)continue;
   const seek=cursor&&cursor.rank===group;
   const found=await db.prepare('SELECT * FROM enrollments WHERE '+condition+' AND '+rank+'=?'+(seek?' AND (created_at,id)<(?,?)':'')+' ORDER BY created_at DESC,id DESC LIMIT ?').bind(...args,group,...(seek?[cursor!.time,cursor!.id]:[]),limit+1-rows.length).all<Member>();
   rows.push(...found.results);
  }
 }
 const members=rows.slice(0,limit),last=members[members.length-1],hasMore=rows.length>limit;
 return{members:members.map(({code_hash,...m}:any)=>m),total:total?.total||0,offset,limit,hasMore,nextCursor:hasMore&&last?btoa(JSON.stringify({rank:last.status==='pending'?0:1,time:last.created_at,id:last.id,examId,status:status||''})):null,admission};
}

// One bounded mutation and one audit record per verified batch. Uniqueness indexes
// and the transactional admission counter decide seats for every updated row.
export async function approveMembers(db:D1Database,ids:string[],examId:string,admin:Principal,now:number){
 await ensureCounts(db,examId);
 const selected=(await db.prepare('SELECT * FROM enrollments WHERE exam_id=? AND id IN (SELECT value FROM json_each(?))').bind(examId,JSON.stringify(ids)).all<Member>()).results;
 const legacy=(await db.prepare("SELECT roll,email FROM enrollments WHERE exam_id=? AND status IN ('enrolled','revoked') AND identity_key IS NULL").bind(examId).all<{roll:string;email:string}>()).results;
 const norm=(v:string)=>v.normalize('NFKC').trim().toLowerCase(),eligible=selected.filter(m=>m.status==='pending'&&m.user_id&&m.roll&&m.name&&m.identity_key&&m.email_key&&!legacy.some(r=>norm(r.email)===norm(m.email)||r.roll&&norm(r.roll)===norm(m.roll))).map(m=>m.id);
 await db.batch([
  db.prepare(`UPDATE OR IGNORE enrollments SET status='enrolled',approved_at=?,approved_by=? WHERE exam_id=? AND status='pending' AND id IN (SELECT value FROM json_each(?)) AND ${memberSeatAvailableSQL}`).bind(now,admin.userId,examId,JSON.stringify(eligible)),
  db.prepare("INSERT INTO admin_audit(id,user_id,action,attempt_id,reason,created_at) VALUES(?,?,'Reviewed student batch',?,?,?)").bind(crypto.randomUUID(),admin.userId,examId,JSON.stringify({verified:true,ids}),now)
 ]);
 const rows=(await db.prepare('SELECT id,status FROM enrollments WHERE exam_id=? AND id IN (SELECT value FROM json_each(?))').bind(examId,JSON.stringify(ids)).all<{id:string;status:string}>()).results,byId=new Map(rows.map(r=>[r.id,r.status]));
 return ids.map(id=>({id,approved:byId.get(id)==='enrolled',...(byId.get(id)==='enrolled'?{}:{error:byId.has(id)?'Not approved: check duplicate roll/email, completed details, access status and available seats.':'Student not found in this test.'})}));
}
