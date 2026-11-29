import { describe, expect, it } from "vitest";
import { createResumeQrSvg } from "../lib/resume/qr-symbol";

const frame = JSON.stringify({
  format: "topstar.resume.qr",
  version: 1,
  resumeSetId: "test-resume-set",
  index: 0,
  total: 1,
  encoding: "gzip+base64url",
  sha256: "a".repeat(64),
  chunk: "SGVsbG8td29ybGQ",
});

describe("local resume QR symbol encoder", () => {
  it("creates a standalone scalable SVG QR symbol from the complete frame text", () => {
    const svg = createResumeQrSvg(frame);
    expect(svg).toMatch(/^<svg\b/);
    expect(svg).toContain("<path");
    expect(svg).toContain('viewBox=');
  });

  it("rejects empty and oversized frame text before encoding", () => {
    expect(() => createResumeQrSvg("")).toThrow(/between 1 and 2300/);
    expect(() => createResumeQrSvg("x".repeat(2301))).toThrow(/between 1 and 2300/);
  });
});
