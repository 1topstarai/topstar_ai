export const SCORING_MODEL_VERSION = "lps-1.0.0";

export type Weights = { practical: number; assessments: number; coverage: number; projects: number };
export const DEFAULT_WEIGHTS: Weights = { practical: 0.4, assessments: 0.3, coverage: 0.2, projects: 0.1 };

export type Components = Partial<Record<keyof Weights, number | null>>; // each 0..100 or null = no evidence

export function validateWeights(w: Weights) {
  const sum = w.practical + w.assessments + w.coverage + w.projects;
  if (Object.values(w).some((x) => x < 0 || x > 1) || Math.abs(sum - 1) > 1e-6) throw new Error("weights must be in [0,1] and sum to 1");
}

/**
 * Overall score = weighted mean over the sources that actually have evidence
 * (weights re-normalised). Missing sources (e.g. no GitHub) are not penalised.
 * Watching lessons contributes nothing: only graded evidence is accepted.
 */
export function computeScore(c: Components, weights: Weights = DEFAULT_WEIGHTS, evidenceCount = 0) {
  validateWeights(weights);
  const keys = Object.keys(weights) as (keyof Weights)[];
  const included = keys.filter((k) => typeof c[k] === "number");
  const wsum = included.reduce((a, k) => a + weights[k], 0);
  const overall = wsum === 0 ? 0 : Math.round(included.reduce((a, k) => a + clamp(c[k] as number) * weights[k], 0) / wsum);
  let confidence: "none" | "low" | "medium" | "high" = "none";
  if (included.length) {
    const coverage = wsum; // share of the model backed by evidence
    confidence = evidenceCount >= 5 && coverage >= 0.9 ? "high" : evidenceCount >= 3 && coverage >= 0.6 ? "medium" : "low";
  }
  return {
    overall, confidence, model_version: SCORING_MODEL_VERSION, weights,
    sources_included: included, sources_missing: keys.filter((k) => !included.includes(k)),
    disclaimer: "Indicates demonstrated skills on assessed tasks. Not a certification and not a guarantee of employability or job performance.",
  };
}

const clamp = (n: number) => Math.max(0, Math.min(100, n));

export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Rubric: each criterion has weight and either keyword hits or a min length. Deterministic baseline evaluator. */
export type Criterion = { name: string; weight: number; keywords?: string[]; min_chars?: number };

export function evaluateRubric(submission: string, rubric: Criterion[]) {
  const text = submission.toLowerCase();
  const total = rubric.reduce((a, c) => a + c.weight, 0) || 1;
  const detail = rubric.map((c) => {
    let frac = 1;
    if (c.keywords?.length) frac = c.keywords.filter((k) => text.includes(k.toLowerCase())).length / c.keywords.length;
    if (c.min_chars) frac = Math.min(frac, Math.min(1, submission.trim().length / c.min_chars));
    return { criterion: c.name, weight: c.weight, earned: Math.round(frac * 100) };
  });
  const score = Math.round(detail.reduce((a, d) => a + d.earned * d.weight, 0) / total);
  return { score, detail, evaluator: "rubric-baseline" };
}
