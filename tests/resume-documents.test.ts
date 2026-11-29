import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { createResumeDocx } from "../lib/resume/docx";
import { resumeDocumentBlocks } from "../lib/resume/document-content";
import type { CandidateResume } from "../lib/resume/model";

const sample: CandidateResume = {
  schemaVersion: 1,
  generatedAt: "2026-11-29T00:00:00.000Z",
  person: { name: { givenName: "Aarav", familyName: "Sharma" }, communication: { email: ["aarav@example.com"], phone: ["+91 98765 43210"], location: { city: "Hosur", country: "India" } } },
  executiveSummary: "Entry-level software developer.",
  employmentHistory: [],
  educationHistory: [{ institutionName: "Anna University", degreeType: "B.E.", majorProgramName: "Computer Science", grade: "8.4" }],
  skills: [{ name: "TypeScript", evidence: "candidate_claimed" }, { name: "SQL", evidence: "platform_assessed", competencyLevel: "82" }],
  projects: [{ title: "Placement Portal", description: "A student placement platform.", technologies: ["Next.js", "PostgreSQL"], url: "https://example.com" }],
  certifications: [{ name: "Cloud Fundamentals", issuer: "Example Institute" }],
  achievements: [{ title: "Hackathon finalist" }],
  languages: ["English"],
  portfolio: [],
  additionalSections: [{ heading: "Internship experience", content: "Software intern, summer 2025." }],
};

function unzipTextEntries(file: Buffer): Record<string, string> {
  const entries: Record<string, string> = {};
  let offset = 0;
  while (offset + 4 < file.length && file.readUInt32LE(offset) === 0x04034b50) {
    const method = file.readUInt16LE(offset + 8);
    const compressedSize = file.readUInt32LE(offset + 18);
    const nameLength = file.readUInt16LE(offset + 26);
    const extraLength = file.readUInt16LE(offset + 28);
    const name = file.subarray(offset + 30, offset + 30 + nameLength).toString("utf8");
    const start = offset + 30 + nameLength + extraLength;
    const compressed = file.subarray(start, start + compressedSize);
    entries[name] = (method === 8 ? inflateRawSync(compressed) : compressed).toString("utf8");
    offset = start + compressedSize;
  }
  return entries;
}

describe("ATS resume documents", () => {
  it("uses one shared reading order for all resume sections", () => {
    const blocks = resumeDocumentBlocks(sample);
    expect(blocks.map(block => block.text)).toContain("Aarav Sharma");
    expect(blocks.map(block => block.text)).toContain("Education");
    expect(blocks.map(block => block.text)).toContain("TypeScript (candidate-claimed), SQL (platform-assessed, level 82)");
    expect(blocks.map(block => block.text)).toContain("Internship experience");
    expect(blocks.some(block => block.text.includes("private") )).toBe(false);
  });

  it("creates a valid DOCX ZIP package with selectable Unicode text and no tables or columns", () => {
    const file = createResumeDocx(sample);
    expect(file.readUInt32LE(0)).toBe(0x04034b50);
    const entries = unzipTextEntries(file);
    expect(entries["[Content_Types].xml"]).toContain("wordprocessingml.document.main+xml");
    const document = entries["word/document.xml"];
    expect(document).toContain("Aarav Sharma");
    expect(document).toContain("Anna University");
    expect(document).toContain("Placement Portal");
    expect(document).toContain("Internship experience");
    expect(document).toContain("TypeScript");
    expect(document).not.toContain("<w:tbl");
    expect(document).not.toContain("w:cols");
  });
});
