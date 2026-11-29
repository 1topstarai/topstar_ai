import Link from "next/link";

export const metadata = {
  title: "Compare career and learning platforms · topstar.ai",
  description: "Compare Topstar AI with job, recruitment and online learning platforms.",
};

const platforms = [
  { name: "Topstar AI", focus: "Career + hiring" },
  { name: "LinkedIn", focus: "Networking + jobs" },
  { name: "Naukri", focus: "Recruitment" },
  { name: "Indeed", focus: "Job search" },
  { name: "Internshala", focus: "Internships" },
  { name: "Coursera", focus: "Online learning" },
  { name: "Udemy", focus: "Online learning" },
  { name: "edX", focus: "Online learning" },
  { name: "Udacity", focus: "Tech education" },
  { name: "SWAYAM", focus: "Online learning" },
];

const comparison = [
  { feature: "Job search & discovery", values: ["yes", "yes", "yes", "yes", "yes", "no", "no", "no", "some", "no"] },
  { feature: "Fresher / entry-level focus", values: ["yes", "some", "yes", "some", "yes", "some", "some", "some", "some", "some"] },
  { feature: "Internship discovery", values: ["yes", "yes", "some", "some", "yes", "no", "no", "no", "no", "no"] },
  { feature: "Employer recruitment tools", values: ["yes", "yes", "yes", "yes", "yes", "no", "no", "no", "no", "no"] },
  { feature: "Professional profile", values: ["yes", "yes", "yes", "some", "yes", "some", "some", "some", "some", "some"] },
  { feature: "Resume support", values: ["yes", "some", "yes", "yes", "yes", "some", "some", "some", "some", "some"] },
  { feature: "Online courses", values: ["some", "yes", "some", "some", "yes", "yes", "yes", "yes", "yes", "yes"] },
  { feature: "University-backed learning", values: ["no", "no", "no", "no", "no", "yes", "no", "yes", "some", "yes"] },
  { feature: "Professional certificates", values: ["some", "yes", "some", "some", "yes", "yes", "some", "yes", "yes", "some"] },
  { feature: "Technology & coding education", values: ["some", "yes", "some", "some", "yes", "yes", "yes", "yes", "yes", "yes"] },
  { feature: "Career development resources", values: ["yes", "yes", "yes", "yes", "yes", "yes", "some", "yes", "yes", "some"] },
  { feature: "AI-assisted career workflows", values: ["yes", "some", "some", "yes", "some", "some", "some", "some", "some", "some"] },
  { feature: "ChatGPT integration", values: ["yes", "no", "no", "no", "no", "no", "no", "no", "no", "no"] },
];

function CapabilityMark({ value }: { value: string }) {
  if (value === "yes") return <span className="comparison-mark comparison-yes" aria-label="Core offering">✓</span>;
  if (value === "some") return <span className="comparison-mark comparison-some" aria-label="Supporting or limited offering">◐</span>;
  return <span className="comparison-mark comparison-no" aria-label="Not a core offering">—</span>;
}


export default function ComparePage() {
  return (
    <main className="page-frame">
      <div className="page-topline">
        <Link href="/" className="brand" aria-label="topstar.ai home"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link>
        <Link href="/connect" className="page-back">Connect to ChatGPT ↗</Link>
      </div>
      <header className="page-intro">
        <div className="page-kicker">CAREER · LEARNING · PROFESSIONAL GROWTH</div>
        <h1>Compare career & learning platforms</h1>
        <p>See how Topstar AI compares with platforms focused on jobs, recruitment, internships and online education.</p>
      </header>
      <section className="comparison-section" aria-labelledby="comparison-heading">
        <div className="comparison-intro">
          <h2 id="comparison-heading">Topstar AI vs other platforms</h2>
          <p>Compare platforms by their main capabilities. Some specialize in jobs and recruitment; others focus on online education and professional skills.</p>
        </div>
        <div className="comparison-legend" aria-label="Comparison legend">
          <span><CapabilityMark value="yes" /> Core offering</span>
          <span><CapabilityMark value="some" /> Supporting or limited offering</span>
          <span><CapabilityMark value="no" /> Not a core offering</span>
        </div>
        <div className="comparison-table-wrap" role="region" aria-label="Scrollable platform feature comparison" tabIndex={0}>
          <table className="comparison-table">
            <thead><tr><th scope="col">Capabilities</th>{platforms.map((platform) => <th scope="col" key={platform.name}><span>{platform.name}</span><small>{platform.focus}</small></th>)}</tr></thead>
            <tbody>{comparison.map((row) => <tr key={row.feature}><th scope="row">{row.feature}</th>{row.values.map((value, index) => <td key={platforms[index].name}><CapabilityMark value={value} /></td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="comparison-footnote">Indicative comparison reviewed against provider-published product information on 30 November 2026. Marks describe the platform's broad public offering, not every plan, region or partner integration. A dash means not a core product focus, not proof that no related feature exists. Verify current availability and terms with each provider.</p>
        <details className="comparison-sources">
          <summary>Review the platform sources</summary>
          <ul>
            <li><a href="https://in.linkedin.com/jobs" target="_blank" rel="noreferrer">LinkedIn Jobs</a> · <a href="https://in.linkedin.com/learning/" target="_blank" rel="noreferrer">LinkedIn Learning</a></li>
            <li><a href="https://www.naukri.com/blog/how-naukri-works/" target="_blank" rel="noreferrer">Naukri jobseeker journey</a> · <a href="https://www.naukri.com/recruit/job-posting" target="_blank" rel="noreferrer">Naukri recruiter tools</a></li>
            <li><a href="https://in.indeed.com/hire/resources/howtohub/hiring-guide-how-to-use-indeeds-employer-tools" target="_blank" rel="noreferrer">Indeed employer tools</a></li>
            <li><a href="https://internship.aicte-india.org/internships/internshala" target="_blank" rel="noreferrer">Internshala internship and training information</a></li>
            <li><a href="https://www.coursera.org/browse" target="_blank" rel="noreferrer">Coursera course catalogue</a> · <a href="https://www.udemy.com/" target="_blank" rel="noreferrer">Udemy course catalogue</a></li>
            <li><a href="https://www.edx.org/courses" target="_blank" rel="noreferrer">edX courses and certificates</a> · <a href="https://support.udacity.com/hc/en-us/articles/360015664831-What-is-a-Nanodegree-Program" target="_blank" rel="noreferrer">Udacity Nanodegree</a></li>
            <li><a href="https://www.swayam.gov.in/faq" target="_blank" rel="noreferrer">SWAYAM course and certificate FAQ</a></li>
          </ul>
        </details>
        <div className="comparison-cta">
          <strong>Learn. Prepare. Connect. Grow.</strong>
          <p>Explore Topstar AI’s supported career and hiring workflows for Freshers and Employers.</p>
          <div><Link href="/pricing" className="page-back">View plans ↗</Link><Link href="/auth/login?role=fresher" className="page-back">Join as a Fresher ↗</Link><Link href="/auth/login?role=employer" className="page-back">Join as an Employer ↗</Link></div>
        </div>
      </section>
    </main>
  );
}
