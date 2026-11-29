import type { CandidateResume } from "./model";
import { validateCandidateResume } from "./model";

/** Lean HR Open Standards-inspired adapter. Validate against the selected official schema before claiming conformance. */
export interface HROpenCandidateProfile {
  person: {
    name: { givenName: string; familyName?: string };
    communication: {
      email?: Array<{ address: string }>;
      phone?: Array<{ formattedNumber: string }>;
      web?: Array<{ url: string }>;
    };
  };
  profiles: Array<{
    executiveSummary?: string;
    employmentHistory: Array<{
      organizationName: string; title: string; startDate: string; endDate?: string; description?: string;
    }>;
    educationHistory: Array<{
      institutionName: string; degreeType: string; majorProgramName?: string; endDate?: string;
    }>;
    skills: Array<{ name: string; competencyLevel?: string }>;
    /** Topstar extension fields; these require mapping to the exact target standard before external exchange. */
    projects?: CandidateResume["projects"];
    certifications?: CandidateResume["certifications"];
    achievements?: CandidateResume["achievements"];
    languages?: string[];
    portfolio?: CandidateResume["portfolio"];
    additionalSections?: CandidateResume["additionalSections"];
  }>;
}

export function toHROpenCandidateProfile(resume: CandidateResume): HROpenCandidateProfile {
  validateCandidateResume(resume);
  const communication: HROpenCandidateProfile["person"]["communication"] = {};
  if (resume.person.communication.email?.length) {
    communication.email = resume.person.communication.email.map(address => ({ address }));
  }
  if (resume.person.communication.phone?.length) {
    communication.phone = resume.person.communication.phone.map(formattedNumber => ({ formattedNumber }));
  }
  const web = [
    ...(resume.person.communication.web ?? []),
    ...resume.portfolio.map(link => link.url),
  ];
  if (web.length) communication.web = [...new Set(web)].map(url => ({ url }));

  const profile: HROpenCandidateProfile["profiles"][number] = {
    employmentHistory: resume.employmentHistory.map(item => ({ ...item })),
    educationHistory: resume.educationHistory.map(item => ({
      institutionName: item.institutionName,
      degreeType: item.degreeType,
      ...(item.majorProgramName ? { majorProgramName: item.majorProgramName } : {}),
      ...(item.endDate ? { endDate: item.endDate } : {}),
    })),
    skills: resume.skills.map(({ name, competencyLevel }) => ({
      name,
      ...(competencyLevel ? { competencyLevel } : {}),
    })),
  };
  if (resume.executiveSummary) profile.executiveSummary = resume.executiveSummary;
  if (resume.projects.length) profile.projects = resume.projects;
  if (resume.certifications.length) profile.certifications = resume.certifications;
  if (resume.achievements.length) profile.achievements = resume.achievements;
  if (resume.languages.length) profile.languages = resume.languages;
  if (resume.portfolio.length) profile.portfolio = resume.portfolio;
  if (resume.additionalSections?.length) profile.additionalSections = resume.additionalSections;

  return {
    person: { name: { ...resume.person.name }, communication },
    profiles: [profile],
  };
}
