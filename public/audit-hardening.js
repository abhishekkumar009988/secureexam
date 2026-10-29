'use strict';
// Independent editor drafts; one retry keeps the same draft and publication IDs.
setup.draftId=sessionStorage.getItem('secureexam-draft-id')||secureId();
sessionStorage.setItem('secureexam-draft-id',setup.draftId);
setup.draftRevision=0;
const auditedApi=api;
api=async function(path,options={}){
 const target=path.split('?')[0],edit=['bank','draft','configuration','bootstrap'].includes(target);
 if(edit){options={...options,headers:{...options.headers,'X-Exam-Draft':'draft:'+setup.draftId}};if(target==='draft'){const data=JSON.parse(options.body||'{}');data.revision=setup.draftRevision;options.body=JSON.stringify(data);}}
 const selected=['admin/grade-due','admin/release-results'].includes(target)?(reliability.examFilter==='all'?null:reliability.examFilter||real.selectedExamId||real.publishedConfig?.examId):(real.selectedExamId||real.publishedConfig?.examId);
 if(selected&&['admin/grade-due','admin/release-results','admin/roster-match'].includes(target)&&!path.includes('examId='))path+=(path.includes('?')?'&':'?')+'examId='+encodeURIComponent(selected);
 try{const result=await auditedApi(path,options);if(['bank','draft','configuration'].includes(target)&&Number.isSafeInteger(result.revision))setup.draftRevision=result.revision;return result;}
 catch(e){if(e.status===429){e.message+=' Retry in '+(e.retryAfterSeconds||60)+' seconds. Your saved test is unchanged.';}throw e;}
};

// Render only 25 imported questions per review page, even for a 1,000-question paper.
setup.reviewPage=0;
const auditReview=questionReview;
questionReview=function(){const qs=setup.pending||getQuestions();setup.reviewPage=Math.max(0,Math.min(setup.reviewPage,Math.max(0,Math.ceil(qs.length/25)-1)));return auditReview();};
actions['review-paper-page']=el=>{setup.reviewPage=Math.max(0,setup.reviewPage+Number(el.dataset.dir));render();document.querySelector('.import-review')?.scrollIntoView({block:'start'});};

// Results remain server-controlled. A common closing time is required for After Exam.
const auditedDetails=detailsStep;
detailsStep=function(){return auditedDetails().replace('<div class="setup-info mt24">',`<label class="mt24">Show students their result<select id="result-policy"><option ${state.exam.result==='After Submit'?'selected':''}>After Submit</option><option ${state.exam.result==='After Exam'?'selected':''}>After Exam</option><option ${state.exam.result==='Manual release'?'selected':''}>Manual release</option></select></label><p class="footer-note">After Exam requires a closing time. Manual release is controlled from Results. Answer keys stay private.</p><div class="setup-info mt24">`);};
dashboardScreen=detailsStep;
document.addEventListener('change',e=>{if(e.target.id==='result-policy'){state.exam.result=e.target.value;studio.draft=paperPayload();save();}});
const auditedResults=resultsScreen;
resultsScreen=function(){return auditedResults()+`<section class="card pad mt24"><h3>Finish grading & release</h3><p class="muted mt16">Expired attempts are finalized in small batches. Saved answers and server deadlines decide the score.</p><p class="mt16" role="status" id="grading-progress">${real.gradingMessage||''}</p><div class="row wrap mt16">${btn('Finish pending grading','finish-grading','','refresh-cw')}${btn('Release this test’s scores','release-results','','send')}</div></section>`;};
async function drainGrades(){
 if(real.gradingPromise)return real.gradingPromise;
 const scope=reliability.examFilter||real.selectedExamId||real.publishedConfig?.examId;
 real.gradingPromise=(async()=>{let remaining;do{if(scope!==(reliability.examFilter||real.selectedExamId||real.publishedConfig?.examId))throw new Error('Selected test changed. Finish grading from that test’s Results page.');const r=await post('admin/grade-due',{});remaining=r.pendingGrades;real.gradingMessage=remaining?remaining+' expired attempts left to grade…':'All expired attempts graded.';const p=$('#grading-progress');if(p)p.textContent=real.gradingMessage;if(remaining)await new Promise(resolve=>setTimeout(resolve,150));}while(remaining);})().finally(()=>real.gradingPromise=null);
 return real.gradingPromise;
}
actions['finish-grading']=async()=>{try{await drainGrades();await loadAdmin(true);render();}catch(e){toast(e.message);}};
actions['release-results']=()=>{if(reliability.examFilter==='all'){toast('Select one test before releasing scores.');return;}reliability.releaseExamId=reliability.examFilter||real.publishedConfig?.examId;modal('Release saved scores?',`<p>Students in <strong>${esc(reliability.examChoices.find(e=>e.id===(reliability.examFilter||real.publishedConfig?.examId))?.name||real.publishedConfig?.name||'this test')}</strong> will be able to read their saved scores. Answer keys stay private.</p>`,btn('Cancel','close-modal')+btn('Release scores','confirm-release-results','primary','send'));};
actions['confirm-release-results']=async()=>{try{const id=reliability.releaseExamId;if(!id||id!==(reliability.examFilter||real.publishedConfig?.examId))throw new Error('Selected test changed. Review its results before releasing scores.');await drainGrades();await post('admin/release-results?examId='+encodeURIComponent(id),{confirmed:true});closeModal();toast('Scores released for this test.');}catch(e){toast(e.message);}};
const auditedExport=exportComplete;
exportComplete=async function(kind,...args){if(kind==='results')try{await drainGrades();}catch(e){toast(e.message);return;}return auditedExport(kind,...args);};
const pendingResult=studentResult;
studentResult=function(){return pendingResult()+(real.session?.resultPending?`<div class="student-main narrow">${btn('Check released result','check-result-release','primary','refresh-cw')}</div>`:'');};
actions['check-result-release']=async()=>{try{await refreshAttempt();render();}catch(e){toast(e.message);}};

// A verified college roster avoids clicking hundreds of approval pages. The shared
// class link remains the only candidate link; no automatic identity claim is made.
const auditedMembers=membersScreen;
membersScreen=function(){return auditedMembers().replace(btn('Approve selected','approve-selected','primary','user-check'),btn('Approve selected','approve-selected','primary','user-check')+btn('Match college roster','match-roster','','file-check'));};
studentsScreen=membersScreen;usersScreen=membersScreen;
actions['match-roster']=()=>modal('Match your verified college roster',`<p>Paste CSV with <strong>roll,email</strong> columns (up to 10,000 records per review). Both values must match one pending registration. Duplicates and blocked identities are never approved automatically.</p><label class="mt16">College roster CSV<textarea id="verified-roster" rows="8" placeholder="roll,email\nA01,student@college.edu"></textarea></label>`,btn('Cancel','close-modal')+btn('Find matching registrations','preview-roster','primary','search'));
actions['preview-roster']=async()=>{if(reliability.rosterBusy)return;reliability.rosterBusy=true;try{const rows=qtools.records($('#verified-roster').value);if(!rows.length||rows.length>10000)throw new Error('Use 1–10,000 roster records.');const matches=[],issues=[];for(let i=0;i<rows.length;i+=1000){const r=await post('admin/roster-match',{rows:rows.slice(i,i+1000)});matches.push(...r.ids);issues.push(...r.issues);}reliability.rosterIds=[...new Set(matches)];modal('Review roster matches',`<p><strong>${reliability.rosterIds.length}</strong> pending registrations match. <strong>${issues.length}</strong> rows need review.</p>${issues.slice(0,30).map(x=>'<p class="tiny mt16">'+esc(x)+'</p>').join('')}<p class="footer-note">A matching email and roll do not verify the person holding this device. Confirm identities using your college procedure.</p><label class="check-agreement mt16"><input id="roster-confirmed" type="checkbox">I verified the matched students against college records.</label><p id="roster-progress" role="status"></p>`,btn('Cancel','close-modal')+btn('Approve verified matches','approve-roster','primary','user-check'));}catch(e){toast(e.message);}finally{reliability.rosterBusy=false;}};
actions['approve-roster']=async()=>{if(reliability.rosterBusy)return;if(!$('#roster-confirmed').checked){toast('Confirm identity verification first.');return;}reliability.rosterBusy=true;try{let approved=0,failed=0;for(let i=0;i<reliability.rosterIds.length;i+=1000){const r=await post('admin/approve',{ids:reliability.rosterIds.slice(i,i+1000),verified:true});approved+=r.results.filter(x=>x.approved).length;failed+=r.results.filter(x=>!x.approved).length;$('#roster-progress').textContent=approved+' approved · '+failed+' require review';}studio.memberOffset=0;studio.memberCursors={};await loadMembers(true);modal('Roster review complete',`<p>${approved} approved. ${failed} still need review (duplicate identity, capacity or access status). Students continue using the same shared link.</p>`,btn('Close','close-modal','primary'));}catch(e){toast('Progress is saved. Retry the same review safely. '+e.message);}finally{reliability.rosterBusy=false;}};

const auditCount=countStep;
countStep=function(){return auditCount()+`<p class="footer-note">The number sets approved seats, not tested simultaneous capacity. For large exams, register and approve students before the start window and admit in staggered groups. Browser checks detect some interruptions. Identity verification and strict device lockdown require supervised arrangements.</p>`;};
formBuilderScreen=countStep;

// Finish due scores while Results is open, with progress and bounded requests.
const auditedLoadAdmin=loadAdmin;
loadAdmin=async function(force=false){await auditedLoadAdmin(force);if(routeName()==='results'&&reliability.page?.pendingGrades&&!real.autoGrading){real.autoGrading=true;drainGrades().then(()=>auditedLoadAdmin(true)).catch(e=>{real.gradingMessage=e.message;toast(e.message);}).finally(()=>real.autoGrading=false);}};

const maintainedTestLibrary=examsScreen;
examsScreen=function(){return maintainedTestLibrary()+`<details class="card pad mt24"><summary>Storage maintenance</summary><p class="muted mt16">Remove expired temporary credentials and papers unused for 90 days. Student attempts, answers and audit history stay saved. Export Results and Events for your college records; backup restoration must be managed on the hosting platform.</p>${btn('Clean one safe batch','run-maintenance','mt16','database')}</details>`;};
actions['run-maintenance']=async()=>{try{const r=await post('admin/maintenance',{});toast(Object.values(r.removed).reduce((a,b)=>a+b,0)+' expired records removed. Student history preserved.');}catch(e){toast(e.message);}};
