import {requireThat,validateStudent,type Config} from './exam-core';
import {digestCode,memberFor,admissionStatus,joinSharedExam,updatePendingDetails,identityKey,type Principal} from './roster';
const COOKIE='__Host-secureexam-student',LIFETIME=30*86400000;
type Session={token_hash:string;user_id:string;registration_key:string;student:string;created_at:number;expires_at:number};
function principal(row:Session):Principal{const s=JSON.parse(row.student);return{userId:row.user_id,email:s.email,displayName:s.full_name,authSource:'student-session'}}
export function sessionCookie(token:string,seconds=LIFETIME/1000){return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`}
function cookieToken(req:Request){return(req.headers.get('cookie')||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)}
export async function studentPrincipal(req:Request,db:D1Database,now:number){const token=cookieToken(req);if(!token||!/^[a-f0-9]{64}$/.test(token))return null;const row=await db.prepare('SELECT * FROM student_sessions WHERE token_hash=? AND expires_at>?').bind(await digestCode(token),now).first<Session>();return row?principal(row):null}
export async function rateLimit(db:D1Database,key:string,now:number,max:number,period=60000){
 const bucket=(await digestCode(key))+':'+Math.floor(now/period);const row=await db.prepare('INSERT INTO request_limits(key,hits,expires_at) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET hits=hits+1 RETURNING hits').bind(bucket,now+period).first<{hits:number}>();requireThat(row&&row.hits<=max,'Too many requests. Wait a minute and try again.',429);
 if(row.hits===1&&key.startsWith('registration-network:'))await db.prepare('DELETE FROM request_limits WHERE key IN (SELECT key FROM request_limits WHERE expires_at<? LIMIT 1000)').bind(now-period).run();
}
export async function registerStudentSession(db:D1Database,data:any,cfg:Config,now:number,existingUser:Principal|null=null){
 requireThat(data.consent===true,'Accept the rules before joining.');requireThat(typeof data.sessionToken==='string'&&/^[a-f0-9]{64}$/.test(data.sessionToken),'Reload to create a private session.');
 const token=data.sessionToken,hash=await digestCode(token),student=validateStudent(data.student,cfg);requireThat(student.full_name&&student.roll_number&&student.email,'Name, roll number and email are required.');student.email=student.email.toLowerCase();const key=await identityKey(student);
 let row=await db.prepare('SELECT * FROM student_sessions WHERE token_hash=?').bind(hash).first<Session>(),created=false;requireThat(!existingUser||row?.user_id===existingUser.userId,'This browser already belongs to a candidate. Use Sign out or Recover access.',409);
 if(row){requireThat(row.expires_at>now,'Device session expired. Use Recover access with your invigilator.',401);requireThat(row.registration_key===key,'Continue your original registration.',409)}
 else{
  const admission=await admissionStatus(db,cfg.examId);requireThat(!admission.closed,'Joining is closed. Contact your invigilator.',409);requireThat(admission.pending<Math.max(2000,admission.maxStudents*3),'Registrations are awaiting review. Contact your invigilator.',429);
  const inserted=await db.prepare('INSERT INTO student_sessions(token_hash,user_id,registration_key,student,created_at,expires_at) VALUES(?,?,?,?,?,?) ON CONFLICT(token_hash) DO NOTHING RETURNING user_id').bind(hash,'candidate-'+crypto.randomUUID(),key,JSON.stringify(student),now,now+LIFETIME).first();created=!!inserted;
  row=(await db.prepare('SELECT * FROM student_sessions WHERE token_hash=?').bind(hash).first<Session>())!;
 }
 requireThat(row.registration_key===key,'This session belongs to another registration.',409);
 const user=principal(row);try{const member=await joinSharedExam(db,user,now,cfg.examId);await updatePendingDetails(db,member,student)}catch(error){if(created)await db.prepare('DELETE FROM student_sessions WHERE token_hash=? AND NOT EXISTS(SELECT 1 FROM enrollments WHERE user_id=?)').bind(hash,user.userId).run();throw error}
 return{user,member:(await memberFor(db,user,cfg.examId))!,cookie:sessionCookie(token,Math.max(0,Math.floor((row.expires_at-now)/1000)))};
}
export async function issueRecovery(db:D1Database,userId:string,admin:Principal,now:number){
 requireThat(await db.prepare('SELECT user_id FROM student_sessions WHERE user_id=?').bind(userId).first(),'This candidate uses institutional sign-in; use that account’s recovery.',409);
 const code=crypto.randomUUID().replaceAll('-','');await db.batch([db.prepare('DELETE FROM recovery_codes WHERE user_id=? OR expires_at<?').bind(userId,now),db.prepare('INSERT INTO recovery_codes(code_hash,user_id,expires_at,created_by) VALUES(?,?,?,?)').bind(await digestCode(code),userId,now+15*60000,admin.userId)]);return{code,expiresAt:now+15*60000};
}
export async function recoverSession(db:D1Database,data:any,now:number){
 requireThat(typeof data.code==='string'&&/^[a-f0-9]{32}$/i.test(data.code.trim()),'Enter the recovery code from your invigilator.');requireThat(typeof data.sessionToken==='string'&&/^[a-f0-9]{64}$/.test(data.sessionToken),'Reload to create a private session.');
 const hash=await digestCode(data.code),tokenHash=await digestCode(data.sessionToken),r=await db.prepare('SELECT user_id,consumed_at FROM recovery_codes WHERE code_hash=? AND expires_at>?').bind(hash,now).first<{user_id:string;consumed_at:number|null}>();requireThat(r,'Recovery code is expired or already used. Ask for a new code.',403);
 if(r.consumed_at!==null){requireThat(await db.prepare('SELECT user_id FROM student_sessions WHERE user_id=? AND token_hash=? AND expires_at>?').bind(r.user_id,tokenHash,now).first(),'Recovery code is expired or already used. Ask for a new code.',403);return{cookie:sessionCookie(data.sessionToken),userId:r.user_id}}
 await db.batch([
 db.prepare('UPDATE student_sessions SET token_hash=?,expires_at=? WHERE user_id=? AND EXISTS(SELECT 1 FROM recovery_codes WHERE code_hash=? AND expires_at>? AND consumed_at IS NULL)').bind(tokenHash,now+LIFETIME,r.user_id,hash,now),
 db.prepare('UPDATE recovery_codes SET consumed_at=? WHERE code_hash=? AND consumed_at IS NULL AND EXISTS(SELECT 1 FROM student_sessions WHERE user_id=? AND token_hash=?)').bind(now,hash,r.user_id,tokenHash),
 db.prepare("UPDATE attempts SET client_id=NULL,lease_until=0,status=CASE WHEN status='active' THEN 'warning' ELSE status END WHERE user_id=? AND EXISTS(SELECT 1 FROM student_sessions WHERE user_id=? AND token_hash=?)").bind(r.user_id,r.user_id,tokenHash)
 ]);
 requireThat(await db.prepare('SELECT user_id FROM student_sessions WHERE user_id=? AND token_hash=?').bind(r.user_id,tokenHash).first(),'This code was used by another recovery request.',409);return{cookie:sessionCookie(data.sessionToken),userId:r.user_id};
}
export async function logoutStudent(db:D1Database,user:Principal,now:number){
 await db.batch([db.prepare('UPDATE student_sessions SET expires_at=? WHERE user_id=?').bind(now,user.userId),db.prepare("UPDATE attempts SET client_id=NULL,lease_until=0,status=CASE WHEN status='active' THEN 'warning' ELSE status END WHERE user_id=? AND status!='submitted'").bind(user.userId)]);return sessionCookie('',0);
}
