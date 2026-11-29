import type { CandidateResume } from "./model";
import { validateCandidateResume } from "./model";
import { verifyCandidateResumeSignature } from "./qr-signature";

const FRAME_LIMIT = 2300;
const MAX_FRAMES = 100;
const MAX_COMPRESSED = 150_000;
const MAX_DECOMPRESSED = 1_000_000;
const CHUNK_LIMIT = 1500;

interface Frame {
  format: "topstar.resume.qr";
  version: 1;
  resumeSetId: string;
  index: number;
  total: number;
  encoding: "gzip+base64url";
  sha256: string;
  chunk: string;
}
interface SignedEnvelope {
  format?: string;
  version?: number;
  resume?: CandidateResume;
  signature?: { keyId: string; compactJws: string };
}

function parseFrame(text: string): Frame {
  if (new TextEncoder().encode(text).byteLength > FRAME_LIMIT) throw new Error("QR frame exceeds the safe payload limit");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error("QR frame is not valid JSON"); }
  if (!value || typeof value !== "object") throw new Error("Invalid QR frame");
  const frame = value as Partial<Frame>;
  if (frame.format !== "topstar.resume.qr" || frame.version !== 1) throw new Error("Unsupported QR payload format or version");
  if (typeof frame.resumeSetId !== "string" || !frame.resumeSetId || frame.resumeSetId.length > 64) throw new Error("Invalid QR resume set identifier");
  if (!Number.isInteger(frame.index) || !Number.isInteger(frame.total) || (frame.index as number) < 0 ||
      (frame.total as number) < 1 || (frame.total as number) > MAX_FRAMES || (frame.index as number) >= (frame.total as number)) {
    throw new Error("Invalid QR frame index or count");
  }
  if (frame.encoding !== "gzip+base64url") throw new Error("Unsupported QR frame encoding");
  if (typeof frame.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(frame.sha256)) throw new Error("Invalid QR payload digest");
  if (typeof frame.chunk !== "string" || !frame.chunk || frame.chunk.length > CHUNK_LIMIT || !/^[A-Za-z0-9_-]+$/.test(frame.chunk)) {
    throw new Error("Invalid QR frame chunk");
  }
  return frame as Frame;
}

function decodeBase64Url(encoded: string): Uint8Array {
  if (encoded.length > Math.ceil(MAX_COMPRESSED * 4 / 3) + 4) throw new Error("Encoded QR payload exceeds the safe size limit");
  const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  let canonical = "";
  for (let i = 0; i < bytes.length; i += 0x8000) canonical += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const roundTrip = btoa(canonical).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  if (roundTrip !== encoded || bytes.byteLength > MAX_COMPRESSED) throw new Error("Invalid or oversized compressed QR payload");
  return bytes;
}

async function gunzipBounded(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === "undefined") throw new Error("This browser does not support offline gzip decoding");
  const owned = new Uint8Array(compressed.byteLength);
  owned.set(compressed);
  const stream = new Blob([owned.buffer as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_DECOMPRESSED) {
        await reader.cancel();
        throw new Error("QR payload exceeds the decompressed size limit");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

/** Decode complete QR text frames locally. No resume content is sent to a server. */
export async function decodeResumeQrFramesInBrowser(
  texts: string[],
  trustedPublicKeys: Record<string, string> = {},
): Promise<{ resume: CandidateResume; signatureVerified: boolean }> {
  if (!Array.isArray(texts) || texts.length === 0) throw new Error("Scan at least one QR frame");
  if (texts.length > MAX_FRAMES) throw new Error("QR set exceeds the 100-frame limit");
  const frames = texts.map(parseFrame);
  const first = frames[0];
  if (frames.length !== first.total) throw new Error(`Incomplete QR set: expected ${first.total} frames, received ${frames.length}`);
  const byIndex = new Map<number, Frame>();
  for (const frame of frames) {
    if (frame.resumeSetId !== first.resumeSetId || frame.total !== first.total || frame.sha256 !== first.sha256 ||
        frame.encoding !== first.encoding || frame.version !== first.version) throw new Error("QR frames belong to different resume sets");
    if (byIndex.has(frame.index)) throw new Error("Duplicate QR frame index");
    byIndex.set(frame.index, frame);
  }
  const encoded = Array.from({ length: first.total }, (_, index) => {
    const frame = byIndex.get(index);
    if (!frame) throw new Error(`Missing QR frame ${index + 1}`);
    return frame.chunk;
  }).join("");
  const compressed = decodeBase64Url(encoded);
  const digestInput = new Uint8Array(compressed.byteLength);
  digestInput.set(compressed);
  const digest = await crypto.subtle.digest("SHA-256", digestInput.buffer as ArrayBuffer);
  const actualHash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  if (actualHash !== first.sha256) throw new Error("QR payload integrity check failed");
  const decoded = await gunzipBounded(compressed);
  let payload: SignedEnvelope;
  try { payload = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(decoded)) as SignedEnvelope; }
  catch { throw new Error("Decoded QR resume is not valid UTF-8 JSON"); }
  if (payload.format !== "topstar.resume" || payload.version !== 1 || !payload.resume) throw new Error("Unsupported decoded resume payload");
  validateCandidateResume(payload.resume);
  let signatureVerified = false;
  if (payload.signature) {
    const publicKey = trustedPublicKeys[payload.signature.keyId];
    if (!publicKey || !(await verifyCandidateResumeSignature(payload.resume, payload.signature.compactJws, publicKey, payload.signature.keyId))) {
      throw new Error("Resume signature is missing a trusted key or failed verification");
    }
    signatureVerified = true;
  }
  return { resume: payload.resume, signatureVerified };
}
