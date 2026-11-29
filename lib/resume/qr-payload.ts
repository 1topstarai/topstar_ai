import { createHash, createPublicKey, randomUUID, verify as verifySignature } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { CandidateResume } from "./model";
import { validateCandidateResume } from "./model";

export const QR_FRAME_SAFE_LIMIT_BYTES = 2300;
export const QR_MAX_FRAMES = 100;
export const QR_MAX_COMPRESSED_BYTES = 150_000;
export const QR_MAX_DECOMPRESSED_BYTES = 1_000_000;
const FRAME_FORMAT = "topstar.resume.qr";
const FRAME_VERSION = 1;
const CHUNK_CHAR_LIMIT = 1500;

export interface ResumeQrFrame {
  format: typeof FRAME_FORMAT;
  version: typeof FRAME_VERSION;
  resumeSetId: string;
  index: number;
  total: number;
  encoding: "gzip+base64url";
  sha256: string;
  chunk: string;
}
export interface PreparedResumeQr {
  resumeSetId: string;
  compressedBytes: number;
  frames: string[];
}
export interface ResumeQrSignature {
  keyId: string;
  compactJws: string;
}

/** Prepare bounded QR-ready text frames. Each returned string is the complete text for one QR symbol. */
export function prepareResumeQrFrames(resume: CandidateResume, signature?: ResumeQrSignature): PreparedResumeQr {
  validateCandidateResume(resume);
  const canonicalJson = JSON.stringify({ format: "topstar.resume", version: 1, resume, ...(signature ? { signature } : {}) });
  const compressed = gzipSync(Buffer.from(canonicalJson, "utf8"));
  if (compressed.byteLength > QR_MAX_COMPRESSED_BYTES) {
    throw new Error(`Compressed resume exceeds the ${QR_MAX_COMPRESSED_BYTES}-byte QR set limit`);
  }
  const encoded = compressed.toString("base64url");
  const sha256 = createHash("sha256").update(compressed).digest("hex");
  const resumeSetId = randomUUID();
  const chunks: string[] = [];
  for (let offset = 0; offset < encoded.length; offset += CHUNK_CHAR_LIMIT) chunks.push(encoded.slice(offset, offset + CHUNK_CHAR_LIMIT));
  const total = chunks.length;
  if (total < 1 || total > QR_MAX_FRAMES) throw new Error(`Resume requires too many QR symbols (maximum ${QR_MAX_FRAMES})`);
  const frames = chunks.map((chunk, index) => {
    const text = JSON.stringify({ format: FRAME_FORMAT, version: FRAME_VERSION, resumeSetId, index, total,
      encoding: "gzip+base64url", sha256, chunk } satisfies ResumeQrFrame);
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > QR_FRAME_SAFE_LIMIT_BYTES) throw new Error(`QR frame ${index + 1} exceeds the safe payload limit (${bytes} bytes)`);
    return text;
  });
  return { resumeSetId, compressedBytes: compressed.byteLength, frames };
}

function parseFrame(text: string): ResumeQrFrame {
  if (Buffer.byteLength(text, "utf8") > QR_FRAME_SAFE_LIMIT_BYTES) throw new Error("QR frame exceeds the safe payload limit");
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error("QR frame is not valid JSON"); }
  if (!value || typeof value !== "object") throw new Error("Invalid QR frame");
  const frame = value as Partial<ResumeQrFrame>;
  if (frame.format !== FRAME_FORMAT || frame.version !== FRAME_VERSION) throw new Error("Unsupported QR payload format or version");
  if (typeof frame.resumeSetId !== "string" || frame.resumeSetId.length < 1 || frame.resumeSetId.length > 64) throw new Error("Invalid QR resume set identifier");
  if (!Number.isInteger(frame.index) || !Number.isInteger(frame.total) || (frame.index as number) < 0 ||
      (frame.total as number) < 1 || (frame.total as number) > QR_MAX_FRAMES || (frame.index as number) >= (frame.total as number)) {
    throw new Error("Invalid QR frame index or count");
  }
  if (frame.encoding !== "gzip+base64url") throw new Error("Unsupported QR frame encoding");
  if (typeof frame.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(frame.sha256)) throw new Error("Invalid QR payload digest");
  if (typeof frame.chunk !== "string" || frame.chunk.length < 1 || frame.chunk.length > CHUNK_CHAR_LIMIT || !/^[A-Za-z0-9_-]+$/.test(frame.chunk)) {
    throw new Error("Invalid QR frame chunk");
  }
  return frame as ResumeQrFrame;
}

/** Decode and verify a complete set of QR text frames. Signed payloads require a trusted key map. */
export function decodeResumeQrFrames(frameTexts: string[], trustedPublicKeys: Record<string, string> = {}): CandidateResume {
  if (!Array.isArray(frameTexts) || !frameTexts.length) throw new Error("No QR frames supplied");
  if (frameTexts.length > QR_MAX_FRAMES) throw new Error(`QR set exceeds the ${QR_MAX_FRAMES}-frame limit`);
  const frames = frameTexts.map(parseFrame);
  const first = frames[0];
  if (frames.length !== first.total) throw new Error(`Incomplete QR set: expected ${first.total} frames, received ${frames.length}`);
  const byIndex = new Map<number, ResumeQrFrame>();
  for (const frame of frames) {
    if (frame.format !== first.format || frame.version !== first.version || frame.resumeSetId !== first.resumeSetId ||
        frame.total !== first.total || frame.encoding !== first.encoding || frame.sha256 !== first.sha256) {
      throw new Error("QR frames belong to different resume sets");
    }
    if (byIndex.has(frame.index)) throw new Error("Duplicate QR frame index");
    byIndex.set(frame.index, frame);
  }
  const encoded = Array.from({ length: first.total }, (_, index) => {
    const frame = byIndex.get(index);
    if (!frame) throw new Error(`Missing QR frame ${index + 1}`);
    return frame.chunk;
  }).join("");
  if (encoded.length > Math.ceil(QR_MAX_COMPRESSED_BYTES * 4 / 3) + 4) throw new Error("Encoded QR payload exceeds the safe size limit");
  const compressed = Buffer.from(encoded, "base64url");
  if (compressed.byteLength > QR_MAX_COMPRESSED_BYTES || compressed.toString("base64url") !== encoded) throw new Error("Invalid or oversized compressed QR payload");
  const actualHash = createHash("sha256").update(compressed).digest("hex");
  if (actualHash !== first.sha256) throw new Error("QR payload integrity check failed");
  let decoded: Buffer;
  try { decoded = gunzipSync(compressed, { maxOutputLength: QR_MAX_DECOMPRESSED_BYTES }); }
  catch { throw new Error("QR payload is invalid, corrupt, or exceeds the decompressed size limit"); }
  let parsed: { format?: string; version?: number; resume?: CandidateResume; signature?: ResumeQrSignature };
  try { parsed = JSON.parse(decoded.toString("utf8")) as typeof parsed; }
  catch { throw new Error("Decoded QR resume is not valid JSON"); }
  if (parsed.format !== "topstar.resume" || parsed.version !== 1 || !parsed.resume) throw new Error("Unsupported decoded resume payload");
  validateCandidateResume(parsed.resume);
  if (parsed.signature) {
    const publicKey = trustedPublicKeys[parsed.signature.keyId];
    const parts = parsed.signature.compactJws.split(".");
    if (!publicKey || parts.length !== 3) throw new Error("Resume signature is missing a trusted key or is malformed");
    let header: { alg?: string; typ?: string; kid?: string };
    try { header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as typeof header; }
    catch { throw new Error("Resume signature header is invalid"); }
    const payloadBytes = Buffer.from(parts[1], "base64url");
    const expectedBytes = Buffer.from(JSON.stringify({ format: "topstar.resume", version: 1, resume: parsed.resume }), "utf8");
    const signatureBytes = Buffer.from(parts[2], "base64url");
    if (header.alg !== "EdDSA" || header.typ !== "topstar.resume+jws" || header.kid !== parsed.signature.keyId ||
        !payloadBytes.equals(expectedBytes) || !verifySignature(null, Buffer.from(`${parts[0]}.${parts[1]}`, "ascii"), createPublicKey(publicKey), signatureBytes)) {
      throw new Error("Resume signature verification failed");
    }
  }
  return parsed.resume;
}
