// Only expired temporary credentials and unreferenced papers are removed.
// Attempts, answers, enrollment records and audit history are preserved.
export async function maintenance(db:D1Database,now:number){
 const results=await db.batch([
  db.prepare('DELETE FROM request_limits WHERE key IN (SELECT key FROM request_limits WHERE expires_at<? LIMIT 1000)').bind(now),
  db.prepare('DELETE FROM recovery_codes WHERE code_hash IN (SELECT code_hash FROM recovery_codes WHERE expires_at<? LIMIT 1000)').bind(now-86400000),
  db.prepare('DELETE FROM student_sessions WHERE token_hash IN (SELECT token_hash FROM student_sessions s WHERE expires_at<? AND NOT EXISTS(SELECT 1 FROM enrollments WHERE user_id=s.user_id) AND NOT EXISTS(SELECT 1 FROM attempts WHERE user_id=s.user_id) LIMIT 500)').bind(now)
 ]);
 const names=['expiredRequestLimits','expiredRecoveryCodes','orphanExpiredSessions'],removed:Record<string,number>={};
 results.forEach((r:any,i)=>removed[names[i]]=Number(r.meta?.changes??r.changes??0));
 const versions=(await db.prepare("SELECT id FROM paper_versions p WHERE created_at<? AND NOT EXISTS(SELECT 1 FROM attempts WHERE paper_id=p.id) AND NOT EXISTS(SELECT 1 FROM exam_settings WHERE json_extract(questions,'$.paperId')=p.id) ORDER BY created_at LIMIT 2").bind(now-90*86400000).all<{id:string}>()).results;
 for(const p of versions)await db.batch([
  db.prepare("DELETE FROM paper_questions WHERE paper_id=? AND NOT EXISTS(SELECT 1 FROM attempts WHERE paper_id=?) AND NOT EXISTS(SELECT 1 FROM exam_settings WHERE json_extract(questions,'$.paperId')=?)").bind(p.id,p.id,p.id),
  db.prepare("DELETE FROM paper_versions WHERE id=? AND NOT EXISTS(SELECT 1 FROM paper_questions WHERE paper_id=?) AND NOT EXISTS(SELECT 1 FROM attempts WHERE paper_id=?) AND NOT EXISTS(SELECT 1 FROM exam_settings WHERE json_extract(questions,'$.paperId')=?)").bind(p.id,p.id,p.id,p.id)
 ]);
 return{removed,paperVersionsReviewed:versions.length,historyPreserved:true,moreMayRemain:true};
}
