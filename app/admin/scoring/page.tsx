import { getStore } from "@/lib/store";
import { audit } from "@/lib/audit";
import { currentUser } from "@/lib/supabase/server";
import { DEFAULT_WEIGHTS, SCORING_MODEL_VERSION } from "@/lib/scoring";
import { Stat } from "@/components/admin/Table";
import { setAdminScoreWeights, resolveAdminScoreDispute } from "../actions";

export const dynamic = "force-dynamic";
export default async function Scoring(){
 const me=await currentUser(),s=await getStore();await audit(me!.id,"admin.scoring_viewed",null);
 const [setting]=await s.select("platform_settings",{key:"score_weights"}),weights={...DEFAULT_WEIGHTS,...(setting?.value||{})};
 const disputes=(await s.select("score_disputes")).sort((a,b)=>String(b.created_at||"").localeCompare(String(a.created_at||"")));
 const open=disputes.filter(d=>d.status==="pending");
 return <div className="admin-page"><div className="admin-page-heading"><div><div className="admin-eyebrow">SCORING GOVERNANCE</div><h1>Score governance</h1><p>Manage evidence weights and review candidate score disputes.</p></div><span className="admin-count">Model {SCORING_MODEL_VERSION}</span></div>
 <section className="admin-stat-grid"><Stat label="Open disputes" value={open.length}/><Stat label="Resolved disputes" value={disputes.length-open.length}/><Stat label="Model version" value={SCORING_MODEL_VERSION}/></section>
 <section className="admin-panel"><div className="admin-panel-heading"><div><div className="admin-eyebrow">EVIDENCE WEIGHTS</div><h2>Learning Path Score weights</h2><span className="admin-panel-note">Weights must be between 0 and 1 and sum to exactly 1. Changes apply to new scores.</span></div></div>
 <form action={setAdminScoreWeights} className="admin-control-form admin-weight-grid">
 {(["practical","assessments","coverage","projects"] as const).map(k=><label key={k}>{k==="practical"?"Practical assignments":k==="assessments"?"Assessments":k==="coverage"?"Job competency coverage":"Verified project evidence"}<input type="number" name={k} min="0" max="1" step="0.01" defaultValue={weights[k]} required/></label>)}
 <p className="admin-footnote">Current weights: {Object.entries(weights).map(([k,v])=>k+" "+Math.round(Number(v)*100)+"%").join(" · ")}</p><label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required/> I confirm the new weights sum to 100% and are appropriate.</label><button className="admin-submit">Save score weights</button></form></section>
 <section className="admin-panel"><div className="admin-panel-heading"><div><div className="admin-eyebrow">CANDIDATE APPEALS</div><h2>Score disputes</h2></div></div>
 {!disputes.length?<div className="admin-empty"><span>No score disputes</span><small>Candidate challenges will appear here.</small></div>:<ul className="admin-job-list">{disputes.map(d=><li key={d.id} className="admin-job-row"><div className="admin-job-main"><div className="admin-job-title">Dispute {d.id.slice(0,8)}</div><div className="admin-job-meta">Status: {d.status} · Submitted: {String(d.created_at||"").slice(0,10)}</div><p>{d.reason||"No reason supplied"}</p>{d.resolution_note&&<p>Resolution: {d.resolution_note}</p>}</div>{d.status==="pending"&&<form action={resolveAdminScoreDispute} className="admin-control-form"><input type="hidden" name="id" value={d.id}/><label>Resolution note<textarea name="note" maxLength={500} placeholder="Explain the decision"/></label><label>Decision<select name="status" defaultValue="upheld"><option value="upheld">Uphold dispute and recalculate score</option><option value="rejected">Reject dispute</option></select></label><label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required/> I reviewed the evidence and decision</label><button className="admin-submit">Resolve dispute</button></form>}</li>)}</ul>}</section>
 <div className="admin-notice"><strong>Scoring integrity</strong><p>Missing evidence sources are excluded and remaining weights are normalised. GitHub is optional and its absence must not reduce a score. The score is not a certification or guarantee of employability.</p></div></div>;
}
