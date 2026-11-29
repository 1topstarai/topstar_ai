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
a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #a7c981;outline-offset:3px;border-radius:4px}\nbutton:disabled{cursor:not-allowed;opacity:.55}\n::selection{background:#dcebc9;color:#20352a}\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important;animation:none!important}}
input,select,textarea{font:inherit;font-size:14px;padding:13px 14px;border-radius:9px;border:1px solid #dce5d7;background:#fff;color:#20352a;width:100%;box-sizing:border-box}
input::placeholder{color:#9aa69a}
.err{color:#b53e35;background:#fff0ee;padding:9px 11px;border-radius:8px}
.bar{height:7px;background:#edf1e9;border-radius:9px;overflow:hidden}.bar>i{display:block;height:7px;background:#8eb75d;border-radius:9px}
#root>h1:first-child{font-size:25px}
#root>p.sub:first-of-type{font-size:13px}
@media(max-width:440px){body{padding:12px}.card{padding:12px}button{padding:8px 10px}}
</style></head><body><main id="root" aria-live="polite"></main>
<script>
(function(){
var root=document.getElementById('root'),state={idx:0};
function el(t,a,k){var e=document.createElement(t);if(a)for(var x in a){if(x==='class')e.className=a[x];else if(x==='text')e.textContent=a[x];else if(x.slice(0,2)==='on')e[x]=a[x];else e.setAttribute(x,a[x]);}(k||[]).forEach(function(c){if(c)e.appendChild(c)});return e}
function call(name,args){var o=window.openai;if(o&&o.callTool)return o.callTool(name,args||{});return rpc('tools/call',{name:name,arguments:args||{}})}
var pend={},nid=1;function rpc(m,p){return new Promise(function(r){var id=nid++;pend[id]=r;parent.postMessage({jsonrpc:'2.0',id:id,method:m,params:p},'*')})}
function say(t){var o=window.openai;if(o&&o.sendFollowUpMessage)o.sendFollowUpMessage({prompt:t});else parent.postMessage({jsonrpc:'2.0',method:'ui/message',params:{role:'user',content:[{type:'text',text:t}]}},'*')}
function kv(o){return Object.keys(o||{}).map(function(k){var v=o[k];return el('p',{text:k.replace(/_/g,' ')+': '+(typeof v==='object'?JSON.stringify(v):v)})})}
var V={},LBL={};
V.home=function(d){var L=d.labels||{};return [el('h1',{text:'topstar.ai'}),el('p',{class:'sub',text:L.headline||'Find your next opportunity.'}),el('p',{class:'sub',text:L.subheading||'Discover jobs. Build skills. Prove what you can do.'}),
 (function(){var i=el('input',{type:'search','aria-label':L.placeholder||'What job do you want?',placeholder:L.placeholder||'What job do you want?'});i.onkeydown=function(e){if(e.key==='Enter'&&i.value)say('Find jobs: '+i.value)};return i})(),
 el('div',{class:'row'},[el('button',{class:'primary',text:'Build my private profile',onclick:function(){call('get_candidate_profile',{}).then(function(r){render(r.structuredContent||r)})}})]),
 el('h2',{text:'Try'}),el('div',{class:'row'},(d.examples||[]).map(function(x){return el('button',{text:x,onclick:function(){say(x)}})}))]};
V.jobs=function(d){var j=d.jobs||[];if(!j.length)return [el('p',{text:'No matching listings. Nothing is invented; try different words.'})];
 LBL=d.labels||{};var x=j[Math.min(state.idx,j.length-1)];return [el('p',{class:'sub',text:'Job '+(state.idx+1)+' of '+j.length}),jobCard(x),
 el('div',{class:'row'},[el('button',{text:LBL.previous||'Previous',onclick:function(){state.idx=Math.max(0,state.idx-1);render(d)}}),el('button',{text:LBL.next||'Next',onclick:function(){state.idx=Math.min(j.length-1,state.idx+1);render(d)}})])]};
function jobCard(x){return el('article',{class:'card'},[el('h2',{text:x.title}),el('p',{text:x.company+' - '+x.location}),
 el('div',{class:'row'},[x.is_demo?el('span',{class:'tag demo',text:'DEMO LISTING'}):null,el('span',{class:'tag',text:x.employment_type}),el('span',{class:'tag',text:x.experience}),x.salary?el('span',{class:'tag',text:x.salary}):null].concat((x.skills||[]).map(function(s){return el('span',{class:'tag',text:s})}))),
 el('p',{text:String(x.description||'').slice(0,240)}),el('p',{class:'sub',text:'Source: '+x.source+' - last verified: '+(x.last_verified_at||'unknown')+(x.deadline?' - deadline: '+x.deadline:'')}),
 el('div',{class:'row'},[el('button',{text:LBL.view_job||'View job',onclick:function(){say('Show details for job '+x.job_id)}}),el('button',{text:LBL.save_job||'Save job',onclick:function(){call('save_job',{job_id:x.job_id})}}),el('button',{text:LBL.learn_skills||'Learn skills for this job',onclick:function(){say('Create a learning path for job '+x.job_id)}}),el('button',{class:'primary',text:LBL.apply||'Apply',onclick:function(){say('Apply for job '+x.job_id)}})])])}
V.job=function(d){return [jobCard(d.job)]};
V.matches=function(d){return (d.matches||[]).map(function(m){return el('div',{class:'card'},[el('p',{text:m.fit_percent+'% fit'}),jobCard(m.job)])})};
V.course=function(d){var c=d.course||d;return [el('h1',{text:c.title}),el('div',{class:'bar'},[el('i',{style:'width:'+(c.progress_percent||0)+'%'})]),el('p',{class:'sub',text:(c.progress_percent||0)+'% - '+(d.estimated_minutes||0)+' min estimated'+(c.generated_by&&!c.reviewed?' - AI/template generated, not yet admin reviewed':'')}),
 el('h2',{text:'Lessons'})].concat((c.lessons||[]).map(function(l){return el('div',{class:'card row'},[el('span',{text:(l.completed?'[done] ':'')+l.title+' ('+l.minutes+' min)'}),el('button',{text:'Start',onclick:function(){say('Teach lesson '+l.lesson_id)}})])})).concat([el('h2',{text:'Practical assignments'})]).concat((c.assignments||[]).map(function(a){return el('div',{class:'card',text:a.title+' (id '+a.assignment_id+')'})})).concat([el('p',{class:'sub',text:c.note||''})])};
V.lesson=function(d){return [el('h1',{text:d.title}),el('h2',{text:'Objectives'}),el('ul',null,(d.objectives||[]).map(function(o){return el('li',{text:o})})),el('p',{text:d.explanation}),el('p',{text:d.example}),el('p',{text:'Exercise: '+d.exercise}),el('h2',{text:'Questions'})].concat((d.questions||[]).map(function(q){return el('div',{class:'card'},[el('p',{text:q.q})].concat(q.options.map(function(o,i){return el('p',{text:(i+1)+'. '+o})})))})).concat([el('p',{class:'sub',text:d.notice})])};
V.score=function(d){var s=d.score;if(!s)return [el('p',{text:'No score yet. Complete assignments and assessments to earn evidence.'})];
 return [el('h1',{text:'Learning Path Score: '+s.overall+'/100'}),el('p',{class:'sub',text:'Confidence: '+s.confidence+' - model '+s.model_version}),el('h2',{text:'Skills'})].concat(Object.keys(s.skill_scores||{}).map(function(k){return el('p',{text:k+': '+s.skill_scores[k]})})).concat([el('p',{class:'sub',text:s.disclaimer})])};
V.plans=function(d){return (d.plans||[]).map(function(p){return el('div',{class:'card'},[el('h2',{text:p.kind==='fresher'?'topstar.ai - FRESHER ACCESS':'topstar.ai - EMPLOYER PLAN'}),el('p',{text:'USD $'+p.amount_usd+(p.interval==='monthly'?'/month':' one-time')}),el('button',{class:'primary',text:p.kind==='fresher'?'Pay $'+p.amount_usd+' and activate access':'Subscribe for $'+p.amount_usd+'/month',onclick:function(){say(p.kind==='fresher'?'Create my fresher payment':'Create my employer subscription')}})])})};
function pay(d){return [el('h2',{text:'Secure checkout on PayU'}),el('p',{text:'USD '+d.amount_usd}),el('p',{class:'sub',text:'Access activates only after PayU confirms the payment to our server. Returning to this page does not activate anything.'}),
 el('button',{class:'primary',text:'Open PayU checkout',onclick:function(){var o=window.openai;if(o&&o.openExternal)o.openExternal({href:d.checkout_url});else rpc('ui/open-link',{url:d.checkout_url})}})]}
V.pay_fresher=pay;V.pay_employer=pay;
V.privacy=function(d){return [el('h1',{text:'Privacy'})].concat(kv(d.settings)).concat([el('p',{class:'sub',text:d.explanation||''})])};
V.profile=function(d){
 var p=d.profile||{},fields=[
  ['age','Age','number'],['gender','Gender (optional)','text'],['country','Country','text'],['city','City / location','text'],
  ['college_name','College / university','text'],['degree','Degree / course','text'],['cgpa','CGPA / percentage','text'],
  ['preferred_role','Preferred job role','text'],['language','Preferred language (en, ta, hi, te, kn, ml)','text'],
  ['internship_experience','Internships (company and role, or None)','text'],['certifications','Certifications (or None)','text']
 ],inputs={};
 var form=el('div',{class:'card'});form.appendChild(el('h1',{text:'Your fresher profile'}));
 form.appendChild(el('p',{class:'sub',text:'No resume or name required. These details are private by default.'}));
 fields.forEach(function(f){var label=el('label',{text:f[1]});var i=el('input',{type:f[2],name:f[0],placeholder:f[1],value:p[f[0]]==null?'':String(p[f[0]])});i.style.margin='5px 0 12px';inputs[f[0]]=i;form.appendChild(label);form.appendChild(i)});
 form.appendChild(el('p',{class:'sub',text:'Your name, email, phone, age and gender are not shown to employers in anonymous discovery. College, CGPA, internships and certifications require your separate approval before direct sharing.'}));
 form.appendChild(el('button',{class:'primary',text:'Save private profile',onclick:function(){
  var payload={};fields.forEach(function(f){var v=inputs[f[0]].value.trim();if(v)payload[f[0]]=f[0]==='age'?Number(v):v});
  call('save_candidate_profile',payload).then(function(){return call('get_candidate_profile',{})}).then(function(r){render(r.structuredContent||r)}).catch(function(){root.appendChild(el('p',{class:'err',text:'Could not save profile. Please try again.'}))});
 }}));
 return [form];
};
V.share_requests=function(d){return [el('h1',{text:'Sharing requests'})].concat((d.requests||[]).map(function(r){return el('div',{class:'card'},[el('p',{text:r.employer+(r.company?' ('+r.company+')':'')+(r.employer_verified?' - verified':' - unverified')}),el('p',{text:'Fields: '+(r.requested_fields||[]).join(', ')}),el('p',{text:'Reason: '+r.reason+' | Purpose: '+r.purpose}),el('p',{class:'sub',text:'Status: '+r.status+' - expires '+r.expires_at})].concat(r.status==='pending'?[el('p',{class:'sub',text:'Nothing is shared until you approve specific fields.'})]:[]))})) };
V.candidates=function(d){return (d.candidates||[]).map(function(c){return el('div',{class:'card'},[el('h2',{text:'Candidate #'+c.candidate_id}),el('p',{text:'Target role: '+(c.preferred_role||'n/a')}),c.general_location?el('p',{text:'Location: '+c.general_location}):null,c.learning_path_score?el('p',{text:'Learning-path score: '+c.learning_path_score.overall+'/100 ('+c.learning_path_score.confidence+' confidence)'}):null,el('p',{text:'Skills: '+(c.demonstrated_skills||[]).map(function(s){return s.skill+' '+s.score}).join(', ')}),el('button',{text:'Request introduction',onclick:function(){say('Request an introduction to candidate '+c.candidate_id)}})])})};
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
