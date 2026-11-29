import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/supabase/server";
import { Stat } from "@/components/admin/Table";
import { reviewAdminEvaluation } from "../actions";

export const dynamic = "force-dynamic";
export default async function Assessments(){
 const me=await currentUser(),s=await getStore();await audit(me!.id,"admin.assessments_viewed",null);
 const evaluations=(await s.select("assignment_evaluations")).sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||""))).slice(0,200);
 const reviewed=evaluations.filter(e=>e.admin_reviewed).length;
 return <div className="admin-page"><div className="admin-page-heading"><div><div className="admin-eyebrow">ASSESSMENT QUALITY</div><h1>Assessment review</h1><p>Human-review assignment evaluation scores and retain a record of the review.</p></div><span className="admin-count">Latest {evaluations.length}</span></div>
 <section className="admin-stat-grid"><Stat label="Evaluations" value={evaluations.length}/><Stat label="Human reviewed" value={reviewed}/><Stat label="Awaiting review" value={evaluations.length-reviewed}/></section>
 {!evaluations.length?<section className="admin-panel"><div className="admin-empty"><span>No assignment evaluations</span><small>Submissions appear here after evaluation.</small></div></section>:<section className="admin-panel"><div className="admin-panel-heading"><div><div className="admin-eyebrow">REVIEW QUEUE</div><h2>Recent evaluations</h2><span className="admin-panel-note">Candidate identifiers are not shown in this workspace.</span></div></div><ul className="admin-job-list">{evaluations.map(e=><li key={e.id} className="admin-job-row"><div className="admin-job-main"><div className="admin-job-title">{e.skill||"Assignment evaluation"}</div><div className="admin-job-meta">Evaluator: {e.evaluator||"unknown"} · Current score: {e.score}/100</div><div className="admin-job-tags"><span className="admin-status admin-status-muted">{e.admin_reviewed?"HUMAN REVIEWED":"PENDING REVIEW"}</span>{e.created_at&&<span>{String(e.created_at).slice(0,10)}</span>}</div>{e.review_note&&<p>{e.review_note}</p>}</div>
 <form action={reviewAdminEvaluation} className="admin-control-form admin-review-form"><input type="hidden" name="id" value={e.id}/><label>Reviewed score<input type="number" name="score" min="0" max="100" step="1" defaultValue={e.score} required/></label><label>Review note<textarea name="note" maxLength={500} defaultValue={e.review_note||""} placeholder="Reason for confirming or changing this score"/></label><label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required/> I reviewed this evaluation</label><button className="admin-submit">Save human review</button></form></li>)}</ul></section>}
 <div className="admin-notice"><strong>Assessment fairness</strong><p>Review the submission against the published rubric. A score change triggers a candidate score recalculation. Keep the review note factual and specific.</p></div></div>;
}
