import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { toHROpenCandidateProfile } from "../lib/resume/hr-open";
import { decodeResumeQrFrames, prepareResumeQrFrames, QR_FRAME_SAFE_LIMIT_BYTES } from "../lib/resume/qr-payload";
import type { CandidateResume } from "../lib/resume/model";
import { validateCandidateResume } from "../lib/resume/model";

const fresher: CandidateResume = {
  schemaVersion: 1,
  generatedAt: "2026-11-29T10:00:00.000Z",
  person: {
    name: { givenName: "Aarav", familyName: "Sharma" },
    communication: {
      email: ["aarav@example.com"],
      phone: ["+91-9876543210"],
      web: ["https://github.com/aarav"],
      location: { city: "Hosur", region: "Tamil Nadu", country: "India" },
    },
  },
  executiveSummary: "Computer science fresher interested in full-stack engineering.",
  employmentHistory: [],
  educationHistory: [{ institutionName: "Anna University", degreeType: "B.E.", majorProgramName: "Computer Science", endDate: "2026-05" }],
  skills: [{ name: "TypeScript", competencyLevel: "Intermediate", evidence: "candidate_claimed" }],
  projects: [{ title: "Campus placement portal", description: "Built a student placement portal.", technologies: ["TypeScript", "PostgreSQL"] }],
  certifications: [{ name: "Cloud Fundamentals", issuer: "Example Academy" }],
  achievements: [{ title: "Hackathon finalist" }],
  languages: ["English", "Tamil"],
  portfolio: [{ label: "GitHub", url: "https://github.com/aarav" }],
};

describe("candidate resume model and QR payload proof of concept", () => {
  it("accepts fresher profiles without employment history", () => {
    expect(() => validateCandidateResume(fresher)).not.toThrow();
    expect(fresher.employmentHistory).toEqual([]);
  });

  it("maps to the supplied HR Open-inspired person/profile structure", () => {
    const mapped = toHROpenCandidateProfile(fresher);
    expect(mapped.person.name.givenName).toBe("Aarav");
    expect(mapped.person.communication.email).toEqual([{ address: "aarav@example.com" }]);
    expect(mapped.profiles[0].employmentHistory).toEqual([]);
    expect(mapped.profiles[0].educationHistory[0].institutionName).toBe("Anna University");
    expect(mapped.profiles[0].projects?.[0].title).toBe("Campus placement portal");
  });

  it("encodes and reconstructs the complete resume from QR-ready frames", () => {
    const prepared = prepareResumeQrFrames(fresher);
    expect(prepared.frames.length).toBeGreaterThan(0);
    for (const frame of prepared.frames) expect(Buffer.byteLength(frame, "utf8")).toBeLessThanOrEqual(QR_FRAME_SAFE_LIMIT_BYTES);
    expect(decodeResumeQrFrames([...prepared.frames].reverse())).toEqual(fresher);
  });

  it("splits larger resume payloads across multiple QR-ready frames", () => {
    const large: CandidateResume = {
      ...fresher,
      projects: Array.from({ length: 24 }, (_, index) => ({
        title: `Project ${index + 1}`,
        description: Array.from({ length: 1600 }, (_, n) =>
          String.fromCharCode(33 + ((index * 7919 + n * 104729 + n * n * 17) % 90))
        ).join(""),
        technologies: ["TypeScript", "Node.js", "PostgreSQL"],
      })),
    };
    const prepared = prepareResumeQrFrames(large);
    expect(prepared.frames.length).toBeGreaterThan(1);
    expect(decodeResumeQrFrames(prepared.frames)).toEqual(large);
  });

  it("rejects incomplete and tampered frame sets", () => {
    const prepared = prepareResumeQrFrames(fresher);
    expect(() => decodeResumeQrFrames([])).toThrow(/No QR frames/);
    if (prepared.frames.length > 1) {
      expect(() => decodeResumeQrFrames(prepared.frames.slice(1))).toThrow(/Incomplete/);
    }
    const changed = JSON.parse(prepared.frames[0]);
    changed.chunk = `${changed.chunk.slice(0, -1)}x`;
    expect(() => decodeResumeQrFrames([JSON.stringify(changed)])).toThrow(/integrity|gzip|JSON|compressed QR payload/i);
  });

  it("rejects invalid candidate dates instead of fabricating or normalizing them", () => {
    const invalid = { ...fresher, employmentHistory: [{ organizationName: "Acme", title: "Developer", startDate: "2026-13" }] };
    expect(() => validateCandidateResume(invalid)).toThrow(/YYYY-MM/);
  });

  it("rejects malformed, oversized, and over-count QR frames before decompression", () => {
    const prepared = prepareResumeQrFrames(fresher);
    const frame = JSON.parse(prepared.frames[0]);
    expect(() => decodeResumeQrFrames(["not-json"])).toThrow(/valid JSON/);
    expect(() => decodeResumeQrFrames([JSON.stringify({ ...frame, sha256: "not-a-digest" })])).toThrow(/digest/);
    expect(() => decodeResumeQrFrames([JSON.stringify({ ...frame, chunk: "!" })])).toThrow(/chunk/);
    expect(() => decodeResumeQrFrames([JSON.stringify({ ...frame, total: 101 })])).toThrow(/index or count/);
    expect(() => decodeResumeQrFrames([JSON.stringify({ ...frame, chunk: "A".repeat(2300) })])).toThrow(/safe payload limit|chunk/);
    expect(() => decodeResumeQrFrames(Array.from({ length: 101 }, () => prepared.frames[0]))).toThrow(/100-frame limit/);
  });

  it("rejects a QR frame set with a duplicate frame index", () => {
    const prepared = prepareResumeQrFrames({
      ...fresher,
      projects: Array.from({ length: 24 }, (_, index) => ({
        title: `Project ${index + 1}`,
        description: Array.from({ length: 1600 }, (_, n) =>
          String.fromCharCode(33 + ((index * 7919 + n * 104729 + n * n * 17) % 90))
        ).join(""),
      })),
    });
    expect(prepared.frames.length).toBeGreaterThan(1);
    expect(() => decodeResumeQrFrames([prepared.frames[0], prepared.frames[0], ...prepared.frames.slice(2)])).toThrow(/Incomplete|Duplicate/);
  });


  it("rejects impossible calendar dates in candidate-entered resume fields", () => {
    const invalid = {
      ...fresher,
      projects: [{ title: "Bad date project", startDate: "2025-02-29" }],
    };
    expect(() => validateCandidateResume(invalid)).toThrow(/valid calendar date/);
  });

  it("stops gzip payloads that expand beyond the offline decoder limit", () => {
    const oversizedJson = JSON.stringify({
      format: "topstar.resume",
      version: 1,
      resume: { padding: "x".repeat(1_100_000) },
    });
    const compressed = gzipSync(Buffer.from(oversizedJson, "utf8"));
    const encoded = compressed.toString("base64url");
    const sha256 = createHash("sha256").update(compressed).digest("hex");
    const chunks = Array.from({ length: Math.ceil(encoded.length / 1500) }, (_, index) =>
      encoded.slice(index * 1500, (index + 1) * 1500)
    );
    const frames = chunks.map((chunk, index) => JSON.stringify({
      format: "topstar.resume.qr",
      version: 1,
      resumeSetId: "decompression-limit-test",
      index,
      total: chunks.length,
      encoding: "gzip+base64url",
      sha256,
      chunk,
    }));
    expect(() => decodeResumeQrFrames(frames)).toThrow(/decompressed size limit/);
  });

});