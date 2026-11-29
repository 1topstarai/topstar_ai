"use client";

import { useEffect, useRef, useState } from "react";
import type { CandidateResume } from "@/lib/resume/model";
import jsQR from "jsqr";
import { decodeResumeQrFramesInBrowser } from "@/lib/resume/qr-browser";

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorConstructor = new (options?: { formats?: string[] }) => Detector;

function BrowserDetector(): DetectorConstructor | undefined {
  return (window as Window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
}

export default function ResumeQrScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationRef = useRef<number | null>(null);
  const scanningRef = useRef(false);
  const lastScanRef = useRef(0);
  const [frames, setFrames] = useState<string[]>([]);
  const [resume, setResume] = useState<CandidateResume | null>(null);
  const [signatureVerified, setSignatureVerified] = useState(false);
  const [manualText, setManualText] = useState("");
  const [error, setError] = useState("");
  const [scannerNotice, setScannerNotice] = useState("");
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => {
    scanningRef.current = false;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    streamRef.current?.getTracks().forEach(track => track.stop());
  }, []);

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("This browser cannot access a camera. Paste the QR frame text manually or use a browser with camera support.");
      return;
    }
    const Detector = BrowserDetector();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = Detector ? new Detector({ formats: ["qr_code"] }) : null;
      if (!detector) setScannerNotice("Using the built-in offline QR decoder. Keep the QR steady and well lit.");
      scanningRef.current = true;
      setScanning(true);
      lastScanRef.current = 0;
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      const scan = async () => {
        if (!scanningRef.current || !streamRef.current || !videoRef.current) return;
        const now = performance.now();
        if (now - lastScanRef.current >= 180 && videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && videoRef.current.videoWidth > 0) {
          lastScanRef.current = now;
          try {
            let rawValues: string[] = [];
            if (detector) {
              const found = await detector.detect(videoRef.current);
              rawValues = found.map(item => item.rawValue);
            } else if (context) {
              const video = videoRef.current;
              const scale = Math.min(1, 720 / video.videoWidth);
              const width = Math.max(1, Math.round(video.videoWidth * scale));
              const height = Math.max(1, Math.round(video.videoHeight * scale));
              canvas.width = width;
              canvas.height = height;
              context.drawImage(video, 0, 0, width, height);
              const pixels = context.getImageData(0, 0, width, height);
              const found = jsQR(pixels.data, width, height, { inversionAttempts: "attemptBoth" });
              if (found?.data) rawValues = [found.data];
            }
            if (rawValues.length) setFrames(previous => {
              const next = new Set(previous);
              rawValues.forEach(value => next.add(value));
              return [...next];
            });
          } catch { /* transient frame/camera decode errors are retried */ }
        }
        if (scanningRef.current) animationRef.current = requestAnimationFrame(scan);
      };
      animationRef.current = requestAnimationFrame(scan);
    } catch {
      stopCamera();
      setError("Camera access failed. Check browser camera permission, or enter the QR frame text manually.");
    }
  }

  function stopCamera() {
    scanningRef.current = false;
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setScanning(false);
  }
  async function decode(texts = frames) {
    setBusy(true);
    setError("");
    try {
      let trustedPublicKeys: Record<string, string> = {};
      try { trustedPublicKeys = JSON.parse(process.env.NEXT_PUBLIC_RESUME_QR_PUBLIC_KEYS ?? "{}") as Record<string, string>; }
      catch { throw new Error("Trusted resume verification keys are misconfigured"); }
      const result = await decodeResumeQrFramesInBrowser(texts, trustedPublicKeys);
      setResume(result.resume);
      setSignatureVerified(result.signatureVerified);
      stopCamera();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to decode this QR set");
    } finally { setBusy(false); }
  }

  function reset() {
    setFrames([]);
    setResume(null);
    setSignatureVerified(false);
    setError("");
    setManualText("");
  }

  return (
    <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wide text-slate-500">Topstar AI · Employer tools</p>
        <h1 className="text-3xl font-bold">Offline resume QR scanner</h1>
        <p className="text-sm text-slate-600">Scanned resume data is decoded locally in this browser. It is not uploaded to Topstar AI.</p>
      </header>
      {!resume ? (
        <>
          <section className="space-y-3 rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Scan resume QR codes</h2>
              {scanning ? <button className="rounded-lg border px-4 py-2" onClick={stopCamera}>Stop camera</button> :
                <button className="rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={startCamera}>Start camera</button>}
            </div>
            <video ref={videoRef} muted playsInline className={scanning ? "w-full rounded-lg bg-black" : "hidden"} />
            {scannerNotice && <p className="text-sm text-blue-800" aria-live="polite">{scannerNotice}</p>}
            <p className="text-sm text-slate-600">For multi-QR resumes, scan every numbered symbol in any order. The fallback decoder runs locally on your device and does not upload camera frames.</p>
            <p className="text-sm text-slate-600">For multi-QR resumes, scan every numbered symbol. You can scan them in any order.</p>
            <p className="text-sm font-medium" aria-live="polite">Frames collected: {frames.length}</p>
            {frames.length > 0 && <button disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50" onClick={() => decode()}>
              {busy ? "Decoding…" : "Decode collected frames"}
            </button>}
          </section>
          <section className="space-y-3 rounded-xl border p-4">
            <h2 className="text-lg font-semibold">Manual QR frame input</h2>
            <p className="text-sm text-slate-600">If camera scanning is unavailable, paste one complete QR frame JSON per line.</p>
            <textarea value={manualText} onChange={event => setManualText(event.target.value)} rows={5}
              className="w-full rounded-lg border p-3 font-mono text-xs" placeholder='{"format":"topstar.resume.qr",…}' />
            <button disabled={busy || !manualText.trim()} className="rounded-lg border px-4 py-2 disabled:opacity-50"
              onClick={() => decode(manualText.split(/\r?\n/).map(value => value.trim()).filter(Boolean))}>
              Decode pasted frames
            </button>
          </section>
        </>
      ) : (
        <section className="space-y-4 rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Decoded resume</h2>
            <button className="rounded-lg border px-4 py-2" onClick={reset}>Scan another</button>
          </div>
          <div className="space-y-1">
            <h3 className="text-2xl font-bold">{resume.person.name.givenName} {resume.person.name.familyName}</h3>
            <p className="text-sm text-slate-600">{resume.person.communication.email?.join(" · ")}</p>
            <p className="text-sm text-slate-600">{resume.person.communication.phone?.join(" · ")}</p>
          </div>
          {resume.executiveSummary && <section><h3 className="font-semibold">Summary</h3><p>{resume.executiveSummary}</p></section>}
          {resume.educationHistory.length > 0 && <section><h3 className="font-semibold">Education</h3><ul className="list-disc pl-5">{resume.educationHistory.map((item, i) => <li key={i}>{item.degreeType} — {item.institutionName}{item.majorProgramName ? ` · ${item.majorProgramName}` : ""}</li>)}</ul></section>}
          {resume.employmentHistory.length > 0 && <section><h3 className="font-semibold">Experience</h3><ul className="list-disc pl-5">{resume.employmentHistory.map((item, i) => <li key={i}>{item.title} — {item.organizationName}</li>)}</ul></section>}
          {resume.skills.length > 0 && <section><h3 className="font-semibold">Skills</h3><p>{resume.skills.map(skill => skill.name).join(", ")}</p></section>}
          {resume.projects.length > 0 && <section><h3 className="font-semibold">Projects</h3><ul className="list-disc pl-5">{resume.projects.map((item, i) => <li key={i}><strong>{item.title}</strong>{item.description ? ` — ${item.description}` : ""}</li>)}</ul></section>}
          {resume.certifications.length > 0 && <section><h3 className="font-semibold">Certifications</h3><ul className="list-disc pl-5">{resume.certifications.map((item, i) => <li key={i}>{item.name}{item.issuer ? ` — ${item.issuer}` : ""}</li>)}</ul></section>}
          {resume.achievements.length > 0 && <section><h3 className="font-semibold">Achievements</h3><ul className="list-disc pl-5">{resume.achievements.map((item, i) => <li key={i}>{item.title}</li>)}</ul></section>}
          {resume.languages.length > 0 && <section><h3 className="font-semibold">Languages</h3><p>{resume.languages.join(", ")}</p></section>}
          <p className="border-t pt-3 text-xs text-amber-800">{signatureVerified ? "Issuer signature verified against a trusted public key. This does not verify the truth of candidate-provided claims." : "This resume has no verified issuer signature. Integrity checking detects corruption only; it does not authenticate the issuer or verify candidate claims."} Treat it as a candidate-provided snapshot.</p>
        </section>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </main>
  );
}
