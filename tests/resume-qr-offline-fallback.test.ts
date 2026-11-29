import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import * as qrCodeModule from "qrcode-generator";

interface QrCode {
  addData(data: string, mode?: "Byte"): void;
  make(): void;
  getModuleCount(): number;
  isDark(row: number, column: number): boolean;
}
type QrFactory = (typeNumber: 0, errorCorrectionLevel: "M") => QrCode;
const createQr = (qrCodeModule as unknown as { qrcode: QrFactory }).qrcode;

describe("offline jsQR fallback", () => {
  it("decodes a generated resume frame from local pixel data", () => {
    const frame = JSON.stringify({
      format: "topstar.resume.qr", version: 1, resumeSetId: "offline-test",
      index: 0, total: 1, encoding: "gzip+base64url", sha256: "a".repeat(64), chunk: "c2FtcGxl",
    });
    const qr = createQr(0, "M");
    qr.addData(frame, "Byte");
    qr.make();
    const scale = 5;
    const quietZone = 4;
    const count = qr.getModuleCount();
    const width = (count + quietZone * 2) * scale;
    const pixels = new Uint8ClampedArray(width * width * 4);
    pixels.fill(255);
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) pixels[(y * width + x) * 4 + 3] = 255;
    }
    for (let row = 0; row < count; row++) {
      for (let column = 0; column < count; column++) {
        if (!qr.isDark(row, column)) continue;
        for (let dy = 0; dy < scale; dy++) {
          for (let dx = 0; dx < scale; dx++) {
            const x = (column + quietZone) * scale + dx;
            const y = (row + quietZone) * scale + dy;
            const offset = (y * width + x) * 4;
            pixels[offset] = 0; pixels[offset + 1] = 0; pixels[offset + 2] = 0;
          }
        }
      }
    }
    const decoded = jsQR(pixels, width, width, { inversionAttempts: "dontInvert" });
    expect(decoded?.data).toBe(frame);
  });
});
