import { describe, expect, it } from "vitest";
import { exportPKCS8, exportSPKI, generateKeyPair } from "jose";
import { signCandidateResume } from "../lib/resume/qr-signature";
import { prepareResumeQrFrames } from "../lib/resume/qr-payload";
import { decodeResumeQrFramesInBrowser } from "../lib/resume/qr-browser";
import type { CandidateResume } from "../lib/resume/model";

const resume: CandidateResume = {
  schemaVersion: 1,
  generatedAt: "2026-11-29T10:00:00.000Z",
  person: {
    name: { givenName: "Aarav", familyName: "Sharma" },
    communication: { email: ["aarav@example.com"], phone: ["+91-9876543210"] },
  },
  executiveSummary: "Computer science fresher.",
  employmentHistory: [],
  educationHistory: [{ institutionName: "Anna University", degreeType: "B.E.", majorProgramName: "Computer Science" }],
  skills: [{ name: "TypeScript", evidence: "candidate_claimed" }],
  projects: [{ title: "Placement portal", description: "A student placement application." }],
  certifications: [],
  achievements: [],
  languages: ["English", "Tamil"],
  portfolio: [],
};

describe("browser-local resume QR decoder", () => {
  it("reconstructs the same resume without a server round trip", async () => {
    const encoded = prepareResumeQrFrames(resume);
    await expect(decodeResumeQrFramesInBrowser([...encoded.frames].reverse())).resolves.toEqual({ resume, signatureVerified: false });
  });

  it("verifies signed payloads against the supplied trusted public key", async () => {
    const pair = await generateKeyPair("EdDSA");
    const privatePem = await exportPKCS8(pair.privateKey);
    const publicPem = await exportSPKI(pair.publicKey);
    const compactJws = await signCandidateResume(resume, privatePem, "scanner-test-key");
    const encoded = prepareResumeQrFrames(resume, { keyId: "scanner-test-key", compactJws });
    await expect(decodeResumeQrFramesInBrowser(encoded.frames, { "scanner-test-key": publicPem })).resolves.toEqual({ resume, signatureVerified: true });
    await expect(decodeResumeQrFramesInBrowser(encoded.frames)).rejects.toThrow(/trusted key|signature/);
  });

  it("rejects incomplete frame sets", async () => {
    const noise = (seed: number) => {
      let state = seed;
      return Array.from({ length: 8000 }, () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return String.fromCharCode(33 + (state % 90));
      }).join("");
    };
    const encoded = prepareResumeQrFrames({ ...resume, projects: [
      { title: "Long project one", description: noise(1) },
      { title: "Long project two", description: noise(2) },
    ] });
    expect(encoded.frames.length).toBeGreaterThan(1);
    await expect(decodeResumeQrFramesInBrowser([])).rejects.toThrow(/Scan at least one/);
    await expect(decodeResumeQrFramesInBrowser(encoded.frames.slice(1))).rejects.toThrow(/Incomplete/);
  });

  it("rejects a tampered chunk through digest verification", async () => {
    const encoded = prepareResumeQrFrames(resume);
    const frame = JSON.parse(encoded.frames[0]);
    frame.chunk = `${frame.chunk.slice(0, -1)}${frame.chunk.endsWith("A") ? "B" : "A"}`;
    await expect(decodeResumeQrFramesInBrowser([JSON.stringify(frame)])).rejects.toThrow(/integrity|gzip|JSON|compressed QR payload/i);
  });

  it("rejects mixed resume sets", async () => {
    const first = prepareResumeQrFrames(resume);
    const second = prepareResumeQrFrames({ ...resume, executiveSummary: "Different content" });
    await expect(decodeResumeQrFramesInBrowser([first.frames[0], second.frames[0]])).rejects.toThrow(/Incomplete|different resume sets/);
  });
});
