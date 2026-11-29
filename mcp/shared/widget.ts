export const WIDGET_URI = "ui://widget/topstar-ai.html";
export const WIDGET_MIME = "text/html;profile=mcp-app";

/**
 * Single self-contained widget. Receives tool results via the MCP Apps bridge (postMessage JSON-RPC
 * `ui/notifications/tool-result`) or `window.openai.toolOutput` (ChatGPT alias). All dynamic text is
 * inserted with textContent, never innerHTML.
 */
export const WIDGET_HTML = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light;font-family:Inter,"DM Sans",system-ui,sans-serif;color:#20352a;background:#f7f8f4}
*{box-sizing:border-box}
body{margin:0;padding:18px;background:transparent;color:#20352a;font-size:14px;line-height:1.55}
h1{font-size:23px;line-height:1.15;letter-spacing:-.8px;margin:0 0 7px;font-weight:750}
h2{font-size:16px;letter-spacing:-.3px;margin:18px 0 8px}
p{margin:5px 0}
.sub{color:#718076;font-size:12px}
#root{max-width:760px;margin:0 auto}
.card{border:1px solid #e5ebe1;border-radius:13px;padding:15px;margin:10px 0;background:#fff;box-shadow:0 5px 18px rgba(34,59,43,.035)}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.tag{font-size:11px;border:1px solid #e2e9dc;border-radius:999px;padding:3px 9px;color:#60745f;background:#f8faf6}
.demo{background:#fff2cf;color:#795b12;border:0;font-weight:700}
button{font:inherit;font-size:12px;font-weight:650;padding:9px 14px;border-radius:8px;border:1px solid #dce5d7;background:#fff;color:#31483a;cursor:pointer;transition:background .15s,border-color .15s}
button:hover{background:#f1f6eb;border-color:#b9cda8}
button.primary{background:#244535;color:#fff;border-color:#244535}
button.primary:hover{background:#315c45}
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #a7c981;outline-offset:3px;border-radius:4px}
button:disabled{cursor:not-allowed;opacity:.55}
::selection{background:#dcebc9;color:#20352a}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
input,select,textarea{font:inherit;font-size:14px;padding:13px 14px;border-radius:9px;border:1px solid #dce5d7;background:#fff;color:#20352a;width:100%;box-sizing:border-box}
input::placeholder{color:#9aa69a}
.err{color:#b53e35;background:#fff0ee;padding:9px 11px;border-radius:8px}
.bar{height:7px;background:#edf1e9;border-radius:9px;overflow:hidden}.bar>i{display:block;height:7px;background:#8eb75d;border-radius:9px}
#root>h1:first-child{font-size:25px}
#root>p.sub:first-of-type{font-size:13px}
@media(max-width:440px){body{padding:12px}.card{padding:12px}button{padding:8px 10px}}

:root{--ui-line:#e5ebe1;--ui-soft:#f5f8f1;--ui-accent:#8eb75d}
#root{display:grid;gap:10px}
#root>h1{font-size:25px;margin:2px 0}
.card{border-radius:13px;padding:17px;margin:0;box-shadow:0 7px 24px rgba(34,59,43,.045)}
.card h2{margin:0 0 7px;font-size:16px;line-height:1.3}
.card p{font-size:12px;line-height:1.65;color:#5f7064}
.card .sub,.meta-line{font-size:11px;color:#849087}
.card-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.stat-card{padding:14px;border:1px solid var(--ui-line);border-radius:11px;background:#fff}
.stat-label{font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:#849087;font-weight:750}
.stat-value{font-size:26px;letter-spacing:-1px;font-weight:800;margin-top:4px;color:#20352a}
.stat-note{font-size:10px;color:#89958b;margin-top:2px}
.card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.pill{display:inline-flex;padding:4px 9px;border-radius:999px;background:#eef4e8;color:#607e43;font-size:10px;font-weight:750;white-space:nowrap}
.pill-warn{background:#fff3dc;color:#916b24}.pill-muted{background:#f0f2ed;color:#6d786e}
.skill-list{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
.skill-chip{display:inline-flex;padding:5px 9px;border-radius:7px;background:#f2f6ed;color:#5c7450;font-size:10px;font-weight:650}
.card-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}
.card-actions button{min-height:34px}
button.danger{border-color:#f0d8d2;color:#a44d40;background:#fff9f7}
.field-label{display:block;font-size:11px;font-weight:750;color:#526358;margin:10px 0 5px}
textarea{min-height:100px;resize:vertical;line-height:1.5}
input[type=checkbox]{width:auto;accent-color:#527d3e}
.check-field{display:flex;align-items:flex-start;gap:9px;padding:8px 0;font-size:11px;color:#526358}
.check-field input{margin:2px 0 0}
.notice{padding:11px 13px;border-radius:9px;background:#f1f6eb;color:#617456;font-size:11px;line-height:1.65}
.empty-state{padding:22px 14px;border:1px dashed #dce5d7;border-radius:10px;text-align:center;color:#7b887e;font-size:12px}
.progress-track{height:8px;border-radius:99px;background:#edf1e9;overflow:hidden;margin:9px 0}
.progress-track>span{display:block;height:100%;border-radius:99px;background:#8eb75d}
@media(max-width:520px){body{padding:10px}.card{padding:13px}.card-grid{grid-template-columns:1fr}.card-actions button{flex:1 1 auto}}


/* Employer onboarding and job-posting workspace */
.field-label{display:grid;gap:6px;margin:12px 0 5px;font-size:11px;font-weight:750;color:#526358}
.field-label input,.field-label textarea{width:100%;padding:11px 12px;border:1px solid #dce5d7;border-radius:9px;background:#fff;color:#20352a;font:inherit;font-size:13px;line-height:1.5}
.field-label input:focus,.field-label textarea:focus{outline:3px solid #a7c981;outline-offset:2px}
.field-label textarea{min-height:100px;resize:vertical}
.card>.notice{margin-top:12px}

.quiz-question{padding:12px 0;border-top:1px solid #edf1e9}
.quiz-question:first-of-type{border-top:0}
.quiz-question>p{font-size:13px;font-weight:700;color:#33483a}
.quiz-question .check-field{border:1px solid #e7ece3;border-radius:8px;padding:10px;margin:6px 0;background:#fbfcf9;cursor:pointer}
.quiz-question .check-field:has(input:checked){border-color:#a9c58d;background:#f1f6eb}

.repo-choice{padding:9px 0;border-top:1px solid #edf1e9}
.repo-choice:first-of-type{border-top:0}
.repo-share{margin-left:25px;font-size:10px}
.repo-share input{margin-top:2px}
</style></head><body><main id="root" aria-live="polite"></main>
<script>
(function(){
var root=document.getElementById('root'),state={idx:0};
function el(t,a,k){var e=document.createElement(t);if(a)for(var x in a){if(x==='class')e.className=a[x];else if(x==='text')e.textContent=a[x];else if(x.slice(0,2)==='on')e[x]=a[x];else e.setAttribute(x,a[x]);}(k||[]).forEach(function(c){if(c)e.appendChild(c)});return e}
function call(name,args){var o=window.openai;if(o&&o.callTool)return o.callTool(name,args||{});return rpc('tools/call',{name:name,arguments:args||{}})}
var pend={},nid=1;function rpc(m,p){return new Promise(function(r){var id=nid++;pend[id]=r;parent.postMessage({jsonrpc:'2.0',id:id,method:m,params:p},'*')})}
function say(t){var o=window.openai;if(o&&o.sendFollowUpMessage)o.sendFollowUpMessage({prompt:t});else parent.postMessage({jsonrpc:'2.0',method:'ui/message',params:{role:'user',content:[{type:'text',text:t}]}},'*')}
function kv(o){return Object.keys(o||{}).map(function(k){var v=o[k];return el('p',{text:k.replace(/_/g,' ')+': '+(typeof v==='object'?JSON.stringify(v):v)})})}
function stat(label,value,note){return el('div',{class:'stat-card'},[el('div',{class:'stat-label',text:label}),el('div',{class:'stat-value',text:value==null?'—':String(value)}),note?el('div',{class:'stat-note',text:note}):null])}
function pill(text,kind){return el('span',{class:'pill'+(kind?' pill-'+kind:''),text:String(text||'—').replace(/_/g,' ')})}
function empty(text){return el('div',{class:'empty-state',text:text})}
function runAction(name,args,label,kind){var b=el('button',{class:kind||'',text:label});b.onclick=function(){b.disabled=true;b.textContent='Working…';call(name,args).then(function(r){if(name==='revoke_employer_consent')return call('get_employer_share_requests',{});if(name==='close_job')return call('get_employer_jobs',{});return r}).then(function(r){render(r.structuredContent||r)}).catch(function(){b.disabled=false;b.textContent=label;root.appendChild(el('p',{class:'err',text:'Action failed. Please try again.'}))})};return b}
var V={},LBL={};
V.home=function(d){var L=d.labels||{};return [el('h1',{text:'topstar.ai'}),el('p',{class:'sub',text:L.headline||'Find your next opportunity.'}),el('p',{class:'sub',text:L.subheading||'Discover jobs. Build skills. Prove what you can do.'}),
 (function(){var i=el('input',{type:'search','aria-label':L.placeholder||'What job do you want?',placeholder:L.placeholder||'What job do you want?'});i.onkeydown=function(e){if(e.key==='Enter'&&i.value)say('Find jobs: '+i.value)};return i})(),
 el('div',{class:'row'},[el('button',{class:'primary',text:'Build my private profile',onclick:function(){call('get_candidate_profile',{}).then(function(r){render(r.structuredContent||r)})}})]),
 el('h2',{text:'Try'}),el('div',{class:'row'},(d.examples||[]).map(function(x){return el('button',{text:x,onclick:function(){say(x)}})}))]};
V.jobs=function(d){var j=d.jobs||[];if(!j.length)return [el('p',{text:'No matching listings. Nothing is invented; try different words.'})];
 LBL=d.labels||{};var x=j[Math.min(state.idx,j.length-1)];return [el('p',{class:'sub',text:'Job '+(state.idx+1)+' of '+j.length}),jobCard(x),
 el('div',{class:'row'},[el('button',{text:LBL.previous||'Previous',onclick:function(){state.idx=Math.max(0,state.idx-1);render(d)}}),el('button',{text:LBL.next||'Next',onclick:function(){state.idx=Math.min(j.length-1,state.idx+1);render(d)}})])]};
function jobCard(x){return el('article',{class:'card'},[
 el('div',{class:'card-head'},[el('div',null,[el('h2',{text:x.title||'Untitled role'}),el('p',{text:(x.company||'Employer')+' · '+(x.location||'Location not specified')})]),x.is_demo?pill('Demo listing','warn'):pill(x.employment_type||'Role','muted')]),
 el('div',{class:'skill-list'},[x.experience?pill(x.experience,'muted'):null,x.salary?pill(x.salary,'muted'):null].concat((x.skills||[]).slice(0,8).map(function(v){return el('span',{class:'skill-chip',text:v})}))),
 el('p',{text:String(x.description||'').slice(0,280)}),el('p',{class:'meta-line',text:'Source: '+(x.source||'Not specified')+' · Verified: '+(x.last_verified_at||'Date unavailable')+(x.deadline?' · Deadline: '+x.deadline:'')}),
 el('div',{class:'card-actions'},[
  el('button',{text:LBL.view_job||'Details',onclick:function(){say('Show details for job '+x.job_id)}}),
  el('button',{text:LBL.save_job||'Save',onclick:function(){call('save_job',{job_id:x.job_id}).then(function(){root.appendChild(el('p',{class:'notice',text:'Saved to your private shortlist.'}))}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not save this job.'}))})}}),
  el('button',{text:LBL.learn_skills||'Build learning path',onclick:function(){say('Create a learning path for job '+x.job_id)}}),
  el('button',{class:'primary',text:LBL.apply||'Apply',onclick:function(){say('Apply for job '+x.job_id)}})
 ])])}
V.job=function(d){return [jobCard(d.job)]};
V.matches=function(d){return (d.matches||[]).map(function(m){return el('div',{class:'card'},[el('p',{text:m.fit_percent+'% fit'}),jobCard(m.job)])})};
V.course=function(d){
 var c=d.course||d,lessons=c.lessons||[],assignments=c.assignments||[],pct=Math.max(0,Math.min(100,c.progress_percent||0));
 var out=[el('h1',{text:c.title||'Your learning path'}),el('p',{class:'sub',text:'A practical path built from the skills required by your selected job.'}),el('div',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:'Your progress'}),pill(pct+'% complete')]),el('div',{class:'progress-track'},[el('span',{style:'width:'+pct+'%'})]),el('p',{class:'meta-line',text:lessons.filter(function(l){return l.completed}).length+' of '+lessons.length+' lessons completed · '+(d.estimated_minutes||0)+' estimated minutes'})])];
 if(c.generated_by&&!c.reviewed)out.push(el('p',{class:'notice',text:'This learning path is generated from the selected job requirements and has not yet been reviewed by an administrator. Treat it as learning guidance, not a certification.'}));
 out.push(el('h2',{text:'Lessons'}));
 if(!lessons.length)out.push(empty('No lessons in this path yet.'));
 lessons.forEach(function(l,i){out.push(el('article',{class:'card'},[el('div',{class:'card-head'},[el('div',null,[el('h2',{text:(i+1)+'. '+l.title}),el('p',{class:'meta-line',text:(l.skill||'Skill')+' · '+(l.minutes||30)+' minutes'})]),pill(l.completed?'Completed':'Not started',l.completed?'':'muted')]),el('div',{class:'card-actions'},[el('button',{class:'primary',text:l.completed?'Review lesson':'Start lesson',onclick:function(){call('teach_lesson',{lesson_id:l.lesson_id}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not open lesson.'}))})}})])]))});
 out.push(el('h2',{text:'Practical assignments'}));
 if(!assignments.length)out.push(empty('Assignments will appear here when available.'));
 assignments.forEach(function(a,i){var card=el('article',{class:'card'});card.appendChild(el('h2',{text:(i+1)+'. '+a.title}));card.appendChild(el('p',{class:'meta-line',text:'Evidence for '+(a.skill||'this skill')}));if(a.prompt)card.appendChild(el('p',{text:a.prompt}));card.appendChild(el('p',{class:'sub',text:'Write your own solution and explain the steps you took. Minimum 20 characters.'}));var area=el('textarea',{placeholder:'Describe your approach, steps, result and checks...','aria-label':'Assignment response'});area.style.minHeight='130px';card.appendChild(area);var submit=el('button',{class:'primary',text:'Submit practical work'});submit.onclick=function(){var content=area.value.trim();if(content.length<20){card.appendChild(el('p',{class:'err',text:'Please write at least 20 characters before submitting.'}));return}submit.disabled=true;call('submit_assignment',{assignment_id:a.assignment_id,content:content}).then(function(x){render(x.structuredContent||x)}).catch(function(){submit.disabled=false;card.appendChild(el('p',{class:'err',text:'Submission failed. Your work was not confirmed as submitted.'}))})};card.appendChild(el('div',{class:'card-actions'},[submit]));out.push(card)});
 out.push(el('p',{class:'notice',text:c.note||'Lessons support learning. Demonstrated skills and score evidence come from assessed practical work or independent assessments.'}));
 return out;
};
 el('h2',{text:'Lessons'})].concat((c.lessons||[]).map(function(l){return el('div',{class:'card row'},[el('span',{text:(l.completed?'[done] ':'')+l.title+' ('+l.minutes+' min)'}),el('button',{text:'Start',onclick:function(){say('Teach lesson '+l.lesson_id)}})])})).concat([el('h2',{text:'Practical assignments'})]).concat((c.assignments||[]).map(function(a){return el('div',{class:'card',text:a.title+' (id '+a.assignment_id+')'})})).concat([el('p',{class:'sub',text:c.note||''})])};
V.lesson=function(d){
 var out=[el('h1',{text:d.title||'Lesson'}),el('p',{class:'sub',text:'Focus on the objectives, study the example, then try the exercise.'}),el('section',{class:'card'},[el('h2',{text:'Learning objectives'}),el('ul',null,(d.objectives||[]).map(function(o){return el('li',{text:o})}))]),el('section',{class:'card'},[el('h2',{text:'Explanation'}),el('p',{text:d.explanation||''}),el('h2',{text:'Worked example'}),el('p',{text:d.example||''}),el('h2',{text:'Your exercise'}),el('p',{text:d.exercise||''})])];
 var qs=d.questions||[],selected=qs.map(function(){return -1});
 if(qs.length){var quiz=el('section',{class:'card'});quiz.appendChild(el('h2',{text:'Knowledge check'}));quiz.appendChild(el('p',{class:'sub',text:'Choose one answer for each question. Passing requires at least 70%.'}));qs.forEach(function(q,i){var block=el('div',{class:'quiz-question'});block.appendChild(el('p',{text:(i+1)+'. '+q.q}));q.options.forEach(function(option,j){var radio=el('input',{type:'radio',name:'lesson-q-'+i,value:String(j)});radio.onchange=function(){selected[i]=j};block.appendChild(el('label',{class:'check-field'},[radio,el('span',{text:option})]))});quiz.appendChild(block)});var assess=el('button',{class:'primary',text:'Submit knowledge check'});assess.onclick=function(){if(selected.some(function(v){return v<0})){quiz.appendChild(el('p',{class:'err',text:'Answer every question before submitting.'}));return}assess.disabled=true;call('assess_candidate',{skill:d.skill,answers:selected}).then(function(x){render(x.structuredContent||x)}).catch(function(){assess.disabled=false;quiz.appendChild(el('p',{class:'err',text:'Assessment failed. Please try again.'}))})};quiz.appendChild(el('div',{class:'card-actions'},[assess]));out.push(quiz)}
 out.push(el('p',{class:'notice',text:d.notice||'Completing a lesson alone does not demonstrate a skill. Complete a practical assignment or pass an assessment to earn evidence.'}));
 return out;
};

V.assignment=function(d){
 var out=[el('h1',{text:'Practical work submitted'}),el('section',{class:'card'},[pill(d.status||'submitted','warn'),el('p',{text:'Your submission has been recorded. The next step is to evaluate it against the assignment rubric.'})])];
 if(d.submission_id){var b=el('button',{class:'primary',text:'Evaluate my submission'});b.onclick=function(){b.disabled=true;call('evaluate_assignment',{submission_id:d.submission_id}).then(function(x){render(x.structuredContent||x)}).catch(function(){b.disabled=false;render({view:'assignment',submission_id:d.submission_id,status:'submitted'});root.appendChild(el('p',{class:'err',text:'Evaluation could not be completed. Your submission remains recorded.'}))})};out.push(el('div',{class:'card-actions'},[b]))}
 return out;
};
V.evaluation=function(d){
 var out=[el('h1',{text:'Assignment feedback'}),el('section',{class:'card'},[el('div',{class:'card-head'},[el('div',null,[el('div',{class:'stat-label',text:'PRACTICAL EVIDENCE SCORE'}),el('div',{class:'stat-value',text:String(d.score==null?'—':d.score)+'/100'})]),pill(d.score>=60?'Demonstrated':'More practice needed',d.score>=60?'':'warn')]),el('h2',{text:'Feedback'}),el('p',{text:d.feedback||'No additional feedback provided.'}),el('p',{class:'meta-line',text:'Evaluator: '+(d.evaluator||'rubric')+' · Rubric human-reviewed: '+(d.human_reviewed_rubric?'Yes':'No')})])];
 if(d.rubric&&d.rubric.length){out.push(el('h2',{text:'Rubric breakdown'}));d.rubric.forEach(function(r){out.push(el('section',{class:'card'},[el('div',{class:'card-head'},[el('strong',{text:r.criterion||'Criterion'}),pill((r.earned||0)+'% earned')]),el('p',{class:'meta-line',text:'Weight: '+r.weight+'%'}),r.reason?el('p',{text:r.reason}):null]))})}
 out.push(el('p',{class:'notice',text:'A score of 60 or higher records demonstrated skill evidence under the current rubric. It is not a professional certification or a guarantee of job performance.'}));
 out.push(el('button',{text:'View my skill profile',onclick:function(){call('get_skill_profile',{}).then(function(x){render(x.structuredContent||x)}).catch(function(){})}}));
 return out;
};
V.assessment=function(d){
 var passed=!!d.passed,score=d.score;
 return [el('h1',{text:'Knowledge check result'}),el('section',{class:'card'},[el('div',{class:'card-head'},[el('div',null,[el('div',{class:'stat-label',text:'ASSESSMENT SCORE'}),el('div',{class:'stat-value',text:String(score==null?'—':score)+'/100'})]),pill(passed?'Passed':'Not passed',passed?'':'warn')]),el('p',{text:passed?'You met the 70% threshold. This records independently assessed skill evidence.':'You have not reached the 70% threshold yet. Review the lesson and try again.'}),el('p',{class:'meta-line',text:'Skill: '+(d.skill||'Not specified')})]),el('button',{text:'View my skill profile',onclick:function(){call('get_skill_profile',{}).then(function(x){render(x.structuredContent||x)})}})];
};


V.github=function(d){
 var out=[el('h1',{text:'GitHub project evidence'}),el('p',{class:'sub',text:'Connect GitHub optionally. Public repositories are the default; private access requires a separate GitHub authorisation.'})];
 if(d.authorize_url){out.push(el('section',{class:'card'},[el('h2',{text:'Continue to GitHub'}),el('p',{text:'Review the permissions on GitHub before authorising. Your access token is stored server-side and is never shown here.'}),el('button',{class:'primary',text:'Authorise GitHub',onclick:function(){var o=window.openai;if(o&&o.openExternal)o.openExternal({href:d.authorize_url});else rpc('ui/open-link',{url:d.authorize_url})}})]));return out}
 if(d.connected!==undefined){
  out.push(el('section',{class:'card'},[el('div',{class:'card-head'},[el('div',null,[el('h2',{text:d.connected?'Connected as '+(d.login||'GitHub user'):'GitHub not connected'}),el('p',{class:'meta-line',text:d.connected?'Connected '+(d.connected_at||''):'Connect only if you want to add selected project evidence.'})]),pill(d.connected?'Connected':'Optional',d.connected?'':'muted')]),d.connected?el('p',{class:'notice',text:d.private_access?'Private repository access was separately authorised.':'Public repository access only. Private repository names and contents remain unavailable.'}):el('p',{class:'sub',text:'GitHub is optional. Not connecting does not reduce your score.'}),el('div',{class:'card-actions'},d.connected?[el('button',{class:'primary',text:'Choose repositories',onclick:function(){call('list_github_repositories',{}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not load repositories.'}))})}}),el('button',{class:'danger',text:'Disconnect GitHub',onclick:function(){if(!confirm('Disconnect GitHub and delete GitHub-derived evidence?'))return;call('disconnect_github',{keep_derived:false}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not disconnect GitHub.'}))})}})]:[el('button',{class:'primary',text:'Connect public repositories',onclick:function(){call('connect_github',{include_private:false}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'GitHub connection could not be started.'}))})}}),el('button',{text:'Connect with private access',onclick:function(){if(!confirm('GitHub will ask you for broader private repository permission. Continue only if you want to review private projects.'))return;call('connect_github',{include_private:true}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'GitHub connection could not be started.'}))})}})])]));
  return out;
 }
 if(d.repositories){
  var repos=d.repositories,selected=[],shared=[],card=el('section',{class:'card'});
  card.appendChild(el('h2',{text:'Choose projects to review'}));card.appendChild(el('p',{class:'sub',text:'Select only repositories you want analysed. Employer sharing is a separate, optional choice for each selected public project.'}));
  if(!repos.length)card.appendChild(empty('No repositories were returned. Check your GitHub connection and try again.'));
  repos.forEach(function(repo){var row=el('div',{class:'repo-choice'}),choose=el('input',{type:'checkbox'}),share=el('input',{type:'checkbox'});choose.onchange=function(){selected=choose.checked?selected.concat([repo.repo_id]):selected.filter(function(x){return x!==repo.repo_id});if(!choose.checked){share.checked=false;shared=shared.filter(function(x){return x!==repo.repo_id})}};share.onchange=function(){if(share.checked){if(!choose.checked){choose.checked=true;selected.push(repo.repo_id)}if(!repo.private)shared.push(repo.repo_id)}else shared=shared.filter(function(x){return x!==repo.repo_id})};row.appendChild(el('label',{class:'check-field'},[choose,el('span',{text:repo.name+(repo.language?' · '+repo.language:'')+(repo.private?' · Private':'')})]));row.appendChild(el('label',{class:'check-field repo-share'},[share,el('span',{text:repo.private?'Private projects cannot be shared with employers':'Allow this public project as anonymous employer-visible evidence (optional)'})]));if(repo.private){share.disabled=true}card.appendChild(row)});
  var save=el('button',{class:'primary',text:'Save project selection'});save.onclick=function(){save.disabled=true;call('select_github_repositories',{select:selected,exclude:repos.filter(function(x){return selected.indexOf(x.repo_id)<0}).map(function(x){return x.repo_id}),share_with_employers:shared}).then(function(){return call('get_github_project_evidence',{refresh:true})}).then(function(x){render(x.structuredContent||x)}).catch(function(){save.disabled=false;card.appendChild(el('p',{class:'err',text:'Could not save your selection. No new sharing permission was confirmed.'}))})};card.appendChild(el('div',{class:'card-actions'},[save]));out.push(card);return out;
 }
 return out.concat([el('p',{class:'sub',text:'Use the connection status or repository picker to manage your optional project evidence.'})]);
};
V.github_evidence=function(d){
 var items=d.evidence||[],out=[el('h1',{text:'Selected project evidence'}),el('p',{class:'sub',text:'Evidence is inferred from repository languages and project structure. It is not proof of professional experience; stars, commits and followers are not used.'})];
 if(!items.length)out.push(empty('No project evidence yet. Connect GitHub, select repositories and refresh evidence.'));
 items.forEach(function(p){var card=el('section',{class:'card'});card.appendChild(el('div',{class:'card-head'},[el('h2',{text:p.title||'Project'}),pill(p.status||'Not reviewed')]));if(p.skills_inferred&&p.skills_inferred.length)card.appendChild(el('div',{class:'skill-list'},p.skills_inferred.map(function(s){return el('span',{class:'skill-chip',text:s+' · inferred'})})));var ind=p.indicators||{};card.appendChild(el('p',{class:'meta-line',text:'README: '+(ind.readme?'Yes':'No')+' · Tests: '+(ind.tests?'Yes':'No')+' · CI: '+(ind.ci?'Yes':'No')+' · Manifest: '+(ind.package_manifest?'Yes':'No')}));card.appendChild(el('div',{class:'card-head'},[el('span',{text:'Repository quality indicator'}),el('strong',{text:String(p.quality_score==null?'—':p.quality_score)+'/100'})]));card.appendChild(el('div',{class:'progress-track'},[el('span',{style:'width:'+Math.max(0,Math.min(100,p.quality_score||0))+'%'})]));card.appendChild(el('p',{class:'meta-line',text:p.shared_with_employers?'Opted in to anonymous employer-visible evidence':'Private to you; not shared with employers'}));if(p.dispute_note)card.appendChild(el('p',{class:'notice',text:'Dispute note: '+p.dispute_note}));out.push(card)});
 out.push(el('div',{class:'card-actions'},[el('button',{class:'primary',text:'Refresh selected evidence',onclick:function(){call('get_github_project_evidence',{refresh:true}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Evidence refresh failed.'}))})}}),el('button',{text:'Review GitHub connection',onclick:function(){call('get_github_connection',{}).then(function(x){render(x.structuredContent||x)})}})]));
 out.push(el('p',{class:'notice',text:'GitHub evidence is classified as inferred. It does not independently mark a skill as demonstrated. No GitHub account is required to receive a fair learning-path score.'}));
 return out;
};
V.portfolio=function(d){
 var items=d.portfolio||[],out=[el('h1',{text:'Your project portfolio'}),el('p',{class:'sub',text:'Add projects you want to present. They remain private unless you explicitly choose public.'})];
 var card=el('section',{class:'card'}),title=el('input',{placeholder:'Project title','aria-label':'Project title',maxlength:'120'}),summary=el('textarea',{placeholder:'What did you build, what was your contribution, and what did you learn?','aria-label':'Project summary',maxlength:'2000'}),url=el('input',{type:'url',placeholder:'Project URL (optional)','aria-label':'Project URL'}),publicChoice=el('input',{type:'checkbox'}),label=el('label',{class:'check-field'},[publicChoice,el('span',{text:'Make this portfolio entry public'})]);
 card.appendChild(el('h2',{text:'Add a project'}));card.appendChild(el('label',{class:'field-label',text:'Project title'}));card.appendChild(title);card.appendChild(el('label',{class:'field-label',text:'Project summary'}));card.appendChild(summary);card.appendChild(el('label',{class:'field-label',text:'Project URL'}));card.appendChild(url);card.appendChild(label);
 var save=el('button',{class:'primary',text:'Save project'});save.onclick=function(){if(title.value.trim().length<2||summary.value.trim().length<10){card.appendChild(el('p',{class:'err',text:'Add a title and a meaningful project summary.'}));return}var args={title:title.value.trim(),summary:summary.value.trim(),public:publicChoice.checked};if(url.value.trim())args.url=url.value.trim();save.disabled=true;call('build_candidate_portfolio',args).then(function(x){render(x.structuredContent||x)}).catch(function(){save.disabled=false;card.appendChild(el('p',{class:'err',text:'Project could not be saved.'}))})};card.appendChild(el('div',{class:'card-actions'},[save]));out.push(card);
 if(items.length){out.push(el('h2',{text:'Saved projects'}));items.forEach(function(p){out.push(el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:p.title}),pill(p.public?'Public':'Private',p.public?'warn':'muted')])]))})}else out.push(empty('Your portfolio is empty. Add a project above.'));
 return out;
};
V.score=function(d){
 var s=d.score;if(!s)return [el('h1',{text:'Learning Path Score'}),empty('No score yet. Complete practical assignments or independent assessments to build evidence.')];
 var out=[el('h1',{text:'Learning Path Score'}),el('section',{class:'card'},[el('div',{class:'card-head'},[el('div',null,[el('div',{class:'stat-label',text:'CURRENT SCORE'}),el('div',{class:'stat-value',text:s.overall+'/100'})]),pill('Confidence: '+(s.confidence||'none'))]),el('p',{class:'meta-line',text:'Model '+(s.model_version||'Not specified')+' · Last assessed '+(s.last_assessed||'Not available')}),el('p',{class:'notice',text:s.disclaimer||'Not a certification or guarantee of employability.'}),el('p',{class:'meta-line',text:'Evidence sources included: '+((s.sources_included||[]).join(', ')||'None')}),el('p',{class:'meta-line',text:'Missing sources are not treated as zero; available evidence weights are normalised.'})])];
 out.push(el('h2',{text:'Skill evidence scores'}));Object.keys(s.skill_scores||{}).forEach(function(k){out.push(el('section',{class:'card'},[el('div',{class:'card-head'},[el('strong',{text:k}),pill(s.skill_scores[k]+'/100')])]))});
 out.push(el('div',{class:'card-actions'},[el('button',{text:s.hidden?'Show score to employers (if opted in)':'Hide score from discovery',onclick:function(){call('get_learning_path_score',{hide:!s.hidden}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Score visibility could not be updated.'}))})}}),el('button',{text:'Recalculate score',onclick:function(){call('get_learning_path_score',{reassess:true}).then(function(x){render(x.structuredContent||x)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Score could not be recalculated.'}))})}}),el('button',{text:'View score evidence',onclick:function(){call('get_score_evidence',{}).then(function(x){render(x.structuredContent||x)}).catch(function(){})}})]));
 var reason=el('textarea',{placeholder:'Explain what you believe is inaccurate and why...','aria-label':'Score dispute reason'});reason.style.minHeight='80px';var dispute=el('button',{class:'danger',text:'Dispute this score'});dispute.onclick=function(){if(reason.value.trim().length<5){out.push(el('p',{class:'err',text:'Please provide a reason for your dispute.'}));render({view:'score',score:s});return}dispute.disabled=true;call('get_learning_path_score',{dispute_reason:reason.value.trim()}).then(function(x){render(x.structuredContent||x)}).catch(function(){dispute.disabled=false;out.push(el('p',{class:'err',text:'Dispute could not be submitted.'}))})};out.push(el('section',{class:'card'},[el('h2',{text:'Challenge your score'}),reason,dispute]));
 return out;
};

V.plans=function(d){return (d.plans||[]).map(function(p){return el('div',{class:'card'},[el('h2',{text:p.kind==='fresher'?'topstar.ai - FRESHER ACCESS':'topstar.ai - EMPLOYER PLAN'}),el('p',{text:'USD $'+p.amount_usd+(p.interval==='monthly'?'/month':' one-time')}),el('button',{class:'primary',text:p.kind==='fresher'?'Pay $'+p.amount_usd+' and activate access':'Subscribe for $'+p.amount_usd+'/month',onclick:function(){say(p.kind==='fresher'?'Create my fresher payment':'Create my employer subscription')}})])})};
function pay(d){return [el('h2',{text:'Secure checkout on PayU'}),el('p',{text:'USD '+d.amount_usd}),el('p',{class:'sub',text:'Access activates only after PayU confirms the payment to our server. Returning to this page does not activate anything.'}),
 el('button',{class:'primary',text:'Open PayU checkout',onclick:function(){var o=window.openai;if(o&&o.openExternal)o.openExternal({href:d.checkout_url});else rpc('ui/open-link',{url:d.checkout_url})}})]}
V.pay_fresher=pay;V.pay_employer=pay;
V.privacy=function(d){
 var s=d.settings||{},out=[el('h1',{text:'Privacy and visibility'}),el('p',{class:'sub',text:'Your profile starts private. You control anonymous discovery and each category of information employers can see.'})];
 var card=el('section',{class:'card'}),level=el('select',{'aria-label':'Profile visibility'});
 [['private','Private — hidden from employer discovery'],['discoverable','Discoverable — anonymous profile only']].forEach(function(v){var o=el('option',{value:v[0],text:v[1]});level.appendChild(o)});level.value=s.level||'private';
 card.appendChild(el('h2',{text:'Who can discover you?'}));card.appendChild(level);
 card.appendChild(el('p',{class:'notice',text:'Private means employers cannot find your profile. Discoverable shows only a pseudonymous profile and the specific categories you enable below. Applying to a job does not reveal your identity.'}));
 var fields=[['show_location','General location'],['show_education_category','Education category'],['show_score','Learning-path score'],['show_github_evidence','Approved GitHub project evidence'],['show_availability','Availability']];
 var checks={};
 fields.forEach(function(f){var input=el('input',{type:'checkbox'});input.checked=!!s[f[0]];checks[f[0]]=input;card.appendChild(el('label',{class:'check-field'},[input,el('span',{text:f[1]})]))});
 var role=el('input',{type:'text',placeholder:'Preferred job role (optional)','aria-label':'Preferred job role',maxlength:'120',value:s.preferred_role||''});card.appendChild(el('label',{class:'field-label',text:'Preferred role'}));card.appendChild(role);
 card.appendChild(el('p',{class:'meta-line',text:'Your name, email, phone, exact address, resume and private documents are never part of anonymous discovery. Direct sharing requires a separate employer-specific approval.'}));
 var save=el('button',{class:'primary',text:'Save privacy settings'});save.onclick=function(){var args={level:level.value,preferred_role:role.value.trim()};fields.forEach(function(f){args[f[0]]=checks[f[0]].checked});if(level.value==='private'&&!confirm('Switch to Private? Employers will no longer discover your anonymous profile.'))return;save.disabled=true;call('update_privacy_settings',args).then(function(){return call('get_privacy_settings',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){save.disabled=false;card.appendChild(el('p',{class:'err',text:'Settings could not be saved. Your previous settings remain in effect.'}))})};
 card.appendChild(el('div',{class:'card-actions'},[save]));out.push(card);
 out.push(el('div',{class:'card-actions'},[el('button',{text:'Review employer sharing requests',onclick:function(){call('get_employer_share_requests',{}).then(function(x){render(x.structuredContent||x)})}}),el('button',{text:'View access history',onclick:function(){call('get_candidate_access_history',{}).then(function(x){render(x.structuredContent||x)})}})]));
 out.push(el('p',{class:'notice',text:d.explanation||'You can switch back to Private at any time. Revoking consent blocks future access, but cannot erase information an employer already viewed or copied.'}));
 return out;
};
V.profile=function(d){
 var p=d.profile||{},fields=[
  ['age','Age','number'],['gender','Gender (optional)','text'],['country','Country','text'],['city','City / location','text'],
  ['college_name','College / university','text'],['degree','Degree / course','text'],['cgpa','CGPA / percentage','text'],
  ['preferred_role','Preferred job role','text'],['language','Preferred language (en, ta, hi, te, kn, ml)','text'],
  ['internship_experience','Internships (company and role, or None)','text'],['certifications','Certifications (or None)','text']
 ],inputs={};
 var form=el('div',{class:'card'});form.appendChild(el('h1',{text:'Your fresher profile'}));
 form.appendChild(el('p',{class:'sub',text:'No resume or name required. These details are private by default.'}));
 fields.forEach(function(f){var label=el('label',{text:f[1]});var i=el('input',{type:f[2],name:f[0],placeholder:f[1],value:p[f[0]]==null?'':String(p[f[0]])});i.setAttribute('aria-label',f[1]);i.style.margin='5px 0 12px';inputs[f[0]]=i;label.appendChild(i);form.appendChild(label)});
 form.appendChild(el('p',{class:'sub',text:'Your name, email, phone, age and gender are not shown to employers in anonymous discovery. College, CGPA, internships and certifications require your separate approval before direct sharing.'}));
 form.appendChild(el('button',{class:'primary',text:'Save private profile',onclick:function(){
  var payload={};fields.forEach(function(f){var v=inputs[f[0]].value.trim();if(v)payload[f[0]]=f[0]==='age'?Number(v):v});
  call('save_candidate_profile',payload).then(function(){return call('get_candidate_profile',{})}).then(function(r){render(r.structuredContent||r)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not save profile. Please try again.'}))});
 }}));
 return [form];
};
V.share_requests=function(d){
 var reqs=d.requests||[],out=[el('h1',{text:'Employer sharing requests'}),el('p',{class:'sub',text:'Each request is tied to a specific employer and purpose. No information is shared until you approve selected fields.'})];
 if(!reqs.length){out.push(empty('No employer requests. Your direct-sharing information is not being shared.'));return out}
 reqs.forEach(function(r){
  var card=el('section',{class:'card'}),status=r.status||'unknown';
  card.appendChild(el('div',{class:'card-head'},[el('div',null,[el('h2',{text:r.employer+(r.company?' · '+r.company:'')}),el('p',{class:'meta-line',text:(r.employer_verified?'Verified employer':'Employer verification not confirmed')+(r.job?' · Job: '+r.job:'')})]),pill(status,status==='pending'?'warn':status==='revoked'?'warn':'muted')]));
  card.appendChild(el('p',{text:'Reason: '+(r.reason||'Not provided')}));
  card.appendChild(el('p',{text:'Purpose: '+(r.purpose||'Not provided')}));
  card.appendChild(el('p',{class:'meta-line',text:'Requested '+(r.created_at||'date unavailable')+' · Expires '+(r.expires_at||'date unavailable')}));
  if(status==='pending'){
   card.appendChild(el('p',{class:'field-label',text:'Select only the fields you are comfortable sharing'}));
   var selected=[],checks=el('div');
   (r.requested_fields||[]).forEach(function(field){var input=el('input',{type:'checkbox',value:field});input.onchange=function(){if(input.checked){if(selected.indexOf(field)<0)selected.push(field)}else selected=selected.filter(function(x){return x!==field})};checks.appendChild(el('label',{class:'check-field'},[input,el('span',{text:field.replace(/_/g,' ')})]))});
   card.appendChild(checks);
   var expiry=el('select',{'aria-label':'Consent duration'});[['7','7 days'],['30','30 days'],['60','60 days'],['90','90 days']].forEach(function(v){expiry.appendChild(el('option',{value:v[0],text:v[1]}))});expiry.value='30';
   card.appendChild(el('label',{class:'field-label',text:'If approved, consent duration'}));card.appendChild(expiry);
   card.appendChild(el('p',{class:'notice',text:'Nothing is pre-selected. Approval applies only to this employer, this purpose and the fields you choose. You can revoke it later.'}));
   var configure=el('button',{text:'Save a narrower request'});configure.onclick=function(){if(!selected.length){card.appendChild(el('p',{class:'err',text:'Select at least one field to narrow the request.'}));return}configure.disabled=true;call('configure_employer_share_request',{request_id:r.request_id,fields:selected.slice(),expires_in_days:Number(expiry.value)}).then(function(){return call('get_employer_share_requests',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){configure.disabled=false;card.appendChild(el('p',{class:'err',text:'Could not narrow the request.'}))})};
   var approve=el('button',{class:'primary',text:'Approve selected fields'});approve.onclick=function(){if(!selected.length){card.appendChild(el('p',{class:'err',text:'Select at least one field, or reject the request.'}));return}if(!confirm('Approve only '+selected.length+' selected field(s) for this employer and purpose?'))return;approve.disabled=true;call('approve_employer_share_request',{request_id:r.request_id,approved_fields:selected.slice(),expires_in_days:Number(expiry.value)}).then(function(){return call('get_employer_share_requests',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){approve.disabled=false;card.appendChild(el('p',{class:'err',text:'Approval failed. No fields were confirmed as shared.'}))})};
   var block=el('input',{type:'checkbox'}),reject=el('button',{class:'danger',text:'Reject request'});card.appendChild(el('label',{class:'check-field'},[block,el('span',{text:'Also block future requests from this employer'})]));
   reject.onclick=function(){reject.disabled=true;call('reject_employer_share_request',{request_id:r.request_id,block_employer:block.checked}).then(function(){return call('get_employer_share_requests',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){reject.disabled=false;card.appendChild(el('p',{class:'err',text:'Could not reject this request.'}))})};
   card.appendChild(el('div',{class:'card-actions'},[configure,approve,reject]));
  }else{
   card.appendChild(el('p',{class:'meta-line',text:'Approved fields: '+((r.approved_fields||[]).join(', ')||'None')}));
   if(status==='approved'||status==='active')card.appendChild(el('div',{class:'card-actions'},[el('button',{class:'danger',text:'Revoke this employer’s access',onclick:function(){if(!confirm('Revoke this employer’s future access to the approved fields? Previously viewed or copied information cannot be erased.'))return;call('revoke_employer_consent',{request_id:r.request_id,reason:'Revoked by candidate in ChatGPT'}).then(function(){return call('get_employer_share_requests',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){card.appendChild(el('p',{class:'err',text:'Revocation failed. Please retry.'}))})}})]));
   if(status==='revoked')card.appendChild(el('p',{class:'notice',text:'Future access is blocked. Previously viewed or copied information cannot be remotely erased.'}));
  }
  out.push(card);
 });
 return out;
};
V.candidates=function(d){
 var list=d.candidates||[];
 if(!list.length)return [el('h1',{text:'Discoverable candidates'}),empty('No anonymous profiles matched these filters.')];
 return [el('h1',{text:'Discoverable candidates'}),el('p',{class:'sub',text:'Anonymous profiles only. Names and contact details are not shown here.'})].concat(list.map(function(c){
  var card=el('article',{class:'card'});
  card.appendChild(el('div',{class:'card-head'},[el('div',null,[el('h2',{text:'Candidate '+c.candidate_id}),el('p',{text:'Target role: '+(c.preferred_role||'Not specified')})]),pill('Anonymous','muted')]));
  if(c.general_location)card.appendChild(el('p',{class:'meta-line',text:'General location: '+c.general_location}));
  if(c.learning_path_score)card.appendChild(el('div',{class:'card-grid'},[stat('Learning-path score',c.learning_path_score.overall+'/100','Confidence: '+(c.learning_path_score.confidence||'Not stated'))]));
  var skills=c.demonstrated_skills||[];card.appendChild(el('p',{class:'field-label',text:'Demonstrated skills'}));
  card.appendChild(skills.length?el('div',{class:'skill-list'},skills.map(function(v){return el('span',{class:'skill-chip',text:v.skill+(v.score!=null?' · '+v.score:'')})})):empty('No demonstrated skills listed.'));
  card.appendChild(el('div',{class:'card-actions'},[el('button',{class:'primary',text:'Request introduction',onclick:function(){say('I want to request an introduction to anonymous candidate '+c.candidate_id+'. Help me choose the minimum necessary fields and write a clear reason and purpose.')}})]));
  return card;
 }));
};
V.dashboard=function(d){return [el('h1',{text:'Your career overview'}),el('p',{class:'sub',text:'A private snapshot of your learning and job search.'}),el('div',{class:'card-grid'},[stat('Fresher access',d.fresher_access?'Active':'Not active'),stat('Learning-path score',d.score&&d.score.overall!=null?d.score.overall+'/100':'Not assessed',d.score?'Confidence: '+(d.score.confidence||'Not stated'):'Complete practical work to build evidence'),stat('Applications',d.applications||0),stat('Learning paths',d.learning_paths||0),stat('Pending employer requests',d.pending_share_requests||0,'Review before sharing any information')]),el('p',{class:'notice',text:'Your profile is private by default. Applying for a job does not automatically reveal your identity.'})]};
V.employer_dashboard=function(d){return [el('h1',{text:'Hiring overview'}),el('p',{class:'sub',text:'A clear view of your roles and candidate activity.'}),el('div',{class:'card-grid'},[stat('Your jobs',d.jobs||0),stat('Live jobs',d.open_jobs||0),stat('Applications',d.applications||0),stat('Shortlisted',d.shortlisted||0),stat('Introduction requests',d.intro_requests||0)]),el('p',{class:'notice',text:'Candidate discovery shows anonymous, permissioned professional evidence only. Identity details require candidate-specific consent.'})]};
V.employer_profile=function(d){
 var e=d.employer||{},c=d.company||{},out=[el('h1',{text:'Company workspace'}),el('p',{class:'sub',text:'Set up your organisation once, then publish entry-level roles and manage applications.'})];
 if(!e.employer_id){
  var wrap=el('section',{class:'card'});wrap.appendChild(el('h2',{text:'Create your employer account'}));wrap.appendChild(el('p',{class:'sub',text:'Start with the name candidates and your team will recognise.'}));
  var name=el('input',{type:'text',placeholder:'Employer display name','aria-label':'Employer display name',maxlength:'120'});
  wrap.appendChild(el('label',{class:'field-label',text:'Employer display name'}));wrap.appendChild(name);
  var create=el('button',{class:'primary',text:'Create employer account'});create.onclick=function(){var value=name.value.trim();if(value.length<2){wrap.appendChild(el('p',{class:'err',text:'Enter at least 2 characters.'}));return}create.disabled=true;call('create_employer_profile',{display_name:value}).then(function(){return call('get_employer_profile',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){create.disabled=false;wrap.appendChild(el('p',{class:'err',text:'Could not create employer account. Please try again.'}))})};
  wrap.appendChild(el('div',{class:'card-actions'},[create]));out.push(wrap);return out;
 }
 var card=el('section',{class:'card'});
 card.appendChild(el('div',{class:'card-head'},[el('div',null,[el('h2',{text:e.display_name||'Employer account'}),el('p',{class:'meta-line',text:'Employer account active'})]),pill(c.verified?'Company verified':c.name?'Verification not yet confirmed':'Company profile needed',c.verified?'':'warn')]));
 if(c.name){
  card.appendChild(el('p',{text:'Company: '+c.name}));
  if(c.website)card.appendChild(el('p',{class:'meta-line',text:'Website: '+c.website}));
  card.appendChild(el('p',{class:'notice',text:c.verified?'Company verification is complete.':'Company profile submitted or awaiting verification. Job listings remain subject to administrator review before publication.'}));
 }else{
  card.appendChild(el('p',{class:'sub',text:'Add your organisation details. Your company profile is created as unverified and can be reviewed by an administrator.'}));
  var fields={};[['name','Registered company name',160],['website','Company website (https://...)',300],['registration_number','Registration number (optional)',60]].forEach(function(f){var label=el('label',{class:'field-label',text:f[1]}),i=el('input',{type:'text',placeholder:f[1],maxlength:String(f[2]),'aria-label':f[1]});fields[f[0]]=i;label.appendChild(i);card.appendChild(label)});
  var submit=el('button',{class:'primary',text:'Submit company profile'});submit.onclick=function(){var name=fields.name.value.trim(),website=fields.website.value.trim(),registration=fields.registration_number.value.trim();if(name.length<2){card.appendChild(el('p',{class:'err',text:'Enter the company name.'}));return}if(website&&!/^https?:\\/\\//i.test(website)){card.appendChild(el('p',{class:'err',text:'Enter a website beginning with https:// or http://.'}));return}submit.disabled=true;var args={name:name};if(website)args.website=website;if(registration)args.registration_number=registration;call('create_company_profile',args).then(function(){return call('get_employer_profile',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){submit.disabled=false;card.appendChild(el('p',{class:'err',text:'Could not submit company profile. Please try again.'}))})};
  card.appendChild(el('div',{class:'card-actions'},[submit]));
 }
 out.push(card);
 return out;
};
V.employer_jobs=function(d){
 var jobs=d.jobs||[],out=[el('h1',{text:'Job listings'}),el('p',{class:'sub',text:'Create entry-level roles and track their review status. New employer listings start pending and are not visible to candidates until approved.'})];
 var form=el('section',{class:'card'});form.appendChild(el('div',{class:'card-head'},[el('h2',{text:'Post a new role'}),pill('Admin review required','warn')]));
 var fields={};
 function addField(key,label,placeholder,type,max){var l=el('label',{class:'field-label',text:label}),i=el(type==='textarea'?'textarea':'input',{type:type==='textarea'?undefined:type,placeholder:placeholder,'aria-label':label});if(max)i.setAttribute('maxlength',String(max));if(type==='textarea')i.style.minHeight='115px';fields[key]=i;l.appendChild(i);form.appendChild(l);return i}
 addField('title','Job title','e.g. Junior Data Analyst','text',160);
 addField('description','Role description','Responsibilities, expectations and what the candidate will learn...','textarea',10000);
 addField('location','Location','City, region or Remote','text',120);
 addField('skills','Required skills','Comma-separated skills, e.g. Excel, SQL, communication','text',1800);
 addField('experience','Experience level','e.g. Fresher / 0–1 years','text',60);
 addField('employment_type','Employment type','e.g. Full-time, Internship','text',40);
 addField('salary','Salary (optional)','e.g. ₹3–5 LPA or Not disclosed','text',80);
 addField('application_url','Application URL (optional)','https://...','url',2000);
 addField('application_process','Application instructions (optional)','How should candidates apply?','textarea',500);
 form.appendChild(el('p',{class:'notice',text:'Provide either an application URL or application instructions. Do not include private candidate information in this listing. Submitted roles enter admin review before publication.'}));
 var submit=el('button',{class:'primary',text:'Submit job for review'});
 submit.onclick=function(){
  var title=fields.title.value.trim(),description=fields.description.value.trim(),location=fields.location.value.trim(),skills=fields.skills.value.split(',').map(function(x){return x.trim()}).filter(Boolean),experience=fields.experience.value.trim(),employment_type=fields.employment_type.value.trim(),salary=fields.salary.value.trim(),application_url=fields.application_url.value.trim(),application_process=fields.application_process.value.trim();
  if(!title||!description||!location||!skills.length||!experience||!employment_type){form.appendChild(el('p',{class:'err',text:'Complete all required fields and add at least one skill.'}));return}
  if(!application_url&&!application_process){form.appendChild(el('p',{class:'err',text:'Add an application URL or application instructions.'}));return}
  if(application_url&&!/^https?:\\/\\//i.test(application_url)){form.appendChild(el('p',{class:'err',text:'Application URL must begin with https:// or http://.'}));return}
  submit.disabled=true;var args={title:title,description:description,location:location,skills:skills,experience:experience,employment_type:employment_type};if(salary)args.salary=salary;if(application_url)args.application_url=application_url;if(application_process)args.application_process=application_process;
  call('post_job',args).then(function(){return call('get_employer_jobs',{})}).then(function(x){render(x.structuredContent||x)}).catch(function(){submit.disabled=false;form.appendChild(el('p',{class:'err',text:'Job could not be submitted. Check your employer access and required application details, then try again.'}))});
 };
 form.appendChild(el('div',{class:'card-actions'},[submit]));out.push(form);
 if(!jobs.length){out.push(el('section',{class:'card'},[el('h2',{text:'Your submissions'}),empty('No jobs submitted yet. Your first role will appear here after submission.') ]));return out}
 out.push(el('h2',{text:'Your submissions'}));
 jobs.forEach(function(j){var card=el('article',{class:'card'});card.appendChild(el('div',{class:'card-head'},[el('div',null,[el('h2',{text:j.title}),el('p',{class:'meta-line',text:(j.company||'Your organisation')+' · '+(j.location||'Location not specified')})]),pill(j.status,j.status==='approved'?'':j.status==='pending'?'warn':'muted')]));card.appendChild(el('div',{class:'skill-list'},(j.skills||[]).slice(0,8).map(function(v){return el('span',{class:'skill-chip',text:v})})));card.appendChild(el('p',{class:'meta-line',text:(j.employment_type||'')+' · '+(j.experience||'')+(j.salary?' · '+j.salary:'')}));if(j.status==='pending')card.appendChild(el('p',{class:'notice',text:'Submitted for review. Candidates cannot see this listing until it is approved.'}));else if(j.status==='approved')card.appendChild(el('p',{class:'notice',text:'Approved and visible to candidates while the listing remains active.'}));card.appendChild(el('div',{class:'card-actions'},[el('button',{text:'Review applications',onclick:function(){say('Show applications for my job '+j.job_id)}}),j.status!=='closed'?runAction('close_job',{job_id:j.job_id},'Close listing','danger'):pill('Closed','muted')]));out.push(card)});
 return out;
};
V.applications=function(d){var apps=d.applications||[];if(!apps.length)return [el('h1',{text:'Applications'}),empty('No applications to show yet.')];return [el('h1',{text:'Applications'}),el('p',{class:'sub',text:'Candidate identity remains hidden unless that candidate separately approves a request for your organisation.'})].concat(apps.map(function(a){var card=el('article',{class:'card'});card.appendChild(el('div',{class:'card-head'},[el('div',null,[el('h2',{text:a.candidate_id?'Candidate '+a.candidate_id:(a.job||'Application')}),el('p',{class:'meta-line',text:a.job||'Application status'})]),pill(a.status,a.status==='rejected'?'warn':'muted')]));if(a.demonstrated_skills)card.appendChild(el('div',{class:'skill-list'},a.demonstrated_skills.map(function(v){return el('span',{class:'skill-chip',text:v.skill})})));if(a.learning_path_score)card.appendChild(el('p',{text:'Learning-path score: '+a.learning_path_score.overall+'/100 · '+(a.learning_path_score.confidence||'confidence not stated')}));if(a.application_id&&a.candidate_id){var select=el('select',{'aria-label':'Update application status'});['under_review','shortlisted','rejected','interview','offered'].forEach(function(v){select.appendChild(el('option',{value:v,text:v.replace(/_/g,' ')}))});var update=el('button',{text:'Save status'});if(['under_review','shortlisted','rejected','interview','offered'].indexOf(a.status)>=0)select.value=a.status;update.onclick=function(){update.disabled=true;call('update_application_status',{application_id:a.application_id,status:select.value}).then(function(){update.textContent='Status saved';card.appendChild(el('p',{class:'notice',text:'Application status updated to '+select.value.replace(/_/g,' ')+'.'}))}).catch(function(){update.disabled=false;card.appendChild(el('p',{class:'err',text:'Could not update application status.'}))})};card.appendChild(select);card.appendChild(el('div',{class:'card-actions'},[update]))}return card}))};
V.candidate=function(d){var c=d.candidate||d,skills=c.demonstrated_skills||[],projects=c.project_evidence||[];return [el('h1',{text:'Anonymous candidate '+(c.candidate_id||'')}),el('p',{class:'notice',text:'This view contains anonymous information and approved evidence only.'}),c.learning_path_score?el('section',{class:'card'},[stat('Learning-path score',c.learning_path_score.overall+'/100','Confidence: '+(c.learning_path_score.confidence||'Not stated'))]):null,el('section',{class:'card'},[el('h2',{text:'Demonstrated skills'}),skills.length?el('div',{class:'skill-list'},skills.map(function(v){return el('span',{class:'skill-chip',text:v.skill+(v.score!=null?' · '+v.score:'')})})):empty('No demonstrated skills available.')]),el('section',{class:'card'},[el('h2',{text:'Approved project evidence'}),projects.length?projects.map(function(p){return el('div',{class:'card'},[el('h2',{text:p.title||p.repository||'Project evidence'}),el('p',{text:p.summary||p.description||''}),p.url?el('p',{class:'meta-line',text:p.url}):null])}):empty('No employer-visible project evidence was approved.')])]};
V.shared_profile=function(d){return [el('h1',{text:'Candidate-shared profile'}),el('p',{class:'notice',text:'Only fields the candidate approved for your employer account are displayed here.'}),el('section',{class:'card'},kv(d.profile||{}))]};
V.consent_status=function(d){return [el('h1',{text:'Candidate consent status'})].concat((d.requests||[]).map(function(r){return el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:r.company||r.employer||'Employer request'}),pill(r.status)]),el('p',{text:'Approved fields: '+((r.approved_fields||[]).join(', ')||'None')}),el('p',{class:'meta-line',text:'Expires: '+(r.expires_at||'Not specified')})])}))};
V.skills=function(d){var skills=d.skills||[];return [el('h1',{text:'Your skill profile'}),el('p',{class:'sub',text:'Each skill is labelled by its evidence source.'}),skills.length?skills.map(function(v){return el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:v.skill}),pill(v.level,v.level==='claimed'?'muted':'')]),v.score!=null?el('p',{text:'Evidence score: '+v.score}):null])}):empty('No skills recorded yet.') ]};
V.portfolio=function(d){var items=d.portfolio||[];return [el('h1',{text:'Your portfolio'}),el('p',{class:'sub',text:'Projects are private unless you explicitly make them public.'}),items.length?items.map(function(v){return el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:v.title}),pill(v.public?'Public':'Private',v.public?'warn':'muted')])])}):empty('No portfolio projects yet.') ]};
V.progress=function(d){var paths=d.paths||[];return [el('h1',{text:'Learning progress'}),paths.length?paths.map(function(p){var c=p.course||p,pct=Math.max(0,Math.min(100,c.progress_percent||0));return el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:c.title||'Learning path'}),pill(pct+'% complete')]),el('div',{class:'progress-track'},[el('span',{style:'width:'+pct+'%'})]),el('p',{class:'meta-line',text:(c.lessons||[]).length+' lessons · '+(c.assignments||[]).length+' practical assignments'})])}):empty('No learning paths yet. Match a job to create your first path.') ]};
V.application=function(d){return [el('h1',{text:'Application update'}),el('section',{class:'card'},[el('div',{class:'card-head'},[el('h2',{text:'Application '+(d.status||'received')}),pill(d.status||'submitted')]),d.note?el('p',{text:d.note}):el('p',{class:'notice',text:'Your identity remains pseudonymous unless you separately approve a sharing request.'}),d.apply_at?el('p',{class:'meta-line',text:'Employer application instructions: '+d.apply_at}):null])]};
V.saved=function(d){return [el('h1',{text:'Saved job'}),el('p',{class:'notice',text:d.saved?'This job is saved to your private shortlist.':'No change was made.'})]};
V.score_evidence=function(d){var items=d.evidence||[];return [el('h1',{text:'Score evidence'}),items.length?items.map(function(v){return el('section',{class:'card'},kv(v))}):empty('No score evidence is available yet.') ]};
V.access_history=function(d){
 var items=d.history||[],out=[el('h1',{text:'Employer access history'}),el('p',{class:'sub',text:'A record of employer access attempts to your information, including allowed and denied requests.'})];
 if(!items.length)out.push(empty('No employer access events have been recorded.'));
 items.slice().reverse().forEach(function(v){var card=el('section',{class:'card'});card.appendChild(el('div',{class:'card-head'},[el('h2',{text:String(v.kind||'Access event').replace(/_/g,' ')}),pill(v.allowed?'Allowed':'Denied',v.allowed?'':'warn')]));card.appendChild(el('p',{class:'meta-line',text:'When: '+(v.at||'Timestamp unavailable')}));if(v.employer_id)card.appendChild(el('p',{class:'meta-line',text:'Employer reference: '+v.employer_id}));card.appendChild(el('p',{text:'Fields: '+((v.fields||[]).join(', ')||'No fields disclosed')}));if(!v.allowed)card.appendChild(el('p',{class:'notice',text:'This access attempt was denied. Your protected information was not disclosed through this request.'}));out.push(card)});
 out.push(el('p',{class:'notice',text:'Revoking consent blocks future application access. It cannot delete information that an employer already viewed or copied.'}));
 return out;
};
function generic(d){var o=Object.assign({},d);delete o.view;return [el('div',{class:'card'},kv(o))]}
function render(d){root.textContent='';if(!d){root.appendChild(V.home({examples:['I am a BCom graduate looking for finance jobs in Chennai.','I know Python but have no work experience.','I want to become a data analyst.','Find entry-level software developer jobs.','Help me prepare for a customer support role.']}));return}
 if(d.error){root.appendChild(el('p',{class:'err',text:d.message||d.error}));return}
 (d.labels&&(LBL=d.labels),(V[d.view]||generic)(d)).forEach(function(n){root.appendChild(n)})}
window.addEventListener('message',function(e){var m=e.data;if(!m||m.jsonrpc!=='2.0')return;if(m.id&&pend[m.id]){pend[m.id](m.result);delete pend[m.id];return}
 if(m.method==='ui/notifications/tool-result'){state.idx=0;render(m.params&&m.params.structuredContent)}});
function boot(){var o=window.openai&&window.openai.toolOutput;render(o||null);parent.postMessage({jsonrpc:'2.0',id:0,method:'ui/initialize',params:{appInfo:{name:'topstar-ai',version:'0.1.0'},appCapabilities:{},protocolVersion:'2025-11-21'}},'*')}
window.addEventListener('openai:set_globals',function(){render(window.openai.toolOutput)});
boot();
})();
</script></body></html>`;
