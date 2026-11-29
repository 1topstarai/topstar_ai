/** Canonical candidate-entered resume model. This is product data, not an assertion of HR Open Standards conformance. */
export interface ResumeLink { label?: string; url: string }
export interface ResumeSkill { name: string; competencyLevel?: string; evidence: "candidate_claimed" | "platform_assessed" }
export interface ResumeEmployment {
  organizationName: string;
  title: string;
  startDate: string; // YYYY-MM
  endDate?: string; // omitted for current role
  description?: string;
}
export interface ResumeEducation {
  institutionName: string;
  degreeType: string;
  majorProgramName?: string;
  startDate?: string; // YYYY-MM
  endDate?: string; // YYYY-MM
  grade?: string;
}
export interface ResumeProject {
  title: string;
  description?: string;
  role?: string;
  startDate?: string;
  endDate?: string;
  technologies?: string[];
  url?: string;
}
export interface ResumeCertification {
  name: string;
  issuer?: string;
  issueDate?: string;
  expiryDate?: string;
  credentialUrl?: string;
}
export interface ResumeAchievement { title: string; description?: string; date?: string }
export interface ResumeAdditionalSection { heading: string; content: string }
export interface CandidateResume {
  schemaVersion: 1;
  generatedAt: string;
  person: {
    name: { givenName: string; familyName?: string };
    communication: {
      email?: string[];
      phone?: string[];
      web?: string[];
      location?: { city?: string; region?: string; country?: string };
    };
  };
  executiveSummary?: string;
  employmentHistory: ResumeEmployment[];
  educationHistory: ResumeEducation[];
  skills: ResumeSkill[];
  projects: ResumeProject[];
  certifications: ResumeCertification[];
  achievements: ResumeAchievement[];
  languages: string[];
  portfolio: ResumeLink[];
  additionalSections?: ResumeAdditionalSection[];
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-(0[1-9]|1[0-2])(?:-([0-2]\d|3[01]))?$/;
function nonEmpty(value: string, field: string): void {
  if (!value.trim()) throw new Error(`${field} must not be empty`);
}
function optionalDate(value: string | undefined, field: string): void {
  if (value === undefined) return;
  if (!DATE.test(value)) throw new Error(`${field} must use YYYY-MM or YYYY-MM-DD`);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return;
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const day = Number(match[3]);
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][monthNumber - 1];
  if (day < 1 || day > daysInMonth) throw new Error(`${field} is not a valid calendar date`);
}
function month(value: string, field: string): void {
  if (!MONTH.test(value)) throw new Error(`${field} must use YYYY-MM`);
}

/** Validate candidate input before rendering or encoding. Freshers may have no employment entries. */
export function validateCandidateResume(resume: CandidateResume): void {
  if (resume.schemaVersion !== 1) throw new Error("Unsupported resume schema version");
  if (!Number.isFinite(Date.parse(resume.generatedAt))) throw new Error("generatedAt must be a valid timestamp");
  nonEmpty(resume.person.name.givenName, "givenName");
  if (resume.person.name.familyName !== undefined) nonEmpty(resume.person.name.familyName, "familyName");
  for (const item of resume.employmentHistory) {
    nonEmpty(item.organizationName, "employment organizationName");
    nonEmpty(item.title, "employment title");
    month(item.startDate, "employment startDate");
    optionalDate(item.endDate, "employment endDate");
    if (item.endDate && item.endDate.slice(0, 7) < item.startDate.slice(0, 7)) throw new Error("employment endDate cannot precede startDate");
  }
  for (const item of resume.educationHistory) {
    nonEmpty(item.institutionName, "education institutionName");
    nonEmpty(item.degreeType, "education degreeType");
    optionalDate(item.startDate, "education startDate");
    optionalDate(item.endDate, "education endDate");
    if (item.startDate && item.endDate && item.endDate.slice(0, 7) < item.startDate.slice(0, 7)) {
      throw new Error("education endDate cannot precede startDate");
    }
  }
  for (const item of resume.projects) {
    nonEmpty(item.title, "project title");
    optionalDate(item.startDate, "project startDate");
    optionalDate(item.endDate, "project endDate");
    if (item.startDate && item.endDate && item.endDate.slice(0, 7) < item.startDate.slice(0, 7)) {
      throw new Error("project endDate cannot precede startDate");
    }
  }
  for (const item of resume.certifications) {
    nonEmpty(item.name, "certification name");
    optionalDate(item.issueDate, "certification issueDate");
    optionalDate(item.expiryDate, "certification expiryDate");
    if (item.issueDate && item.expiryDate && item.expiryDate.slice(0, 7) < item.issueDate.slice(0, 7)) {
      throw new Error("certification expiryDate cannot precede issueDate");
    }
  }
  for (const item of resume.achievements) {
    nonEmpty(item.title, "achievement title");
    optionalDate(item.date, "achievement date");
  }
  for (const skill of resume.skills) nonEmpty(skill.name, "skill name");
  for (const section of resume.additionalSections ?? []) { nonEmpty(section.heading, "additional section heading"); nonEmpty(section.content, "additional section content"); }
}
