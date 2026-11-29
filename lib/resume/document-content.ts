import type { CandidateResume } from "./model";

export interface ResumeDocumentBlock {
  type: "name" | "contact" | "heading" | "entry" | "bullet" | "body";
  text: string;
}

function dateRange(start?: string, end?: string): string {
  if (!start && !end) return "";
  return [start, end ?? (start ? "Present" : "")].filter(Boolean).join(" – ");
}

/** One deterministic, plain-text reading order shared by both document formats. */
export function resumeDocumentBlocks(resume: CandidateResume): ResumeDocumentBlock[] {
  const blocks: ResumeDocumentBlock[] = [];
  const name = [resume.person.name.givenName, resume.person.name.familyName].filter(Boolean).join(" ");
  blocks.push({ type: "name", text: name });
  const contact = [
    ...(resume.person.communication.email ?? []),
    ...(resume.person.communication.phone ?? []),
    resume.person.communication.location
      ? [resume.person.communication.location.city, resume.person.communication.location.region, resume.person.communication.location.country].filter(Boolean).join(", ")
      : "",
    ...(resume.person.communication.web ?? []),
  ].filter(Boolean);
  if (contact.length) blocks.push({ type: "contact", text: contact.join(" | ") });
  if (resume.executiveSummary) {
    blocks.push({ type: "heading", text: "Professional Summary" }, { type: "body", text: resume.executiveSummary });
  }
  if (resume.employmentHistory.length) {
    blocks.push({ type: "heading", text: "Experience" });
    for (const item of resume.employmentHistory) {
      blocks.push({ type: "entry", text: [item.title, item.organizationName, dateRange(item.startDate, item.endDate)].filter(Boolean).join(" | ") });
      if (item.description) blocks.push({ type: "body", text: item.description });
    }
  }
  if (resume.educationHistory.length) {
    blocks.push({ type: "heading", text: "Education" });
    for (const item of resume.educationHistory) {
      blocks.push({ type: "entry", text: [item.degreeType, item.majorProgramName, item.institutionName, dateRange(item.startDate, item.endDate), item.grade ? `Grade: ${item.grade}` : ""].filter(Boolean).join(" | ") });
    }
  }
  if (resume.skills.length) {
    blocks.push({ type: "heading", text: "Skills" });
    blocks.push({ type: "body", text: resume.skills.map(skill => `${skill.name} (${skill.evidence === "platform_assessed" ? "platform-assessed" : "candidate-claimed"}${skill.competencyLevel ? `, level ${skill.competencyLevel}` : ""})`).join(", ") });
  }
  if (resume.projects.length) {
    blocks.push({ type: "heading", text: "Projects" });
    for (const item of resume.projects) {
      blocks.push({ type: "entry", text: [item.title, item.role, dateRange(item.startDate, item.endDate)].filter(Boolean).join(" | ") });
      if (item.description) blocks.push({ type: "body", text: item.description });
      if (item.technologies?.length) blocks.push({ type: "body", text: `Technologies: ${item.technologies.join(", ")}` });
      if (item.url) blocks.push({ type: "body", text: item.url });
    }
  }
  if (resume.certifications.length) {
    blocks.push({ type: "heading", text: "Certifications" });
    for (const item of resume.certifications) blocks.push({ type: "bullet", text: [item.name, item.issuer, item.issueDate ? `Issued ${item.issueDate}` : "", item.credentialUrl].filter(Boolean).join(" | ") });
  }
  if (resume.achievements.length) {
    blocks.push({ type: "heading", text: "Achievements" });
    for (const item of resume.achievements) blocks.push({ type: "bullet", text: [item.title, item.date, item.description].filter(Boolean).join(" | ") });
  }
  if (resume.languages.length) blocks.push({ type: "heading", text: "Languages" }, { type: "body", text: resume.languages.join(", ") });
  if (resume.portfolio.length) {
    blocks.push({ type: "heading", text: "Portfolio" });
    for (const item of resume.portfolio) blocks.push({ type: "bullet", text: [item.label, item.url].filter(Boolean).join(": ") });
  }
  for (const section of resume.additionalSections ?? []) {
    blocks.push({ type: "heading", text: section.heading }, { type: "body", text: section.content });
  }
  return blocks;
}
