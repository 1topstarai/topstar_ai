import { describe, expect, it } from "vitest";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import type { CandidateResume } from "../lib/resume/model";
import { signCandidateResume, verifyCandidateResumeSignature } from "../lib/resume/qr-signature";
import { decodeResumeQrFrames, prepareResumeQrFrames } from "../lib/resume/qr-payload";

const resume: CandidateResume = {
  schemaVersion: 1,
  generatedAt: "2026-11-29T10:00:00.000Z",
  person: { name: { givenName: "Aarav", familyName: "Sharma" }, communication: { email: ["aarav@example.com"] } },
  employmentHistory: [],
  educationHistory: [],
  skills: [{ name: "TypeScript", evidence: "candidate_claimed" }],
  projects: [],
  certifications: [],
  achievements: [],
  languages: [],
  portfolio: [],
};

describe("offline resume signature primitives", () => {
  it("signs a canonical resume snapshot and verifies it with the public key", async () => {
    const pair = await generateKeyPair("EdDSA");
    const privatePem = await exportPKCS8(pair.privateKey);
    const publicPem = await exportSPKI(pair.publicKey);
    const signature = await signCandidateResume(resume, privatePem, "test-key-1");
    await expect(verifyCandidateResumeSignature(resume, signature, publicPem, "test-key-1")).resolves.toBe(true);
  });

  it("embeds a signature in QR frames and requires a trusted public key to decode", async () => {
    const pair = await generateKeyPair("EdDSA");
    const privatePem = await exportPKCS8(pair.privateKey);
    const publicPem = await exportSPKI(pair.publicKey);
    const compactJws = await signCandidateResume(resume, privatePem, "test-key-1");
    const qr = prepareResumeQrFrames(resume, { keyId: "test-key-1", compactJws });
    expect(decodeResumeQrFrames(qr.frames, { "test-key-1": publicPem })).toEqual(resume);
    expect(() => decodeResumeQrFrames(qr.frames)).toThrow(/trusted key/);
  });

  it("rejects changed resume data and a mismatched key identifier", async () => {
    const pair = await generateKeyPair("EdDSA");
    const privatePem = await exportPKCS8(pair.privateKey);
    const publicPem = await exportSPKI(pair.publicKey);
    const signature = await signCandidateResume(resume, privatePem, "test-key-1");
    await expect(verifyCandidateResumeSignature({ ...resume, executiveSummary: "Altered" }, signature, publicPem, "test-key-1")).resolves.toBe(false);
    await expect(verifyCandidateResumeSignature(resume, signature, publicPem, "rotated-key")).resolves.toBe(false);
  });
});
