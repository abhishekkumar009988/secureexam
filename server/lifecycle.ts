import {ApiError} from './exam-core';
// Bounded, resumable grading. A student request only finalizes that student's attempt.
// Aggregate saved answers, rather than expanding every unanswered question.
export async function finalizeExpired(db:D1Database,now:number,userId?:string,attemptId?:string,examId?:string){
 const filter=(userId?' AND a.user_id=?':'')+(attemptId?' AND a.id=?':'')+(examId?' AND a.exam_id=?':'');
 const args=[now,...(userId?[userId]:[]),...(attemptId?[attemptId]:[]),...(examId?[examId]:[])];
 await db.prepare(`WITH due AS (
 SELECT a.* FROM attempts a WHERE (a.status='grading' OR (a.deadline<=? AND a.status!='submitted')) ${filter} ORDER BY a.deadline,a.id LIMIT 25
 ), scores AS (
 SELECT a.id,a.config,a.penalty,CASE WHEN a.status='blocked' OR (a.violations-a.acknowledged>=COALESCE(json_extract(a.config,'$.limit'),3) AND json_extract(a.config,'$.limitAction')!='Warn only') THEN 1 ELSE 0 END AS needs_review,json_array_length(a.questions) AS n,
 SUM(CASE WHEN ans.value=CASE WHEN a.answer_key IS NOT NULL THEN CAST(substr(a.answer_key,ans.question+1,1) AS INTEGER) ELSE json_extract(a.questions,'$['||ans.question||'].correct') END THEN 1 ELSE 0 END) AS correct,
 SUM(CASE WHEN ans.value IS NOT NULL AND ans.value!=CASE WHEN a.answer_key IS NOT NULL THEN CAST(substr(a.answer_key,ans.question+1,1) AS INTEGER) ELSE json_extract(a.questions,'$['||ans.question||'].correct') END THEN 1 ELSE 0 END) AS wrong
 FROM due a LEFT JOIN answers ans ON ans.attempt_id=a.id GROUP BY a.id
 ), raw AS (SELECT *,n*json_extract(config,'$.marks') AS total,MAX(0,correct*json_extract(config,'$.marks')-wrong*json_extract(config,'$.negative')) AS raw_score FROM scores),
 marked AS (SELECT *,ROUND(MAX(0,raw_score-penalty),2) AS score FROM raw),
 results AS (SELECT id,json_object('correct',correct,'wrong',wrong,'unattempted',n-correct-wrong,'rawScore',ROUND(raw_score,2),'penalty',penalty,'score',score,'total',total,'percent',ROUND(score/total*100,2),'passed',json(CASE WHEN ROUND(score/total*100,2)>=json_extract(config,'$.pass') THEN 'true' ELSE 'false' END),'securityReviewRequired',json(CASE WHEN needs_review=1 THEN 'true' ELSE 'false' END),'serverGraded',json('true'),'sample',json('false')) AS result FROM marked)
 UPDATE attempts SET status='submitted',result=(SELECT result FROM results WHERE results.id=attempts.id),submitted_at=?,client_id=NULL,lease_until=0 WHERE id IN (SELECT id FROM results)`).bind(...args,now).run();
}
export async function pendingGrades(db:D1Database,now:number,examId?:string){return (await db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE (status='grading' OR (deadline<=? AND status!='submitted'))"+(examId?' AND exam_id=?':'')).bind(now,...(examId?[examId]:[])).first<{n:number}>())!.n;}
export function pageRequest(url:URL,now:number){
 const limit=Math.max(1,Math.min(500,Math.floor(Number(url.searchParams.get('limit'))||100))),asOf=Math.min(now,Math.max(0,Number(url.searchParams.get('asOf'))||now));
 let cursor:{t:number;id:string}|null=null;try{const text=url.searchParams.get('cursor');if(text){const v=JSON.parse(atob(text));if(!Number.isSafeInteger(v.t)||typeof v.id!=='string'||!v.id.length||v.id.length>200)throw new Error('Invalid cursor');cursor=v}}catch{throw new ApiError(400,'Invalid report cursor. Refresh this report and retry.');}
 return{limit,asOf,cursor};
}
export function pageMeta(rows:any[],total:number,p:ReturnType<typeof pageRequest>,timeKey:string){const more=rows.length>p.limit,items=rows.slice(0,p.limit),last=items[items.length-1];return{items,total,limit:p.limit,asOf:p.asOf,hasMore:more,nextCursor:more&&last?btoa(JSON.stringify({t:last[timeKey],id:last.id})):null}}
