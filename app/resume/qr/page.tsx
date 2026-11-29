import ResumeQrRenderer from "./qr-renderer-client";

export const metadata = {
  title: "Printable resume QR codes | Topstar AI",
  description: "Render full-data resume QR frames locally for printing and offline sharing.",
};

export default function ResumeQrPage() {
  return <ResumeQrRenderer />;
}
