import { getStore } from "../store";
import { AppError } from "../errors";
import { completeJson } from "../ai";
import { jobSkills, getJob } from "../jobs";
import { avg, computeScore, evaluateRubric, DEFAULT_WEIGHTS, type Criterion, type Weights } from "../scoring";

export const DEMONSTRATED_MIN = 60;
export const ASSESSED_MIN = 70;

type Lesson = { objectives: string[]; explanation: string; example: string; exercise: string; questions: { q: string; options: string[]; answer: number }[] };

function templateLesson(skill: string): Lesson {
  return {
    objectives: [`Explain what ${skill} is used for in an entry-level role`, `Apply ${skill} to a small realistic task`],
    explanation: `${skill}: start from the job task, identify the inputs, apply the core technique, and check the output.`,
    example: `Worked example: a short ${skill} task with inputs, steps and a verified result.`,
    exercise: `Complete a small ${skill} exercise and note each step you took.`,
    questions: [
      { q: `Which best describes the first step when applying ${skill}?`, options: ["Define the task and inputs", "Skip planning", "Guess the result"], answer: 0 },
      { q: `How should you validate your ${skill} output?`, options: ["Check it against known inputs", "Assume it is right", "Ask nobody"], answer: 0 },
    ],
  };
}

export function defaultRubric(skill: string): Criterion[] {
  return [
    { name: "Addresses the task", weight: 40, keywords: [skill.toLowerCase()] },
    { name: "Shows steps / reasoning", weight: 30, keywords: ["because", "step"] },
    { name: "Completeness", weight: 30, min_chars: 200 },
  ];
}

/** Steps 1-7 of the course engine: job requirements -> skills -> gaps -> stored, reviewable course. */
export async function createLearningPath(candidateId: string, jobId: string, language = "en") {
  const s = await getStore();
  const job = await getJob(jobId);
  const required = await jobSkills(jobId);
  if (!required.length) throw new AppError("invalid", "Job has no listed skills to build a path from");
  const mine = new Map((await s.select("candidate_skills", { candidate_id: candidateId })).map((k) => [String(k.skill).toLowerCase(), k.level]));
  const gaps = required.filter((k) => !["demonstrated", "independently_assessed"].includes(mine.get(k.toLowerCase())));
  const [existing] = await s.select("learning_paths", { candidate_id: candidateId, job_id: jobId });
  if (existing) return getLearningPath(existing.id);

  const ai = await completeJson<{ lessons: Record<string, Lesson> }>(
    "You write concise entry-level lessons. Never alter or invent job requirements.",
    `Job: ${job.title}. Language: ${language}. Create lessons for skills: ${gaps.join(", ")}. Shape: {"lessons":{"<skill>":{"objectives":[],"explanation":"","example":"","exercise":"","questions":[{"q":"","options":[],"answer":0}]}}}`,
  );
  const course = await s.insert("courses", {
    title: `${job.title}: skill-gap course`, job_id: jobId, status: "generated", generated_by: ai ? "ai" : "template",
    language, review_note: "Generated content; not reviewed by an administrator until status is 'published'.",
  });
  let order = 0;
  for (const skill of gaps) {
    const mod = await s.insert("course_modules", { course_id: course.id, title: skill, skill, position: order++ });
    const content = ai?.lessons?.[skill] ?? templateLesson(skill);
    const lesson = await s.insert("lessons", { module_id: mod.id, course_id: course.id, title: `${skill} fundamentals`, skill, content, minutes: 30, position: 0 });
    const quiz = await s.insert("quizzes", { lesson_id: lesson.id, skill });
    for (const q of content.questions) await s.insert("quiz_questions", { quiz_id: quiz.id, prompt: q.q, options: q.options, answer_index: q.answer });
    await s.insert("assignments", { lesson_id: lesson.id, course_id: course.id, skill, title: `${skill} practical task`, prompt: `Apply ${skill} to a realistic ${job.title} task and explain your steps.`, rubric: defaultRubric(skill), rubric_reviewed: false });
  }
  const path = await s.insert("learning_paths", { candidate_id: candidateId, job_id: jobId, course_id: course.id, gaps, required_skills: required, est_minutes: gaps.length * 30 });
  return getLearningPath(path.id);
}

export async function getLearningPath(pathId: string) {
  const s = await getStore();
  const [p] = await s.select("learning_paths", { id: pathId });
  if (!p) throw new AppError("not_found", "Learning path not found");
  const course = await getCourse(p.course_id, p.candidate_id);
  return { learning_path_id: p.id, job_id: p.job_id, target_skills: p.required_skills, skill_gaps: p.gaps, estimated_minutes: p.est_minutes, course };
}

export async function getCourse(courseId: string, candidateId?: string) {
  const s = await getStore();
  const [c] = await s.select("courses", { id: courseId });
  if (!c || c.status === "archived") throw new AppError("not_found", "Course not found");
  const lessons = (await s.select("lessons", { course_id: courseId })).sort((a, b) => a.position - b.position);
  const assignments = await s.select("assignments", { course_id: courseId });
  const prog = candidateId ? await s.select("learning_progress", { candidate_id: candidateId, course_id: courseId }) : [];
  const done = new Set(prog.filter((p) => p.status === "completed").map((p) => p.lesson_id));
  return {
    course_id: c.id, title: c.title, status: c.status, generated_by: c.generated_by, reviewed: c.status === "published",
    lessons: lessons.map((l) => ({ lesson_id: l.id, title: l.title, skill: l.skill, minutes: l.minutes, completed: done.has(l.id) })),
    assignments: assignments.map((a) => ({ assignment_id: a.id, title: a.title, skill: a.skill, prompt: a.prompt })),
    progress_percent: lessons.length ? Math.round((done.size / lessons.length) * 100) : 0,
    note: "Lessons alone do not count as demonstrated skill; submit assignments and assessments.",
  };
}

export async function teachLesson(candidateId: string, lessonId: string) {
  const s = await getStore();
  const [l] = await s.select("lessons", { id: lessonId });
  if (!l) throw new AppError("not_found", "Lesson not found");
  const [pr] = await s.select("learning_progress", { candidate_id: candidateId, lesson_id: lessonId });
  if (!pr) await s.insert("learning_progress", { candidate_id: candidateId, lesson_id: lessonId, course_id: l.course_id, status: "completed" });
  const c = l.content as Lesson;
  return {
    lesson_id: l.id, title: l.title, skill: l.skill, objectives: c.objectives, explanation: c.explanation, example: c.example, exercise: c.exercise,
    questions: c.questions.map((q) => ({ q: q.q, options: q.options })),
    notice: "Completing a lesson does not count as a demonstrated skill. Submit the assignment to earn evidence.",
  };
}

export async function submitAssignment(candidateId: string, assignmentId: string, content: string) {
  const s = await getStore();
  const [a] = await s.select("assignments", { id: assignmentId });
  if (!a) throw new AppError("not_found", "Assignment not found");
  if (content.trim().length < 20) throw new AppError("invalid", "Submission is too short");
  const sub = await s.insert("assignment_submissions", { assignment_id: assignmentId, candidate_id: candidateId, content, status: "submitted" });
  return { submission_id: sub.id, status: "submitted" };
}

export async function evaluateAssignment(candidateId: string, submissionId: string, language = "en") {
  const s = await getStore();
  const [sub] = await s.select("assignment_submissions", { id: submissionId, candidate_id: candidateId });
  if (!sub) throw new AppError("not_found", "Submission not found");
  const [a] = await s.select("assignments", { id: sub.assignment_id });
  const base = evaluateRubric(sub.content, a.rubric as Criterion[]);
  let feedback = `Rubric score ${base.score}/100.`;
  const ai = await completeJson<{ score_adjustment: number; feedback: string }>(
    "You grade strictly against the provided rubric. score_adjustment is an integer between -15 and 15.",
    `Language: ${language}\nRubric: ${JSON.stringify(a.rubric)}\nBaseline: ${JSON.stringify(base)}\nSubmission: ${sub.content.slice(0, 6000)}\nReturn {"score_adjustment":0,"feedback":""}`,
  );
  let score = base.score;
  if (ai && Number.isFinite(ai.score_adjustment)) { score = Math.max(0, Math.min(100, score + Math.max(-15, Math.min(15, Math.round(ai.score_adjustment))))); feedback = ai.feedback; }
  const ev = await s.insert("assignment_evaluations", {
    submission_id: sub.id, candidate_id: candidateId, assignment_id: a.id, skill: a.skill, score, detail: base.detail,
    evaluator: ai ? "rubric+ai" : base.evaluator, rubric_reviewed: !!a.rubric_reviewed, feedback,
  });
  await s.update("assignment_submissions", { id: sub.id }, { status: "evaluated" });
  if (score >= DEMONSTRATED_MIN) await upsertSkill(candidateId, a.skill, "demonstrated", score);
  await recomputeScore(candidateId);
  return { evaluation_id: ev.id, skill: a.skill, score, feedback, rubric: base.detail, evaluator: ev.evaluator, human_reviewed_rubric: !!a.rubric_reviewed };
}

const RANK: Record<string, number> = { claimed: 0, inferred: 1, demonstrated: 2, independently_assessed: 3 };

export async function upsertSkill(candidateId: string, skill: string, level: string, score: number | null) {
  const s = await getStore();
  const [e] = (await s.select("candidate_skills", { candidate_id: candidateId })).filter((k) => k.skill.toLowerCase() === skill.toLowerCase());
  if (!e) return s.insert("candidate_skills", { candidate_id: candidateId, skill, level, score });
  const nextLevel = RANK[level] >= RANK[e.level] ? level : e.level;
  return (await s.update("candidate_skills", { id: e.id }, { level: nextLevel, score: score ?? e.score }))[0];
}

/** Quiz-based assessment. Independent of lesson viewing. */
export async function assessSkill(candidateId: string, skill: string, answers: number[]) {
  const s = await getStore();
  const quizzes = (await s.select("quizzes")).filter((q) => q.skill.toLowerCase() === skill.toLowerCase());
  if (!quizzes.length) throw new AppError("not_found", `No assessment available for ${skill}`);
  const qs = (await s.select("quiz_questions", { quiz_id: quizzes[0].id }));
  if (answers.length !== qs.length) throw new AppError("invalid", `Expected ${qs.length} answers`);
  const correct = qs.filter((q, i) => q.answer_index === answers[i]).length;
  const score = Math.round((correct / qs.length) * 100);
  await s.insert("quiz_attempts", { candidate_id: candidateId, quiz_id: quizzes[0].id, skill, score });
  if (score >= ASSESSED_MIN) await upsertSkill(candidateId, skill, "independently_assessed", score);
  await recomputeScore(candidateId);
  return { skill, score, passed: score >= ASSESSED_MIN };
}

export async function getWeights(): Promise<Weights> {
  const s = await getStore();
  const [w] = await s.select("platform_settings", { key: "score_weights" });
  return (w?.value as Weights) ?? DEFAULT_WEIGHTS;
}

/** Steps 10-12: update evidence, calculate score, record model version. */
export async function recomputeScore(candidateId: string) {
  const s = await getStore();
  const evals = await s.select("assignment_evaluations", { candidate_id: candidateId });
  const attempts = await s.select("quiz_attempts", { candidate_id: candidateId });
  const gh = (await s.select("github_evidence", { candidate_id: candidateId })).filter((e) => e.status === "reviewed" && typeof e.quality_score === "number");
  const required = new Set<string>();
  for (const p of await s.select("learning_paths", { candidate_id: candidateId })) (p.required_skills as string[]).forEach((k) => required.add(k.toLowerCase()));
  const skills = await s.select("candidate_skills", { candidate_id: candidateId });
  const demonstrated = skills.filter((k) => ["demonstrated", "independently_assessed"].includes(k.level));
  const coverage = required.size ? Math.round((demonstrated.filter((k) => required.has(k.skill.toLowerCase())).length / required.size) * 100) : null;
  const comps = {
    practical: avg(evals.map((e) => e.score)), assessments: avg(attempts.map((a) => a.score)), coverage: coverage, projects: avg(gh.map((e) => e.quality_score)),
  };
  const evidenceCount = evals.length + attempts.length + gh.length;
  const result = computeScore(comps, await getWeights(), evidenceCount);
  const bySkill: Record<string, number[]> = {};
  for (const e of evals) (bySkill[e.skill] ??= []).push(e.score);
  for (const a of attempts) (bySkill[a.skill] ??= []).push(a.score);
  const skill_scores = Object.fromEntries(Object.entries(bySkill).map(([k, v]) => [k, Math.round(avg(v)!)]));
  const prev = (await s.select("learning_path_scores", { candidate_id: candidateId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  const row = await s.insert("learning_path_scores", {
    candidate_id: candidateId, overall: result.overall, confidence: result.confidence, model_version: result.model_version,
    skill_scores, sources_included: result.sources_included, hidden: prev?.hidden ?? false, evidence_count: evidenceCount,
    components: comps, weights: result.weights,
  });
  for (const e of evals) await s.insert("score_evidence", { score_id: row.id, kind: "assignment", ref_id: e.id, skill: e.skill, value: e.score });
  for (const a of attempts) await s.insert("score_evidence", { score_id: row.id, kind: "assessment", ref_id: a.id, skill: a.skill, value: a.score });
  for (const g of gh) await s.insert("score_evidence", { score_id: row.id, kind: "project", ref_id: g.id, skill: null, value: g.quality_score });
  return { ...result, score_id: row.id, skill_scores };
}

export async function latestScore(candidateId: string) {
  const s = await getStore();
  const rows = (await s.select("learning_path_scores", { candidate_id: candidateId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const r = rows[0];
  if (!r) return null;
  const skills = await s.select("candidate_skills", { candidate_id: candidateId });
  return {
    score_id: r.id, overall: r.overall, confidence: r.confidence, model_version: r.model_version, skill_scores: r.skill_scores, hidden: r.hidden,
    sources_included: r.sources_included, last_assessed: r.created_at,
    skills_demonstrated: skills.filter((k) => ["demonstrated", "independently_assessed"].includes(k.level)).map((k) => k.skill),
    skills_in_progress: skills.filter((k) => ["claimed", "inferred"].includes(k.level)).map((k) => k.skill),
    disclaimer: "Not a certification and not a guarantee of employability or job performance.",
  };
}

export async function scoreEvidence(candidateId: string) {
  const s = await getStore();
  const r = (await s.select("learning_path_scores", { candidate_id: candidateId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
  if (!r) return [];
  return (await s.select("score_evidence", { score_id: r.id })).map((e) => ({ kind: e.kind, skill: e.skill, value: e.value }));
}

export async function setScoreHidden(candidateId: string, hidden: boolean) {
  const s = await getStore();
  await s.update("learning_path_scores", { candidate_id: candidateId }, { hidden });
  return { hidden };
}

export async function disputeScore(candidateId: string, reason: string, scoreId?: string) {
  const s = await getStore();
  const latest = scoreId ?? (await s.select("learning_path_scores", { candidate_id: candidateId })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]?.id;
  if (!latest) throw new AppError("not_found", "No score to dispute");
  const d = await s.insert("score_disputes", { score_id: latest, candidate_id: candidateId, reason, status: "open" });
  return { dispute_id: d.id, status: "open" };
}
