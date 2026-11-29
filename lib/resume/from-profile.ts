import type { CandidateResume } from "./model";
import { validateCandidateResume } from "./model";

type ProfileRow = Record<string, unknown>;
type SkillRow = Record<string, unknown>;
type PortfolioRow = Record<string, unknown>;

function optionalText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function splitName(fullName: string): { givenName: string; familyName?: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { givenName: parts[0] ?? "" };
  return { givenName: parts[0], familyName: parts.slice(1).join(" ") };
}

/** Convert only candidate-entered and explicitly assessed profile data into the resume schema. */
export function candidateResumeFromProfile(input: {
  profile: ProfileRow;
  candidateProfile: ProfileRow | null;
  skills: SkillRow[];
  portfolios: PortfolioRow[];
  generatedAt?: string;
}): CandidateResume {
  const { profile, candidateProfile: cp } = input;
  const fullName = optionalText(profile.full_name);
  if (!fullName) throw new Error("Add your full name to your profile before generating a resume.");

  const college = optionalText(cp?.college_name);
  const degree = optionalText(cp?.degree);
  const educationHistory = college && degree ? [{
    institutionName: college,
    degreeType: degree,
    ...(optionalText(cp?.cgpa) ? { grade: optionalText(cp?.cgpa) } : {}),
  }] : [];

  const skills: CandidateResume["skills"] = [];
  for (const row of input.skills) {
    const name = optionalText(row.skill);
    if (!name) continue;
    if (row.level === "claimed") {
      skills.push({ name, evidence: "candidate_claimed" });
    } else if (row.level === "demonstrated" || row.level === "independently_assessed") {
      skills.push({
        name,
        evidence: "platform_assessed",
        ...(typeof row.score === "number" ? { competencyLevel: String(row.score) } : {}),
      });
    }
    // Inferred skills are deliberately excluded: they are neither candidate-confirmed nor independently assessed.
  }

  const projects = input.portfolios.flatMap((row) => {
    const title = optionalText(row.title);
    if (!title) return [];
    const url = optionalText(row.url);
    return [{
      title,
      ...(optionalText(row.summary) ? { description: optionalText(row.summary) } : {}),
      ...(url ? { url } : {}),
    }];
  });

  const certificationText = optionalText(cp?.certifications);
  const certifications = certificationText
    ? certificationText.split(/\r?\n/).map((value) => value.trim()).filter(Boolean).map((name) => ({ name }))
    : [];

  const phone = optionalText(cp?.phone);
  const email = optionalText(profile.email);
  const github = optionalText(cp?.github_url);
  const city = optionalText(cp?.city);
  const country = optionalText(cp?.country);
  const preferredRole = optionalText(cp?.preferred_role);
  const additionalSections = [
    ...(optionalText(cp?.education_details) ? [{ heading: "Additional education details", content: optionalText(cp?.education_details)! }] : []),
    ...(optionalText(cp?.internship_experience) ? [{ heading: "Internship experience", content: optionalText(cp?.internship_experience)! }] : []),
  ];

  const resume: CandidateResume = {
    schemaVersion: 1,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    person: {
      name: splitName(fullName),
      communication: {
        ...(email ? { email: [email] } : {}),
        ...(phone ? { phone: [phone] } : {}),
        ...(github ? { web: [github] } : {}),
        ...(city || country ? { location: { ...(city ? { city } : {}), ...(country ? { country } : {}) } } : {}),
      },
    },
    ...(preferredRole ? { executiveSummary: `Entry-level candidate interested in ${preferredRole}.` } : {}),
    employmentHistory: [],
    educationHistory,
    skills,
    projects,
    certifications,
    achievements: [],
    languages: [],
    portfolio: [],
    ...(additionalSections.length ? { additionalSections } : {}),
  };
  validateCandidateResume(resume);
  return resume;
}
