import * as qrCodeModule from "qrcode-generator";

interface QrCode {
  addData(data: string, mode?: "Byte"): void;
  make(): void;
  getModuleCount(): number;
  createSvgTag(options?: { cellSize?: number; margin?: number; scalable?: boolean }): string;
}
type QrFactory = (typeNumber: 0, errorCorrectionLevel: "M") => QrCode;
const createQr = (qrCodeModule as unknown as { qrcode: QrFactory }).qrcode;

/** Create a standalone SVG QR symbol. This function is safe to call in a browser or server runtime. */
export function createResumeQrSvg(frameText: string): string {
  const byteLength = new TextEncoder().encode(frameText).byteLength;
  if (!frameText || byteLength > 2300) throw new Error("QR frame must contain between 1 and 2300 UTF-8 bytes");
  const qr = createQr(0, "M");
  qr.addData(frameText, "Byte");
  qr.make();
  if (qr.getModuleCount() < 21 || qr.getModuleCount() > 177) throw new Error("QR encoder returned an invalid symbol size");
  return qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}
