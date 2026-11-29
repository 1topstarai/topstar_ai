import { CompactSign, compactVerify, importPKCS8, importSPKI } from "jose";
import type { CandidateResume } from "./model";
import { validateCandidateResume } from "./model";

const SIGNED_FORMAT = "topstar.resume";
const SIGNED_VERSION = 1;

function canonicalPayload(resume: CandidateResume): Uint8Array {
  validateCandidateResume(resume);
  return new TextEncoder().encode(JSON.stringify({ format: SIGNED_FORMAT, version: SIGNED_VERSION, resume }));
}

/** Sign the canonical resume snapshot with an Ed25519 PKCS#8 private key held only on the server. */
export async function signCandidateResume(
  resume: CandidateResume,
  privateKeyPem: string,
  keyId: string,
): Promise<string> {
  if (!privateKeyPem.includes("BEGIN PRIVATE KEY") || !keyId.trim() || keyId.length > 64) {
    throw new Error("A valid Ed25519 PKCS#8 private key and key identifier are required");
  }
  const key = await importPKCS8(privateKeyPem, "EdDSA");
  return new CompactSign(canonicalPayload(resume))
    .setProtectedHeader({ alg: "EdDSA", typ: "topstar.resume+jws", kid: keyId })
    .sign(key);
}

/** Verify an Ed25519 JWS offline and require its signed bytes to match the supplied resume snapshot. */
export async function verifyCandidateResumeSignature(
  resume: CandidateResume,
  compactJws: string,
  publicKeyPem: string,
  expectedKeyId: string,
): Promise<boolean> {
  if (!publicKeyPem.includes("BEGIN PUBLIC KEY") || !expectedKeyId.trim()) return false;
  try {
    const key = await importSPKI(publicKeyPem, "EdDSA");
    const verified = await compactVerify(compactJws, key, { algorithms: ["EdDSA"] });
    if (verified.protectedHeader.typ !== "topstar.resume+jws" || verified.protectedHeader.kid !== expectedKeyId) return false;
    const expected = canonicalPayload(resume);
    if (verified.payload.byteLength !== expected.byteLength) return false;
    return expected.every((byte, index) => byte === verified.payload[index]);
  } catch {
    return false;
  }
}
