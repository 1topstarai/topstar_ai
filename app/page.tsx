import Link from "next/link";
import PromotionBanner from "@/components/PromotionBanner";

export const dynamic = "force-dynamic";

const pathways = [
  { number: "01", title: "Find roles that fit", detail: "Explore real entry-level opportunities matched to the skills you have and the ones you want to build." },
  { number: "02", title: "Build the missing skills", detail: "Follow a focused learning path with short lessons, practical assignments and clear feedback." },
  { number: "03", title: "Show what you can do", detail: "Turn completed work into evidence-backed skills. Your profile stays private until you choose otherwise." },
];

const roleIdeas = ["Software developer", "Data analyst", "Digital marketing", "Customer support"];

function Brand() {
  return <Link href="/" className="brand" aria-label="topstar.ai home"><span className="brand-mark">t<span>✳</span></span><span>topstar<span className="brand-dot">.</span>ai</span></Link>;
}

export default function Home() {
  return (
    <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <main id="main-content" tabIndex={-1} className="site-shell">
      <PromotionBanner />
      <header className="top-nav">
        <Brand />
        <nav className="nav-links" aria-label="Main navigation">
          <Link href="/explore">Explore</Link>
          <Link href="/compare">Compare</Link>
          <a href="#how-it-works">How it works</a>
          <a href="#privacy">Privacy first</a>
          <Link href="/connect">ChatGPT app</Link>
        </nav>
        <div className="nav-actions">
          <Link className="nav-signin" href="/auth/login">Sign in</Link>
          <Link className="button button-dark button-small" href="/auth/login?role=fresher">Get started <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A clearer start to your career</div>
          <h1>Your first job<br />starts with <span>your potential.</span></h1>
          <p className="hero-lede">Find entry-level work, learn the skills employers ask for, and prove what you can do — one step at a time.</p>
          <div className="hero-actions">
            <Link className="button button-dark" href="/connect">Explore in ChatGPT <span aria-hidden="true">↗</span></Link>
            <Link className="button button-light" href="/auth/login?role=fresher">Create your profile</Link>
          </div>
          <div className="hero-proof"><span className="proof-icon">✓</span><span>Private by default</span><i /> <span>No resume required to get started</span></div>
        </div>

        <div className="hero-art" role="img" aria-label="Illustration of a personalized career path">
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="art-spark spark-one">✳</div><div className="art-spark spark-two">✦</div>
          <div className="path-card">
            <div className="path-card-top"><span className="mini-label">YOUR NEXT CHAPTER</span><span className="live-pill"><i /> IN PROGRESS</span></div>
            <div className="path-role">Junior data<br /><em>analyst</em></div>
            <div className="path-divider" />
            <div className="path-step"><span className="step-check">✓</span><span><b>Excel foundations</b><small>Lesson completed</small></span><span className="step-state">DONE</span></div>
            <div className="path-step"><span className="step-number">2</span><span><b>SQL essentials</b><small>Next in your path</small></span><span className="step-arrow">↗</span></div>
            <div className="path-step muted-step"><span className="step-number">3</span><span><b>Build a real project</b><small>Put your skills to work</small></span></div>
            <div className="path-progress"><span /><span /><span /></div>
            <div className="path-footer"><span>YOUR LEARNING PATH</span><b>01 / 03</b></div>
          </div>
          <div className="floating-note"><span className="note-icon">✦</span><span><b>Skills, not just claims</b><small>Show your work with evidence</small></span></div>
          <div className="art-caption">A little progress, every day.</div>
        </div>
      </section>

      <section className="role-strip" aria-label="Popular career goals">
        <span className="role-strip-label">START WITH A GOAL</span>
        <div className="role-chips">{roleIdeas.map((role) => <Link key={role} href="/connect">{role}<span aria-hidden="true">↗</span></Link>)}</div>
      </section>

      <section className="how-section" id="how-it-works">
        <div className="section-heading">
          <div><div className="eyebrow">FROM CURIOUS TO CAREER-READY</div><h2>A practical path.<br /><span>Not another job board.</span></h2></div>
          <p>Get more than a list of vacancies. Understand what a role needs, close the skill gaps, and build proof along the way.</p>
        </div>
        <div className="pathway-grid">
          {pathways.map((item) => <article className="pathway-card" key={item.number}><span className="pathway-number">{item.number}</span><div className="pathway-arrow">↗</div><h3>{item.title}</h3><p>{item.detail}</p></article>)}
        </div>
      </section>

      <section className="privacy-section" id="privacy">
        <div className="privacy-visual"><div className="privacy-lock">⌑</div><div className="privacy-ring" /><div className="privacy-caption">YOU’RE IN CONTROL</div></div>
        <div className="privacy-copy"><div className="eyebrow">YOUR CAREER. YOUR CALL.</div><h2>Your details stay<br /><span>yours.</span></h2><p>Your profile starts private. Employers can only discover an anonymous skills profile if you opt in. If an employer wants to know more, you decide exactly what to share, with whom, and why.</p><ul><li><span>✓</span> Private by default — no public resume</li><li><span>✓</span> Anonymous discovery is always optional</li><li><span>✓</span> Approve or decline each employer request</li></ul><Link className="text-link" href="/privacy">Read our privacy approach <span>→</span></Link></div>
      </section>

      <section className="closing-cta">
        <div><div className="eyebrow">YOUR NEXT STEP IS YOURS</div><h2>Start where you are.<br /><span>Grow from there.</span></h2></div>
        <Link className="button button-cream" href="/auth/login?role=fresher">Build your private profile <span aria-hidden="true">↗</span></Link>
        <div className="cta-star">✳</div>
      </section>

      <footer className="site-footer"><Brand /><span>Make your next move count.</span><div><Link href="/privacy">Privacy</Link><Link href="/compare">Compare platforms</Link><Link href="/connect">Connect to ChatGPT</Link><Link href="/auth/login?role=employer">For employers</Link></div><small>© {new Date().getFullYear()} topstar.ai</small></footer>
    </main>
    </>
  );
}
