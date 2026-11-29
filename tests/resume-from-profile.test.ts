import { describe, expect, it } from "vitest";
import { candidateResumeFromProfile } from "../lib/resume/from-profile";

describe("candidate profile to canonical resume mapping", () => {
  it("maps only resume-safe fields and preserves freeform candidate sections", () => {
    const resume = candidateResumeFromProfile({
      generatedAt: "2026-11-29T10:00:00.000Z",
      profile: { full_name: "Aarav Sharma", email: "aarav@example.com" },
      candidateProfile: {
        phone: "+91-9876543210",
        city: "Hosur",
        country: "India",
        address_detail: "private street address",
        age: 22,
        gender: "not shared",
        college_name: "Anna University",
        degree: "B.E. Computer Science",
        cgpa: "8.4",
        education_details: "Graduated in 2025",
        internship_experience: "Software development intern, summer 2025",
        certifications: "Cloud fundamentals\nPython basics",
        preferred_role: "Software Developer",
        github_url: "https://github.com/aarav",
      },
      skills: [
        { skill: "TypeScript", level: "claimed" },
        { skill: "SQL", level: "demonstrated", score: 82 },
        { skill: "React", level: "inferred", score: 90 },
      ],
      portfolios: [
        { title: "Placement portal", summary: "A student placement project", url: "https://example.com/project", public: false },
      ],
    });

    expect(resume.person.name).toEqual({ givenName: "Aarav", familyName: "Sharma" });
    expect(resume.person.communication.email).toEqual(["aarav@example.com"]);
    expect(resume.person.communication.location).toEqual({ city: "Hosur", country: "India" });
    expect(resume.educationHistory).toEqual([{ institutionName: "Anna University", degreeType: "B.E. Computer Science", grade: "8.4" }]);
    expect(resume.skills).toEqual([
      { name: "TypeScript", evidence: "candidate_claimed" },
      { name: "SQL", evidence: "platform_assessed", competencyLevel: "82" },
    ]);
    expect(resume.projects).toHaveLength(1);
    expect(resume.certifications.map(item => item.name)).toEqual(["Cloud fundamentals", "Python basics"]);
    expect(resume.additionalSections).toEqual([
      { heading: "Additional education details", content: "Graduated in 2025" },
      { heading: "Internship experience", content: "Software development intern, summer 2025" },
    ]);
    expect(JSON.stringify(resume)).not.toContain("private street address");
    expect(JSON.stringify(resume)).not.toContain("not shared");
  });

  it("supports one-part names and does not invent missing education or work history", () => {
    const resume = candidateResumeFromProfile({
      profile: { full_name: "Madhu" },
      candidateProfile: { age: 25, gender: "private" },
      skills: [],
      portfolios: [],
    });
    expect(resume.person.name).toEqual({ givenName: "Madhu" });
    expect(resume.educationHistory).toEqual([]);
    expect(resume.employmentHistory).toEqual([]);
    expect(resume.skills).toEqual([]);
    expect(resume.projects).toEqual([]);
  });

  it("requires a candidate-entered full name", () => {
    expect(() => candidateResumeFromProfile({
      profile: { full_name: " " }, candidateProfile: null, skills: [], portfolios: [],
    })).toThrow(/full name/);
  });
});
