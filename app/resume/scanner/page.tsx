import ResumeQrScanner from "./scanner-client";

export const metadata = {
  title: "Offline resume QR scanner | Topstar AI",
  description: "Decode Topstar AI resume QR frames locally on your device.",
};

export default function ResumeScannerPage() {
  return <ResumeQrScanner />;
}
