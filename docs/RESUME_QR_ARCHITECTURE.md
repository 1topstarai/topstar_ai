# Topstar AI Resume, Dense QR and Scanner — MVP Architecture

**Status:** Profile-backed resume generation, browser print-to-PDF preview, DOCX download, dense QR generation and scanner prototype are implemented on this branch; release validation and production signing remain open.  
**Current implementation:** `lib/resume/model.ts` and `lib/resume/from-profile.ts` define the canonical profile-backed data shape; `lib/resume/document-content.ts` provides shared ATS reading order for the PDF print view and DOCX; `lib/resume/docx.ts` builds the DOCX package; QR payload framing, local SVG symbol generation, an offline jsQR camera fallback for browsers without BarcodeDetector, and Ed25519 verification primitives are also present. A production signing service/key lifecycle and physical-device validation remain incomplete.  
**Scope:** Candidate-entered structured profile data → ATS-friendly resume → PDF and DOCX → data-carrying QR → offline scanner.

## Product decisions

- Candidates do **not** upload an existing resume.
- Candidates enter and maintain structured information in Topstar AI.
- Topstar AI generates one standard ATS-friendly resume design for the MVP.
- The same canonical resume data must drive both PDF and DOCX so the formats do not diverge.
- PDF is exported through the browser's native print-to-PDF dialog; DOCX is downloaded directly.
- A dense QR code carries the complete data represented in the generated resume. It must not be a URL or redirect.
- Employers use a Topstar AI scanner to decode and display the resume data. Offline decoding is a requirement.
- The MVP has one resume design. Additional formats and styles are future work.
- The QR is a portable snapshot: a QR already printed or copied cannot be remotely updated or revoked.

## Canonical resume data model

Create a versioned, typed internal model as the single source of truth. At minimum it should represent:

- Identity and contact fields that are actually printed on the resume (name, email, phone, location).
- Professional summary / objective.
- Education entries (institution, qualification, field, dates, grades where supplied).
- Skills, retaining candidate-provided proficiency labels and distinguishing assessed evidence from self-claims.
- Projects (title, description, role, dates, technologies, links).
- Work and internship experience (organization, role, dates, responsibilities).
- Certifications and achievements.
- Languages and portfolio / professional links.
- Resume metadata (schema version, generated-at timestamp, content digest).

Only information the candidate has supplied or explicitly confirmed may be presented as fact. Do not silently invent dates, grades, job history, skills or achievements. Missing fields should be omitted rather than fabricated. The data model must support freshers with empty employment history; employment is not a required field.

## HR Open Standards / HR-XML interoperability

The user supplied a TypeScript starting point based on a lean HR Open Standards 4.x Candidate / PersonProfile-style JSON shape. Use that as the initial interoperability adapter shape:

- `person.name.givenName` and `familyName`
- `person.communication.email[]`, `phone[]`, and `web[]`
- `profiles[]` with `executiveSummary`, `employmentHistory[]`, `educationHistory[]`, and `skills[]`

Extend the adapter to cover all resume sections rendered by Topstar AI, including projects, internships, certifications, achievements, languages and portfolio links. Keep the platform's canonical resume model separate from the standards adapter so the product schema is not constrained by a partial external schema. The adapter must handle freshers with no employment records and optional fields without inventing values.

Treat the supplied interfaces as a practical starting point, **not proof of formal HR Open Standards conformance**. Before claiming compliance or exchanging data with a third-party ATS, pin the exact standard/version and validate field names, cardinality, date formats and required structures against its official schema / conformance tests. Document any extensions and fields without an exact counterpart.

Use compact JSON as the QR serialization format. Do not put verbose XML into the QR.

## QR payload and capacity strategy

The current implementation does not include or call a QR image-generation package. It uses Node's built-in `Buffer` to measure UTF-8 payload size and produces versioned text frames only. A QR encoder must be added with a reproducible package-lock update before PNG/SVG generation can be implemented.

Important implementation details:

- Version 40-L byte mode has a maximum capacity of 2,953 bytes. This is a theoretical maximum for that encoding mode, not a guarantee that every library-generated symbol will fit: mode indicators, ECI / character encoding, segment selection and library behavior must be covered by tests.
- Measure the exact UTF-8 bytes of the serialized payload, and also ask the QR library to construct the symbol before writing it. Handle library capacity errors explicitly.
- A 2,300-byte threshold is a useful initial printability warning, not a universal scanning guarantee. Test actual symbol dimensions, module size, quiet zone, print DPI, contrast and phone-camera performance.
- Error correction level L maximizes capacity but is less tolerant of damage. Compare L and M on real print/scanner tests before fixing the production setting.
- PNG output width (for example 1,000 pixels) does not itself make a dense QR easier to scan if the physical print size leaves modules too small. Keep a compliant quiet zone; do not shrink it to zero or rely on a two-module margin without device testing.

Implementation requirements:

1. Serialize a compact canonical payload with a schema/version identifier.
2. Start with minified JSON and exact UTF-8 byte measurement as in the supplied example. Evaluate compression only as a tested optional optimization; the scanner must know the encoding/compression version. Never assume compression will make a payload fit.
3. Generate a single QR only when the QR library successfully constructs the complete payload at the chosen version / error-correction settings and the printability tests pass.
4. If it does not fit, generate a numbered multi-QR set. Each symbol must carry a resume-set identifier, chunk index, total chunk count, payload version, and integrity metadata. The scanner must collect all chunks, reject mixed sets, detect missing/duplicate/corrupt chunks, and reconstruct the original payload exactly.
5. Set a supported maximum profile size and chunk count. If a resume exceeds it, explain which content is too large and ask the candidate to shorten it; never silently truncate fields.
6. Print a clear scan instruction and symbol numbering for multi-QR output. Preserve adequate quiet zones and minimum printed module size.
7. Add round-trip tests: canonical data → serialized payload → QR image(s) → scanner decode → reconstructed data, including large profiles and damaged/missing symbols.

A different high-capacity 2D barcode may be evaluated later, but the MVP requirement remains QR-first.

## Authenticity, privacy and threat model

- Sign the canonical payload (or its digest) using a server-held signing key. The scanner app ships with the corresponding trusted public key and verifies the signature offline. Key rotation and key identifiers must be supported.
- A digital signature proves the payload has not changed since signing; it does **not** prove that the candidate's claims are true or independently verified.
- A data-carrying QR is readable by anyone who obtains a copy. There is no server redirect, online revocation, or guaranteed expiry once the QR has been printed or shared.
- Before generation, show the candidate exactly which resume fields will be embedded and require an explicit acknowledgement that the QR contains the full resume data and can be read by anyone who scans it.
- Never encode passwords, authentication tokens, payment data, government identity numbers, private assessment answers, or internal moderation notes. "Full resume data" means all content rendered in the resume, not every field in the platform database.
- If encryption is later required, define a recipient-key exchange and key lifecycle first. Do not describe an unencrypted signed QR as confidential.
- Scanner output should label candidate-entered claims separately from platform-verified credentials or independently assessed skills. Never imply signature verification equals credential verification.

## Scanner requirements

- Camera-based scan and offline decode after the scanner application has been installed / cached.
- Reassemble multi-QR sets; show progress and missing chunk numbers.
- Verify payload version, integrity digest and signature before displaying the resume.
- Reject malformed payloads, unsupported versions, tampered signatures and mixed QR sets safely.
- Display the complete decoded resume and allow the employer to save/export only through an explicit user action and appropriate device permissions.
- Do not send scanned resume contents to analytics or telemetry.
- Clearly indicate that the scanned data is a snapshot and may be stale.

## ATS-friendly document requirements

- One-column layout with conventional section headings and selectable text.
- Standard fonts and predictable reading order.
- No tables, text boxes, columns, decorative graphics, or image-only text.
- Consistent date and heading formats; clickable URLs may be included as plain text.
- PDF and DOCX must be generated from the same canonical data and tested for text extraction and reading order.
- QR may appear on a separate final page or in a clearly isolated area only if it does not interfere with ATS parsing. Prefer a separate QR companion page for the initial release.

## Suggested implementation sequence

1. Reconcile the existing candidate profile schema and remove the legacy assumption that candidates upload a resume file.
2. Define and validate the canonical resume schema against actual candidate profile fields and consent rules.
3. Implement deterministic ATS-friendly PDF and DOCX generation from that schema.
4. Add the `qrcode` dependency, then implement compact serialization, UTF-8 size checks, QR library capacity checks, signing and multi-QR fallback.
5. Implement the offline scanner and payload reassembly / signature verification.
6. Add round-trip, oversized-payload, corruption, key-rotation, PDF/DOCX text extraction and privacy tests.
7. Validate with representative short, typical and unusually large fresher profiles before enabling the feature.

## Acceptance criteria

- No candidate resume upload is required anywhere in the user journey.
- PDF and DOCX contain the same resume information.
- Both documents are selectable, parseable text and pass agreed ATS extraction checks.
- QR scan reconstructs every field rendered in the resume, byte-for-byte at the canonical payload level.
- Multi-QR scans detect missing, mixed, duplicate and corrupted chunks.
- Offline scanner verifies the signature using a trusted public key.
- Candidate is warned before sharing that anyone with the QR can read its contents.
- No field is silently omitted to fit QR capacity.
- Signature validity is not represented as proof of the truth of candidate claims.


## Mobile-first product requirement

Mobile is a first-class supported experience, not a follow-up optimization. The current PR adds a responsive baseline to the existing web shell: an explicit device-width viewport, compact horizontally scrollable navigation, stacked mobile calls to action and content cards, touch-sized controls, responsive admin navigation, horizontally scrollable wide data tables, and reduced-motion handling. Global form controls use a 16px minimum font size to avoid automatic focus zoom on common mobile browsers.

### Mobile acceptance checklist before release
- Verify at 320px, 360px, 390px, 430px, tablet widths, and desktop; no unintended page-level horizontal scrolling.
- Test current iOS Safari and Android Chrome, including keyboard open/close, focus visibility, autofill, password managers, and safe-area insets.
- Ensure primary actions and form controls have comfortable touch targets (aim for 44px minimum), labels remain visible, and validation errors are readable without zooming.
- Test candidate resume creation/editing, PDF/DOCX downloads, QR generation, multi-symbol QR scanning, and offline reconstruction on real phones.
- Test camera permission prompts, rear-camera selection, low-light focus, scan progress, duplicate/out-of-order frames, missing frames, and accessible manual recovery.
- Test employer search, candidate consent, job posting, and admin workflows at narrow widths; data tables must remain usable without shrinking text to illegibility.
- Check performance on a mid-range Android device and a constrained mobile connection; defer nonessential media and avoid oversized client bundles.
- Run keyboard-only and screen-reader checks in addition to touch testing; mobile accessibility is not only a touch-target exercise.

The current CSS changes are an initial responsive pass, not evidence of device-level QA. Do not mark mobile readiness complete until the checklist has been exercised on physical devices and the actual resume/QR workflows are implemented.


## Offline decoder hardening status

The current payload-only prototype now applies explicit resource limits before rendering a scanned resume: a maximum of 100 frames per set, a 2,300-byte frame envelope, a 150,000-byte compressed payload cap, and a 1,000,000-byte decompressed payload cap. Frame metadata, digest syntax, base64url alphabet/canonical encoding, chunk sizes, set consistency and indexes are validated before decompression. Gzip expansion is bounded. Resume dates are checked as real calendar dates, including leap years, and chronology is checked for employment, education, projects and certifications.

These controls harden the text-frame decoder but do not replace QR library capacity checks, a trusted digital signature, camera scanning, or physical print/scan testing. The QR image encoder dependency is still intentionally absent until its package and lockfile can be updated together by a reproducible install.


## PR #11 implementation boundary (review snapshot)

This pull request delivers the **canonical resume data model and offline text-payload framing prototype only**. It is not a shippable resume-generation or QR-scanning feature. The checked-in implementation and test coverage currently establish:

- typed, versioned resume data and validation, including fresher profiles with no employment history;
- a best-effort HR Open-inspired adapter (not formal standards conformance);
- bounded gzip + Base64URL text-frame serialization and offline reconstruction;
- frame-set consistency, canonical encoding, SHA-256 corruption detection, decompression limits, and date/chronology validation;
- an initial responsive layout pass.

The following release-blocking work is deliberately **not complete** in this PR: QR PNG/SVG encoding with a committed dependency and lockfile, camera/file scanning UI, cryptographic signing and offline public-key verification, candidate consent UI for full-data QR disclosure, physical-device QR/mobile QA and end-to-end production signing integration. The payload hash is not a signature, and a data-carrying QR is readable by anyone who scans it.

Do not mark the overall resume/QR product feature complete based on this prototype. Keep the PR draft until the intended scope is agreed and the required implementation plus end-to-end tests are present.


## Signature implementation status

The branch now includes Ed25519 compact-JWS signing and verification primitives. QR payload envelopes may carry a `{ keyId, compactJws }` signature; the Node decoder and browser-local decoder reject a signed payload unless its key ID resolves to a trusted public key and the signature matches the exact canonical resume bytes. The browser scanner reads the public-key map from `NEXT_PUBLIC_RESUME_QR_PUBLIC_KEYS` as a JSON object keyed by key ID. Only public keys belong in that variable; never expose the private signing key to the browser.

This is a cryptographic building block, not yet a complete signing service. No private key is generated, stored, rotated or provisioned by this PR, and the current scanner can still decode an unsigned prototype payload while explicitly labeling it as unverified. Before production use, wire signing into an authenticated server-side resume-generation flow, pin the official public keys in the scanner build, document key rotation/revocation, and require a valid signature for any resume presented as issuer-authenticated.


## Candidate profile integration status

The current QR builder is connected to the signed-in fresher's own profile through `/api/resume/current` and `/resume/qr`. It reads and updates only allow-listed resume fields, uses the candidate's saved skills and portfolio entries, and records an audit event when the candidate explicitly acknowledges full-data QR sharing. It deliberately excludes age, gender, street address, credentials, payment data, and inferred-only skills. Single-part names are supported without inventing a surname. Freeform education and internship notes are retained as clearly labeled additional resume sections.

The QR builder is still a QR-focused resume workflow, not the completed PDF/DOCX resume editor. Employer visibility settings do not implicitly authorize a full-data QR: the candidate must separately review and acknowledge that anyone scanning a copied or printed QR can read the data. This acknowledgement cannot revoke existing QR copies.


## ATS PDF and DOCX export implementation (PR #11)

The current branch now adds a single-column resume preview and DOCX download based on the same `CandidateResume` object used by the full-data QR workflow:

- `lib/resume/document-content.ts` defines one deterministic text reading order for identity/contact, summary, experience, education, skills, projects, certifications, achievements, languages, portfolio links and candidate-entered additional sections.
- `app/resume/qr/resume-document.tsx` renders that content as selectable text with conventional headings and no tables, columns, text boxes or image-only content.
- The browser's **Save as PDF** action opens the native print dialog with an A4, print-only resume layout. The candidate selects “Save as PDF” in that dialog. This is browser print-to-PDF, not a server-generated PDF binary.
- `lib/resume/docx.ts` creates a minimal Open XML DOCX package with the same shared text blocks, a single-column flow, conventional paragraph styles and Unicode XML text.
- `app/api/resume/document` allows the signed-in fresher to generate a resume preview independently of QR sharing consent. `app/api/resume/docx` returns the DOCX as a private, no-store download.
- No resume upload, external document service, new npm dependency or production migration is introduced.

The document preview and DOCX export do not require consent to create or share a data-carrying QR. The separate QR flow still requires the explicit full-data acknowledgement. Both document formats are based on the same canonical profile mapper; the QR remains a separate sharing artifact.

**Validation still required before release:** run CI/typecheck/lint/tests/build on the updated branch; open the DOCX in Microsoft Word and LibreOffice; verify extracted text and Unicode glyph rendering; test browser print-to-PDF on current iOS Safari, Android Chrome and desktop browsers; compare extracted PDF/DOCX text to the canonical resume; and test long profiles and page breaks. The browser print dialog is a platform-dependent PDF export route and should not be described as a direct server PDF download.


## Offline camera fallback (PR #11 follow-up)

The employer scanner now prefers the browser's native `BarcodeDetector` when available and falls back to the bundled `jsqr@1.4.0` decoder otherwise. The fallback samples camera frames locally using a canvas, throttles decoding to reduce mobile CPU use, and never uploads camera frames or decoded resume data. Camera animation frames and media tracks are stopped on explicit stop, successful decode, camera failure, and component unmount. Manual JSON frame entry remains available as a recovery path.

The jsQR package is Apache-2.0 licensed and has no runtime dependencies. The exact package version and npm integrity hash are pinned in the lockfile. Device-level performance, focus, low-light, Safari and Android validation are still required; this fallback should not be considered fully production-validated until those checks pass.
